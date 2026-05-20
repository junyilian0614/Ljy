import { Router, type IRouter, type Request, type Response } from "express";
import { execFile } from "child_process";
import { promisify } from "util";
import { mkdtemp, rm, readdir, readFile, writeFile } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";
import multer from "multer";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

const router: IRouter = Router();
const execFileAsync = promisify(execFile);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 25 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype === "application/pdf") cb(null, true);
    else cb(new Error("Only PDF files are supported"));
  },
});

/* ── Platform detection ────────────────────────────────────── */

const PLATFORMS = ["taobao", "tmall", "1688", "alibaba", "aliexpress", "manual"] as const;
type Platform = (typeof PLATFORMS)[number];

function detectPlatform(text: string): Platform {
  if (/aliexpress\.com|速卖通/i.test(text)) return "aliexpress";
  if (/tmall\.com|天猫超市|天猫国际|天猫/u.test(text)) return "tmall";
  if (/taobao\.com|淘宝网|淘宝/u.test(text)) return "taobao";
  if (/1688\.com|阿里巴巴.*批发|批发.*阿里巴巴|1688/u.test(text)) return "1688";
  if (/alibaba\.com|trade assurance|alipay escrow/i.test(text)) return "alibaba";
  return "manual";
}

const PLATFORM_CONTEXT: Record<Platform, string> = {
  taobao: `Platform: Taobao (淘宝). Key fields:
shopName=店铺名称/卖家, orderNumber=订单号/订单编号, orderDate=下单时间/创建时间 (YYYY-MM-DD),
paymentTime=付款时间 (YYYY-MM-DD), paymentMethod=付款方式(支付宝/微信),
productTotal=商品总价/商品金额, chinaShipping=运费/快递费/邮费 (0 if 免运费/包邮),
discounts=SUM(优惠/红包/优惠券/店铺优惠/天猫优惠) as positive number,
totalPaid=实付款/应付总额/实际支付`,

  tmall: `Platform: Tmall (天猫). Same as Taobao plus:
shopName=品牌旗舰店/天猫店, discounts include 天猫优惠/满减`,

  "1688": `Platform: 1688 wholesale (阿里巴巴1688). Key fields:
supplierName=供应商/卖家/商家名称/店铺名称, orderNumber=订单号/采购单号,
orderDate=下单时间/创建时间 (YYYY-MM-DD), productTotal=商品总额/商品金额,
chinaShipping=运费/快递费, discounts=优惠金额 (positive, or 0),
totalPaid=实付款/应付金额/需付金额`,

  alibaba: `Platform: Alibaba.com international B2B. Key fields:
supplierName=Supplier/Seller company, orderNumber=Order ID/Invoice Number,
orderDate=Order Date (YYYY-MM-DD), currency=USD/CNY,
chinaShipping=inland shipping, discounts=discount amount, totalPaid=Grand total`,

  aliexpress: `Platform: AliExpress. Key fields:
shopName=Seller/Store name, orderNumber=Order ID,
orderDate=Order Date (YYYY-MM-DD), currency=USD/EUR,
chinaShipping=shipping fee, discounts=coupon/promo amount, totalPaid=Total paid`,

  manual: `Platform: manual supplier invoice. Extract any available fields.`,
};

/* ── Zod schemas ───────────────────────────────────────────── */

const InvoiceItemSchema = z.object({
  name: z.string(),
  specifications: z.string().nullable().optional(),
  quantity: z.coerce.number().default(1),
  unitPrice: z.coerce.number().default(0),
  itemTotal: z.coerce.number().nullable().optional(),
});

const ParsedInvoiceSchema = z.object({
  platform: z.enum(PLATFORMS),
  extractionMethod: z.enum(["text", "ocr"]).default("text"),
  supplierName: z.string().nullable().optional(),
  shopName: z.string().nullable().optional(),
  orderNumber: z.string().nullable().optional(),
  orderDate: z.string().nullable().optional(),
  paymentTime: z.string().nullable().optional(),
  paymentMethod: z.string().nullable().optional(),
  currency: z.string().default("CNY"),
  productTotal: z.coerce.number().nullable().optional(),
  chinaShipping: z.coerce.number().nullable().optional(),
  discounts: z.coerce.number().nullable().optional(),
  totalPaid: z.coerce.number().nullable().optional(),
  items: z.array(InvoiceItemSchema),
});

/* ── Text cleaning ─────────────────────────────────────────── */

