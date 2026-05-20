import { Router, type IRouter, type Request, type Response } from "express";
import multer from "multer";
import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";

const router: IRouter = Router();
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
  taobao: `This is a Taobao order receipt (淘宝). Extract these fields:
- shopName: 店铺名称 / 卖家店铺
- orderNumber: 订单号 / 订单编号
- orderDate: 下单时间 / 创建时间 (YYYY-MM-DD format)
- paymentTime: 付款时间 (YYYY-MM-DD format)
- paymentMethod: 付款方式 (支付宝/微信支付/etc.)
- productTotal: 商品总价 / 商品金额 (sum of items before discounts)
- chinaShipping: 运费 / 快递费 / 邮费 (0 if free)
- discounts: total discounts as POSITIVE number (sum of 优惠/红包/优惠券/店铺优惠/天猫优惠)
- totalPaid: 实付款 / 应付总额 / 实际支付
- items[].name: product name (商品名称)
- items[].specifications: variant/spec string e.g. "颜色:红色;尺寸:XL" (规格/型号/颜色/尺寸)
- items[].quantity: 数量
- items[].unitPrice: 单价
- items[].itemTotal: 小计`,

  tmall: `This is a Tmall order receipt (天猫). Extract same fields as Taobao:
- shopName: 店铺名称 / 品牌旗舰店
- orderNumber: 订单号
- orderDate: 下单时间 (YYYY-MM-DD)
- paymentTime: 付款时间 (YYYY-MM-DD)
- paymentMethod: 付款方式
- productTotal: 商品总价
- chinaShipping: 运费 (0 if free)
- discounts: total discounts as POSITIVE number (天猫优惠/优惠券/满减/红包)
- totalPaid: 实付款
- items[].name, specifications (规格), quantity (数量), unitPrice (单价), itemTotal (小计)`,

  "1688": `This is a 1688 wholesale platform order (阿里巴巴1688批发). Extract:
- supplierName: 供应商 / 卖家 / 商家名称 / 店铺名称
- orderNumber: 订单号 / 采购单号
- orderDate: 下单时间 / 创建时间 (YYYY-MM-DD)
- productTotal: 商品总额 / 商品金额
- chinaShipping: 运费 / 快递费
- discounts: 优惠金额 (as positive number, or 0)
- totalPaid: 实付款 / 应付金额 / 需付金额
- items[].name: 商品名称/标题
- items[].specifications: 规格 / 型号 / 颜色 / 尺寸
- items[].quantity: 数量 / 件数
- items[].unitPrice: 单价
- items[].itemTotal: 小计 / 金额`,

  alibaba: `This is an Alibaba.com international B2B invoice/order. Extract:
- supplierName: Supplier / Seller company name
- orderNumber: Order ID / Invoice Number / PO Number
- orderDate: Order Date / Invoice Date (YYYY-MM-DD)
- currency: USD/CNY/etc. as shown
- chinaShipping: Domestic/inland shipping fee if mentioned
- discounts: Any discount amounts (positive number)
- totalPaid: Total amount paid / Grand total
- items[].name: Product name/description
- items[].specifications: Color/size/model/variant
- items[].quantity: Qty
- items[].unitPrice: Unit price
- items[].itemTotal: Line total`,

  aliexpress: `This is an AliExpress order confirmation/receipt. Extract:
- shopName: Seller/Store name
- orderNumber: Order ID / Order Number
- orderDate: Order Date (YYYY-MM-DD)
- paymentMethod: Payment method if shown
- currency: USD/EUR/etc.
- chinaShipping: Shipping fee
- discounts: Coupon/promo/discount amount (positive number)
- totalPaid: Total paid / Order total
- items[].name: Product title/name
- items[].specifications: Color/size/variant/spec
- items[].quantity: Quantity
- items[].unitPrice: Unit price
- items[].itemTotal: Item total`,

  manual: `This is a supplier invoice/receipt. Extract whatever is available:
- supplierName: Supplier/vendor name
- orderNumber: Order/invoice/receipt number
- orderDate: Date (YYYY-MM-DD)
- currency: Currency (CNY/USD/etc.)
- chinaShipping: Shipping/delivery fee
- discounts: Discount amount (positive number)
- totalPaid: Total amount paid / Grand total
- items[].name: Product/item name
- items[].specifications: Variant/spec/model info
- items[].quantity: Qty
- items[].unitPrice: Unit price
- items[].itemTotal: Line total`,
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

/* ── Helpers ───────────────────────────────────────────────── */

function extractJson(text: string): string {
  const fenceMatch = text.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fenceMatch) return fenceMatch[1].trim();
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start !== -1 && end !== -1) return text.slice(start, end + 1);
  return text.trim();
}

/**
 * Clean common PDF text extraction artifacts from Chinese supplier invoices:
 * - Normalize full-width digits/punctuation to ASCII (１２３ → 123)
 * - Normalize CJK compatibility ideographs to unified CJK
 * - Remove zero-width characters (soft hyphens, ZWNJs, etc.)
 * - Collapse excessive whitespace inserted between CJK characters
 * - Normalize Chinese date formats (2024年05月01日 → stays, but later used in prompt)
 */
