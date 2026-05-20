import { Router, type IRouter, type Request, type Response } from "express";
import multer from "multer";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

const router: IRouter = Router();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") {
      cb(null, true);
    } else {
      cb(new Error("Only PDF files are supported"));
    }
  },
});

const InvoiceItemSchema = z.object({
  name: z.string(),
  quantity: z.coerce.number().default(1),
  unitCost: z.coerce.number().default(0),
  subtotal: z.coerce.number().nullable().optional(),
});

const ParsedInvoiceSchema = z.object({
  supplierName: z.string().nullable().optional(),
  orderDate: z.string().nullable().optional(),
  currency: z.string().default("CNY"),
  totalPaid: z.coerce.number().nullable().optional(),
  chinaShipping: z.coerce.number().nullable().optional(),
  items: z.array(InvoiceItemSchema),
});

function extractJson(text: string): string {
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) return fenceMatch[1].trim();
  const braceStart = text.indexOf("{");
  const braceEnd = text.lastIndexOf("}");
  if (braceStart !== -1 && braceEnd !== -1) return text.slice(braceStart, braceEnd + 1);
  return text.trim();
}

router.post(
  "/invoices/parse",
  upload.single("pdf"),
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: "No PDF file provided" });
      return;
    }

    let text = "";
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
      const result = await parser.getText();
      text = result.text;
    } catch (err) {
      req.log.warn({ err }, "pdf-parse failed — PDF may be image-based");
    }

    if (!text.trim()) {
      res.status(422).json({ error: "Could not extract text from this PDF. It may be a scanned image." });
      return;
    }

    const client = new Anthropic({
      baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
      apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY ?? "dummy",
    });

    let parsed: z.infer<typeof ParsedInvoiceSchema>;
    try {
      const message = await client.messages.create({
        model: "claude-haiku-4-5",
        max_tokens: 2048,
        messages: [
          {
            role: "user",
            content: `You are an invoice parser specializing in Chinese supplier invoices (1688, Alibaba, Taobao).
Extract structured data from this purchase invoice text.
Return ONLY valid JSON — no markdown fences, no explanation, just the raw JSON object.

Required JSON structure:
{
  "supplierName": "supplier/store name string, or null if not found",
  "orderDate": "YYYY-MM-DD string, or null if not found",
  "currency": "CNY",
  "totalPaid": total amount paid as number, or null,
  "chinaShipping": domestic China shipping/express fee as number or null (look for 运费, 快递费, 邮费),
  "items": [
    {
      "name": "product name — keep original language, include colour/size variants",
      "quantity": integer quantity,
      "unitCost": unit price as number,
      "subtotal": item total or null
    }
  ]
}

Rules:
- Extract ALL distinct line items / products listed in the invoice
- Keep product names in their original language (Chinese is fine)
- unitCost and totalPaid should be numeric, no currency symbols
- chinaShipping is domestic shipping only, not international freight
- If items array would be empty, try harder — look for product lines, SKU lines, or order lines
- Return valid parseable JSON only

Invoice text (first 8000 chars):
${text.slice(0, 8000)}`,
          },
        ],
      });

      const content = message.content[0];
      if (content.type !== "text") {
        req.log.error("Unexpected AI response type");
        res.status(500).json({ error: "Unexpected AI response" });
        return;
      }

      const jsonText = extractJson(content.text);
      parsed = ParsedInvoiceSchema.parse(JSON.parse(jsonText));
    } catch (err) {
      req.log.error({ err }, "Invoice AI parse error");
      res.status(422).json({ error: "AI could not structure the invoice data. Please try another file." });
      return;
    }

    res.json(parsed);
  }
);

export default router;