function cleanPdfText(raw: string): string {
  return (
    raw
      // Remove zero-width / control characters
      .replace(/[\u00AD\u200B-\u200F\u202A-\u202E\uFEFF\u2060]/g, "")
      // Full-width digits → ASCII
      .replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      // Full-width letters → ASCII
      .replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      // Full-width punctuation
      .replace(/\uFF1A/g, ":").replace(/\uFF08/g, "(").replace(/\uFF09/g, ")")
      .replace(/\u3010/g, "[").replace(/\u3011/g, "]")
      // Collapse excessive spaces (CJK font artefact)
      .replace(/ {3,}/g, "  ")
      // Remove spaces injected between adjacent CJK chars (two passes)
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf]) ([\u4e00-\u9fff\u3400-\u4dbf])/g, "$1$2")
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf]) ([\u4e00-\u9fff\u3400-\u4dbf])/g, "$1$2")
      .trim()
  );
}

/* ── PDF → images (OCR path) ───────────────────────────────── */

const OCR_MIN_TEXT_CHARS = 80; // if non-whitespace chars below this, trigger OCR

/**
 * Convert the first N pages of a PDF to PNG buffers using pdftoppm (Poppler).
 * Resolution 200 DPI is a good balance for Chinese text legibility vs. image size.
 */