function cleanPdfText(raw: string): string {
  return (
    raw
      // Remove zero-width / control characters (except newlines/tabs)
      .replace(/[\u00AD\u200B-\u200F\u202A-\u202E\uFEFF\u2060]/g, "")
      // Normalize full-width digits 0-9 → ASCII
      .replace(/[\uFF10-\uFF19]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      // Normalize full-width letters A-Z, a-z → ASCII
      .replace(/[\uFF21-\uFF3A\uFF41-\uFF5A]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0xfee0))
      // Normalize full-width common punctuation ：（）【】 → :()[]
      .replace(/\uFF1A/g, ":").replace(/\uFF08/g, "(").replace(/\uFF09/g, ")").replace(/\u3010/g, "[").replace(/\u3011/g, "]")
      // Collapse runs of more than 2 spaces (CJK fonts often insert spurious spaces)
      .replace(/ {3,}/g, "  ")
      // Remove spaces that were inserted between consecutive CJK characters by the PDF renderer
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf]) ([\u4e00-\u9fff\u3400-\u4dbf])/g, "$1$2")
      // Repeat the above pass (handles every-other-char spacing)
      .replace(/([\u4e00-\u9fff\u3400-\u4dbf]) ([\u4e00-\u9fff\u3400-\u4dbf])/g, "$1$2")
      .trim()
  );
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

    // 1. Extract text from PDF
    let text = "";
    try {
      const { PDFParse } = await import("pdf-parse");
      const parser = new PDFParse({ data: new Uint8Array(req.file.buffer) });
      const result = await parser.getText();
      text = cleanPdfText(result.text);
    } catch (err) {
      req.log.warn({ err }, "pdf-parse failed — PDF may be image-based");
    }

    if (!text.trim()) {
      res.status(422).json({
        error:
          "Could not extract text from this PDF. It may be a scanned image — try a generated PDF from the platform's order page.",
      });
      return;
    }

    // 2. Detect platform
    const platform = detectPlatform(text);
    const platformContext = PLATFORM_CONTEXT[platform];

    req.log.info({ platform, textLength: text.length }, "Invoice platform detected");

    // 3. Call Claude
    const client = new Anthropic({
      baseURL: process.env.AI_INTEGRATIONS_ANTHROPIC_BASE_URL,
      apiKey: process.env.AI_INTEGRATIONS_ANTHROPIC_API_KEY ?? "dummy",
    });

    let parsed: z.infer<typeof ParsedInvoiceSchema>;
    try {
      const message = await client.messages.create({
        model: "claude-haiku-4-5",
        max_tokens: 4096,
        messages: [
          {
            role: "user",
            content: `You are a bilingual (Chinese/English) purchase invoice parser for a New Zealand pet business that imports goods from China.
The invoice text may be entirely in Simplified Chinese (简体中文), entirely in English, or mixed.
Return ONLY a valid JSON object — no markdown fence, no explanation, no extra text.

=== PLATFORM CONTEXT ===
${platformContext}

=== IMPORTANT CHINESE FIELD MAPPING ===
商品名称 / 货品名称 → items[].name
规格 / 型号 / 颜色 / 尺寸 / 商品规格 → items[].specifications (combine into one string, e.g. "颜色:红色;尺寸:XL")
数量 / 件数 / 购买数量 → items[].quantity
单价 / 价格 → items[].unitPrice
小计 / 金额 → items[].itemTotal
店铺名称 / 卖家 / 店铺 → shopName
供应商 / 商家名称 → supplierName
订单号 / 订单编号 / 采购单号 → orderNumber
下单时间 / 创建时间 / 订单时间 → orderDate (convert to YYYY-MM-DD)
付款时间 / 支付时间 → paymentTime (convert to YYYY-MM-DD)
付款方式 / 支付方式 → paymentMethod
商品总价 / 商品总额 / 商品金额 → productTotal
运费 / 快递费 / 邮费 → chinaShipping (0 if 免运费/包邮)
优惠 / 红包 / 优惠券 / 满减 / 折扣 → discounts (sum as POSITIVE number)
实付款 / 应付总额 / 实际支付 / 需付金额 → totalPaid

=== JSON SCHEMA ===
{
  "platform": "${platform}",
  "supplierName": string or null,
  "shopName": string or null,
  "orderNumber": string or null,
  "orderDate": "YYYY-MM-DD" or null,
  "paymentTime": "YYYY-MM-DD" or null,
  "paymentMethod": string or null,
  "currency": "CNY",
  "productTotal": number or null,
  "chinaShipping": number or null,
  "discounts": number or null,
  "totalPaid": number or null,
  "items": [
    {
      "name": "PRESERVE Chinese characters exactly — do NOT translate",
      "specifications": "combine all variant info (颜色/尺寸/规格) — do NOT translate",
      "quantity": integer,
      "unitPrice": number,
      "itemTotal": number or null
    }
  ]
}

=== RULES ===
1. Extract ALL product line items — never omit any
2. PRESERVE Chinese text verbatim in name and specifications — do not translate to English
3. Numbers: strip currency symbols (¥ ￥ $ RMB 元), strip thousand separators (commas), output plain float
4. discounts: always a POSITIVE number (money saved). Sum ALL discount types (优惠券+红包+满减 etc.)
5. Chinese dates: "2024年5月1日" → "2024-05-01"; "2024/5/1" → "2024-05-01"; pad to 2-digit month/day
6. If 免运费 or 包邮, set chinaShipping to 0 (not null)
7. If a field genuinely not present, use null
8. items must not be empty if any product lines are visible in the text

=== INVOICE TEXT (first 10000 chars) ===
${text.slice(0, 10000)}`,
          },
        ],
      });

      const content = message.content[0];
      if (content.type !== "text") {
        req.log.error("Unexpected AI content type");
        res.status(500).json({ error: "Unexpected AI response" });
        return;
      }

      const jsonText = extractJson(content.text);
      parsed = ParsedInvoiceSchema.parse(JSON.parse(jsonText));
    } catch (err) {
      req.log.error({ err }, "Invoice AI parse error");
      res.status(422).json({
        error:
          "AI could not structure the invoice data. The PDF text may be too complex — try another file.",
      });
      return;
    }

    res.json(parsed);
  }
);

export default router;