async function pdfToImages(pdfBuffer: Buffer, maxPages = 4): Promise<Buffer[]> {
  const tmpDir = await mkdtemp(join(tmpdir(), "inv-ocr-"));
  try {
    const pdfPath = join(tmpDir, "invoice.pdf");
    await writeFile(pdfPath, pdfBuffer);

    await execFileAsync("pdftoppm", [
      "-r", "200",             // 200 DPI — legible for CJK text
      "-png",                  // PNG output
      "-l", String(maxPages),  // stop after page N
      pdfPath,
      join(tmpDir, "pg"),
    ]);

    const files = (await readdir(tmpDir))
      .filter((f) => f.startsWith("pg") && f.endsWith(".png"))
      .sort();

    const images: Buffer[] = [];
    for (const f of files.slice(0, maxPages)) {
      images.push(await readFile(join(tmpDir, f)));
    }
    return images;
  } catch {
    return [];
  } finally {
    await rm(tmpDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

/* ── Shared extraction prompt ──────────────────────────────── */

function buildExtractionPrompt(platform: Platform): string {
  return `You are a bilingual (Simplified Chinese / English) supplier invoice parser for a NZ pet import business.
Return ONLY a valid JSON object — no markdown fence, no explanation, no trailing text.

=== PLATFORM CONTEXT ===
${PLATFORM_CONTEXT[platform]}

=== CHINESE → JSON FIELD MAPPING ===
商品名称 / 货品名称         → items[].name       (keep Chinese, do NOT translate)
规格 / 型号 / 颜色 / 尺寸  → items[].specifications  (combine: "颜色:红;尺寸:XL")
数量 / 件数 / 购买数量      → items[].quantity
单价 / 价格                → items[].unitPrice
小计 / 金额                → items[].itemTotal
店铺名称 / 卖家 / 店铺     → shopName
供应商 / 商家名称           → supplierName
订单号 / 订单编号 / 采购单号→ orderNumber
下单时间 / 创建时间         → orderDate   (convert: "2024年5月1日" → "2024-05-01")
付款时间 / 支付时间         → paymentTime (YYYY-MM-DD)
付款方式 / 支付方式         → paymentMethod
商品总价 / 商品总额         → productTotal
运费 / 快递费 / 邮费        → chinaShipping  (免运费 / 包邮 → 0)
优惠 / 红包 / 优惠券 / 满减→ discounts  (sum all, POSITIVE number = money saved)
实付款 / 应付总额 / 需付金额→ totalPaid

=== OUTPUT SCHEMA ===
{
  "platform": "${platform}",
  "supplierName": string|null,
  "shopName": string|null,
  "orderNumber": string|null,
  "orderDate": "YYYY-MM-DD"|null,
  "paymentTime": "YYYY-MM-DD"|null,
  "paymentMethod": string|null,
  "currency": "CNY",
  "productTotal": number|null,
  "chinaShipping": number|null,
  "discounts": number|null,
  "totalPaid": number|null,
  "items": [
    { "name": string, "specifications": string|null, "quantity": integer, "unitPrice": number, "itemTotal": number|null }
  ]
}

=== RULES ===
1. Extract ALL product line items — never omit any visible in the document
2. PRESERVE Chinese text verbatim in name and specifications — do NOT translate
3. Numbers: strip ¥ ￥ $ RMB 元 and thousand-separator commas; output plain float
4. discounts: always POSITIVE (sum of all savings). 0 if no discounts.
5. Chinese date "2024年5月1日" → "2024-05-01"; pad month/day to 2 digits
6. 免运费 / 包邮 → chinaShipping = 0
7. Use null only when the field is genuinely absent`;
}

/* ── JSON extractor helper ─────────────────────────────────── */

function extractJson(text: string): string {
  const fence = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) return fence[1].trim();
  const s = text.indexOf("{");
  const e = text.lastIndexOf("}");
  if (s !== -1 && e !== -1) return text.slice(s, e + 1);
  return text.trim();
}

/* ── Route ─────────────────────────────────────────────────── */

router.post(
  "/invoices/parse",
  upload.single("pdf"),
  async (req: Request, res: Response) => {
    if (!req.file) {
      res.status(400).json({ error: "No PDF file provided" });
      return;
    }

    /* ── 1. Attempt text extraction ── */
    let text = "";
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
      const result = await parser.getText();
      text = cleanPdfText(result.text);
    } catch (err) {
      req.log.warn({ err }, "pdf-parse failed");
    }

    /* ── 2. Decide: text mode vs OCR mode ── */
    const nonWhitespace = text.replace(/\s+/g, "").length;
    const needsOcr = nonWhitespace < OCR_MIN_TEXT_CHARS;
    const extractionMethod: "text" | "ocr" = needsOcr ? "ocr" : "text";

    req.log.info({ nonWhitespace, extractionMethod }, "Invoice extraction mode");

    /* ── 3. Detect platform (works on partial text too) ── */
    const platform = detectPlatform(text);

    /* ── 4. Build Claude message ── */
    const client = new Anthropic({
      baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
      apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY ?? "dummy",
    });

    const basePrompt = buildExtractionPrompt(platform);

    let claudeContent: Anthropic.MessageParam["content"];

    if (needsOcr) {
      /* — OCR path: render PDF pages → PNG images → Claude Vision — */
      const images = await pdfToImages(req.file.buffer);

      if (images.length === 0) {
        res.status(422).json({
          error:
            "This PDF appears to be a scanned image but page rendering failed. " +
            "Please try downloading the order page directly from the platform as a PDF (not a screenshot).",
        });
        return;
      }

      req.log.info({ pages: images.length }, "OCR: sending images to Claude Vision");

      claudeContent = [
        // Image blocks — one per page
        ...images.map(
          (img): Anthropic.ImageBlockParam => ({
            type: "image",
            source: {
              type: "base64",
              media_type: "image/png",
              data: img.toString("base64"),
            },
          })
        ),
        // Text instruction block
        {
          type: "text",
          text:
            `The images above are pages from a supplier invoice / order receipt. ` +
            `Use OCR to read all text (Simplified Chinese and/or English) and extract the structured data.\n\n` +
            basePrompt,
        } satisfies Anthropic.TextBlockParam,
      ];
    } else {
      /* — Text path: pass extracted text — */
      claudeContent =
        basePrompt +
        `\n\n=== INVOICE TEXT (first 10000 chars) ===\n${text.slice(0, 10000)}`;
    }

    /* ── 5. Call Claude ── */
    let parsed: z.infer<typeof ParsedInvoiceSchema>;
    try {
      const message = await client.messages.create({
        model: "claude-haiku-4-5",
        max_tokens: 4096,
        messages: [{ role: "user", content: claudeContent }],
      });

      const block = message.content[0];
      if (block.type !== "text") {
        req.log.error("Unexpected Claude content type");
        res.status(500).json({ error: "Unexpected AI response" });
        return;
      }

      const jsonText = extractJson(block.text);
      parsed = ParsedInvoiceSchema.parse({
        ...JSON.parse(jsonText),
        extractionMethod,
      });
    } catch (err) {
      req.log.error({ err }, "Invoice AI parse error");
      res.status(422).json({
        error:
          "AI could not structure the invoice data. " +
          (needsOcr
            ? "The scanned image may be too blurry or the layout unusual. Try a clearer PDF."
            : "The PDF text may be too complex — try another file."),
      });
      return;
    }

    res.json(parsed);
  }
);

export default router;
