import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListProducts,
  useCreateProduct,
  useUpdateProduct,
  useCreateTransaction,
  useListShippingBatches,
  getListProductsQueryKey,
  getListTransactionsQueryKey,
  getGetSummaryQueryKey,
  TransactionInputType,
  type Product,
  type ShippingBatch,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Upload,
  FileText,
  ChevronRight,
  ChevronLeft,
  Check,
  X,
  AlertCircle,
  Loader2,
  Plus,
  Minus,
  Link2,
  AlertTriangle,
} from "lucide-react";
import {
  parseFile,
  autoDetectProductMapping,
  autoDetectTransactionMapping,
  mapRowToProduct,
  mapRowToTransaction,
  type ParsedFile,
} from "@/lib/export-import";
import { useT } from "@/lib/i18n";

/* ─────────────────────────────────────────────────────────── */
/*  Shared types                                               */
/* ─────────────────────────────────────────────────────────── */

type MainTab = "spreadsheet" | "pdf";

/* ── Spreadsheet ── */
type ImportType = "products" | "transactions";
type SpreadsheetStep = "upload" | "map" | "preview" | "done";

const PRODUCT_FIELDS = ["name", "sku", "costRmb", "exchangeRate", "sellingPrice", "stockQuantity"] as const;
const TRANSACTION_FIELDS = ["type", "amount", "description", "category", "date"] as const;

/* ── PDF ── */
type Platform = "taobao" | "tmall" | "1688" | "alibaba" | "aliexpress" | "manual";
type PdfStep = "upload" | "parsing" | "details" | "products" | "settings" | "saving" | "done";
type ItemAction = "create" | "link" | "skip";

interface InvoiceItem {
  name: string;
  specifications?: string | null;
  quantity: number;
  unitPrice: number;
  itemTotal?: number | null;
}

interface ParsedInvoice {
  platform: Platform;
  extractionMethod?: "text" | "ocr";
  supplierName?: string | null;
  shopName?: string | null;
  orderNumber?: string | null;
  orderDate?: string | null;
  paymentTime?: string | null;
  paymentMethod?: string | null;
  currency?: string;
  productTotal?: number | null;
  chinaShipping?: number | null;
  discounts?: number | null;
  totalPaid?: number | null;
  items: InvoiceItem[];
}

interface EditableHeader {
  supplierName: string;
  shopName: string;
  orderNumber: string;
  orderDate: string;
  paymentTime: string;
  paymentMethod: string;
  currency: string;
  productTotal: string;
  chinaShipping: string;
  discounts: string;
  totalPaid: string;
}

interface ItemState {
  action: ItemAction;
  linkedProductId: number | null;
  editedName: string;
  editedSpecs: string;
  editedQty: number;
  editedUnitCost: number;
}

interface PdfDoneStats {
  created: number;
  linked: number;
  errors: number;
  transactionsCreated: number;
  pdfPath: string | null;
}

/* ─────────────────────────────────────────────────────────── */
/*  Helpers                                                    */
/* ─────────────────────────────────────────────────────────── */

const PLATFORM_COLORS: Record<Platform, string> = {
  taobao: "bg-orange-100 text-orange-700 border-orange-200",
  tmall: "bg-red-100 text-red-700 border-red-200",
  "1688": "bg-blue-100 text-blue-700 border-blue-200",
  alibaba: "bg-orange-100 text-orange-700 border-orange-200",
  aliexpress: "bg-red-100 text-red-700 border-red-200",
  manual: "bg-muted text-muted-foreground border-border",
};

const PDF_STEP_ORDER: PdfStep[] = ["upload", "details", "products", "settings", "done"];

function pdfStepIndex(step: PdfStep): number {
  const s = step === "parsing" ? "upload" : step === "saving" ? "done" : step;
  return PDF_STEP_ORDER.indexOf(s as PdfStep);
}

function normalize(s: string) {
  return s.toLowerCase().replace(/[^\w\u4e00-\u9fff]+/g, " ").trim();
}

function findBestMatch(name: string, products: Product[]): Product | undefined {
  const n = normalize(name);
  const nWords = n.split(/\s+/).filter((w) => w.length > 1);
  for (const p of products) {
    const pn = normalize(p.name);
    if (pn === n || pn.includes(n) || n.includes(pn)) return p;
  }
  let bestScore = 0;
  let best: Product | undefined;
  for (const p of products) {
    const pWords = normalize(p.name).split(/\s+/).filter((w) => w.length > 1);
    const overlap = nWords.filter((w) => pWords.some((pw) => pw.includes(w) || w.includes(pw))).length;
    if (overlap > bestScore && overlap >= 2) { bestScore = overlap; best = p; }
  }
  return best;
}

function invoiceToHeader(inv: ParsedInvoice): EditableHeader {
  return {
    supplierName: inv.supplierName ?? "",
    shopName: inv.shopName ?? "",
    orderNumber: inv.orderNumber ?? "",
    orderDate: inv.orderDate ?? "",
    paymentTime: inv.paymentTime ?? "",
    paymentMethod: inv.paymentMethod ?? "",
    currency: inv.currency ?? "CNY",
    productTotal: inv.productTotal != null ? String(inv.productTotal) : "",
    chinaShipping: inv.chinaShipping != null ? String(inv.chinaShipping) : "",
    discounts: inv.discounts != null ? String(inv.discounts) : "",
    totalPaid: inv.totalPaid != null ? String(inv.totalPaid) : "",
  };
}

function buildItemStates(items: InvoiceItem[], products: Product[]): ItemState[] {
  return items.map((item) => {
    const match = findBestMatch(item.name, products);
    return {
      action: match ? "link" : "create",
      linkedProductId: match?.id ?? null,
      editedName: item.name,
      editedSpecs: item.specifications ?? "",
      editedQty: item.quantity,
      editedUnitCost: item.unitPrice,
    };
  });
}

async function uploadPdfToStorage(file: File): Promise<string | null> {
  try {
    const metaRes = await fetch("/api/storage/uploads/request-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
    });
    if (!metaRes.ok) return null;
    const { uploadURL, objectPath } = (await metaRes.json()) as { uploadURL: string; objectPath: string };
    const uploadRes = await fetch(uploadURL, { method: "PUT", body: file, headers: { "Content-Type": file.type } });
    return uploadRes.ok ? objectPath : null;
  } catch {
    return null;
  }
}

/* ─────────────────────────────────────────────────────────── */
/*  Step indicator                                             */
/* ─────────────────────────────────────────────────────────── */

function StepDots({
  steps,
  currentIndex,
  loading = false,
}: {
  steps: string[];
  currentIndex: number;
  loading?: boolean;
}) {
  return (
    <div className="flex items-center gap-1 text-xs text-muted-foreground mb-1">
      {steps.map((label, i) => (
        <span key={label} className="flex items-center gap-1">
          <span
            className={`w-5 h-5 rounded-full flex items-center justify-center font-medium text-[11px] transition-colors ${
              currentIndex === i
                ? "bg-primary text-primary-foreground"
                : currentIndex > i
                ? "bg-income/20 text-income"
                : "bg-muted text-muted-foreground"
            }`}
          >
            {currentIndex === i && loading ? (
              <Loader2 className="w-3 h-3 animate-spin" />
            ) : currentIndex > i ? (
              <Check className="w-3 h-3" />
            ) : (
              i + 1
            )}
          </span>
          <span className={currentIndex === i ? "text-foreground font-medium" : ""}>{label}</span>
          {i < steps.length - 1 && <ChevronRight className="w-3 h-3 opacity-40" />}
        </span>
      ))}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────── */
/*  ActionBtn                                                  */
/* ─────────────────────────────────────────────────────────── */

function ActionBtn({
  active, onClick, icon, label, variant = "primary", disabled = false,
}: {
  active: boolean; onClick: () => void; icon: React.ReactNode;
  label: string; variant?: "primary" | "muted"; disabled?: boolean;
}) {
  const activeClass =
    variant === "muted"
      ? "bg-muted border-border text-foreground"
      : "bg-primary text-primary-foreground border-primary";
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-medium transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
        active ? activeClass : "border-border text-muted-foreground hover:bg-muted"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}

/* ─────────────────────────────────────────────────────────── */
/*  Main dialog                                                */
/* ─────────────────────────────────────────────────────────── */

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ImportDialog({ open, onClose }: ImportDialogProps) {
  const t = useT();
  const queryClient = useQueryClient();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const createTransaction = useCreateTransaction();
  const { data: productsResp } = useListProducts();
  const { data: batches = [] } = useListShippingBatches() as { data: ShippingBatch[] | undefined };
  const products: Product[] = productsResp ?? [];

  /* ── Tab ── */
  const [tab, setTab] = useState<MainTab>("spreadsheet");

  /* ─────────────────────────────────────────────────────── */
  /*  Spreadsheet state                                      */
  /* ─────────────────────────────────────────────────────── */
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [ssStep, setSsStep] = useState<SpreadsheetStep>("upload");
  const [importType, setImportType] = useState<ImportType>("products");
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState({ done: 0, total: 0, errors: 0 });
  const [isDraggingSS, setIsDraggingSS] = useState(false);

  const resetSS = () => {
    setSsStep("upload");
    setParsed(null);
    setFileName("");
    setMapping({});
    setProgress({ done: 0, total: 0, errors: 0 });
  };

  const processSSFile = async (file: File) => {
    try {
      const result = await parseFile(file);
      setParsed(result);
      setFileName(file.name);
      const autoMap =
        importType === "products"
          ? autoDetectProductMapping(result.headers)
          : autoDetectTransactionMapping(result.headers);
      setMapping(autoMap);
      setSsStep("map");
    } catch {
      alert(t.importParseError);
    }
  };

  const previewRows = parsed ? parsed.rows.slice(0, 5) : [];
  const fields =
    importType === "products"
      ? PRODUCT_FIELDS.map((f) => ({ key: f, label: t[`importField_${f}` as keyof typeof t] as string }))
      : TRANSACTION_FIELDS.map((f) => ({ key: f, label: t[`importField_${f}` as keyof typeof t] as string }));
  const allMapped =
    importType === "products"
      ? PRODUCT_FIELDS.every((f) => mapping[f])
      : TRANSACTION_FIELDS.every((f) => f === "category" || mapping[f]);

  const runSSImport = async () => {
    if (!parsed) return;
    const rows = parsed.rows;
    setProgress({ done: 0, total: rows.length, errors: 0 });
    setSsStep("done");
    let errors = 0;
    for (let i = 0; i < rows.length; i++) {
      try {
        if (importType === "products") {
          const product = mapRowToProduct(rows[i], mapping);
          await new Promise<void>((resolve, reject) => {
            createProduct.mutate({ data: product }, { onSuccess: () => resolve(), onError: () => reject() });
          });
        } else {
          const tx = mapRowToTransaction(rows[i], mapping);
          await new Promise<void>((resolve, reject) => {
            createTransaction.mutate(
              { data: { ...tx, type: tx.type as TransactionInputType } },
              { onSuccess: () => resolve(), onError: () => reject() }
            );
          });
        }
      } catch {
        errors++;
      }
      setProgress({ done: i + 1, total: rows.length, errors });
    }
    queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
  };

  /* ─────────────────────────────────────────────────────── */
  /*  PDF state                                              */
  /* ─────────────────────────────────────────────────────── */
  const pdfInputRef = useRef<HTMLInputElement>(null);
  const pdfFileRef = useRef<File | null>(null);
  const [isDraggingPDF, setIsDraggingPDF] = useState(false);
  const [pdfStep, setPdfStep] = useState<PdfStep>("upload");
  const [platform, setPlatform] = useState<Platform>("manual");
  const [ocrMode, setOcrMode] = useState(false);
  const [header, setHeader] = useState<EditableHeader | null>(null);
  const [rawItems, setRawItems] = useState<InvoiceItem[]>([]);
  const [itemStates, setItemStates] = useState<ItemState[]>([]);
  const [parseError, setParseError] = useState<string | null>(null);

  // Settings step state
  const [exchangeRate, setExchangeRate] = useState("4.85");
  const [batchMonth, setBatchMonth] = useState(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  });
  const [createExpense, setCreateExpense] = useState(true);
  const [expenseCategory, setExpenseCategory] = useState("Inventory Purchase");
  const [createShippingExpense, setCreateShippingExpense] = useState(false);
  const [shippingCategory, setShippingCategory] = useState("International Freight");

  const [doneStats, setDoneStats] = useState<PdfDoneStats | null>(null);

  const resetPDF = () => {
    setPdfStep("upload");
    setPlatform("manual");
    setOcrMode(false);
    setHeader(null);
    setRawItems([]);
    setItemStates([]);
    setParseError(null);
    setDoneStats(null);
    pdfFileRef.current = null;
  };

  const patchHeader = (patch: Partial<EditableHeader>) =>
    setHeader((h) => (h ? { ...h, ...patch } : h));

  const updateItem = (i: number, patch: Partial<ItemState>) =>
    setItemStates((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  const processPdfFile = useCallback(
    async (file: File) => {
      if (file.type !== "application/pdf") {
        setParseError(t.invoiceParseError);
        return;
      }
      pdfFileRef.current = file;
      setPdfStep("parsing");
      setParseError(null);
      const form = new FormData();
      form.append("pdf", file);
      try {
        const resp = await fetch("/api/invoices/parse", { method: "POST", body: form });
        if (!resp.ok) {
          const body = await resp.json().catch(() => ({})) as { error?: string };
          setParseError(body.error ?? t.invoiceParseError);
          setPdfStep("upload");
          return;
        }
        const data: ParsedInvoice = await resp.json();
        setPlatform(data.platform ?? "manual");
        setOcrMode(data.extractionMethod === "ocr");
        setHeader(invoiceToHeader(data));
        setRawItems(data.items);
        setItemStates(buildItemStates(data.items, products));
        setPdfStep("details");
      } catch {
        setParseError(t.invoiceParseError);
        setPdfStep("upload");
      }
    },
    [products, t]
  );

  const matchingBatch = batches.find((b) => b.month === batchMonth);
  const chinaShippingRmb = parseFloat(header?.chinaShipping ?? "0") || 0;
  const currencySymbol = header?.currency && header.currency !== "CNY" ? "$" : "¥";
  const platformLabel = t[`invoicePlatform_${platform}` as keyof typeof t] as string ?? platform;
  const activeItems = itemStates.filter((s) => s.action !== "skip");

  const runPdfImport = async () => {
    if (!header) return;
    setPdfStep("saving");

    const pdfUploadPromise = pdfFileRef.current ? uploadPdfToStorage(pdfFileRef.current) : Promise.resolve(null);
    const rate = parseFloat(exchangeRate) || 4.85;

    let created = 0;
    let linked = 0;
    let errors = 0;
    let transactionsCreated = 0;

    for (let i = 0; i < itemStates.length; i++) {
      const state = itemStates[i];
      if (state.action === "skip") continue;
      try {
        if (state.action === "create") {
          const nameWithSpecs = state.editedSpecs
            ? `${state.editedName} (${state.editedSpecs})`
            : state.editedName;
          await new Promise<void>((resolve, reject) => {
            createProduct.mutate(
              {
                data: {
                  name: nameWithSpecs || rawItems[i]?.name || "Imported Product",
                  sku: `IMP-${Date.now()}-${i}`,
                  costRmb: state.editedUnitCost,
                  exchangeRate: rate,
                  sellingPrice: 0,
                  stockQuantity: state.editedQty,
                  batchMonth: batchMonth || null,
                },
              },
              { onSuccess: () => resolve(), onError: () => reject() }
            );
          });
          created++;
        } else if (state.action === "link" && state.linkedProductId !== null) {
          const existing = products.find((p) => p.id === state.linkedProductId);
          if (!existing) { errors++; continue; }
          await new Promise<void>((resolve, reject) => {
            updateProduct.mutate(
              {
                id: existing.id,
                data: {
                  name: existing.name,
                  sku: existing.sku,
                  costRmb: existing.costRmb,
                  exchangeRate: existing.exchangeRate,
                  sellingPrice: existing.sellingPrice,
                  stockQuantity: existing.stockQuantity + state.editedQty,
                  batchMonth: (batchMonth || existing.batchMonth) ?? null,
                },
              },
              { onSuccess: () => resolve(), onError: () => reject() }
            );
          });
          linked++;
        }
      } catch {
        errors++;
      }
    }

    const dateStr = header.orderDate || new Date().toISOString().slice(0, 10);
    const supplierLabel = header.shopName || header.supplierName || "Supplier";

    if (createExpense) {
      const totalRmb = parseFloat(header.totalPaid) || 0;
      const shipRmb = createShippingExpense ? chinaShippingRmb : 0;
      const goodsRmb = totalRmb - shipRmb;
      if (goodsRmb > 0) {
        try {
          await new Promise<void>((resolve, reject) => {
            createTransaction.mutate(
              {
                data: {
                  type: "expense" as TransactionInputType,
                  amount: Math.round(goodsRmb * rate * 100) / 100,
                  description: `${supplierLabel}${header.orderNumber ? ` #${header.orderNumber}` : ""}`,
                  category: expenseCategory,
                  date: dateStr,
                },
              },
              { onSuccess: () => resolve(), onError: () => reject() }
            );
          });
          transactionsCreated++;
        } catch { errors++; }
      }
    }

    if (createShippingExpense && chinaShippingRmb > 0) {
      try {
        await new Promise<void>((resolve, reject) => {
          createTransaction.mutate(
            {
              data: {
                type: "expense" as TransactionInputType,
                amount: Math.round(chinaShippingRmb * rate * 100) / 100,
                description: `${t.invoiceChinaShipping} — ${supplierLabel}`,
                category: shippingCategory,
                date: dateStr,
              },
            },
            { onSuccess: () => resolve(), onError: () => reject() }
          );
        });
        transactionsCreated++;
      } catch { errors++; }
    }

    queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });

    const pdfPath = await pdfUploadPromise;
    setDoneStats({ created, linked, errors, transactionsCreated, pdfPath });
    setPdfStep("done");
  };

  /* ── handle close ── */
  const handleClose = () => {
    resetSS();
    resetPDF();
    onClose();
  };

  /* ─────────────────────────────────────────────────────── */
  /*  Render                                                  */
  /* ─────────────────────────────────────────────────────── */

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="sm:max-w-[650px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t.importTitle}</DialogTitle>
        </DialogHeader>

        {/* ── Tab selector ── */}
        <div className="grid grid-cols-2 gap-1 bg-muted rounded-xl p-1 mb-1">
          {(["spreadsheet", "pdf"] as MainTab[]).map((tabKey) => (
            <button
              key={tabKey}
              onClick={() => setTab(tabKey)}
              className={`py-2 rounded-lg text-sm font-medium transition-all ${
                tab === tabKey
                  ? "bg-background shadow-sm text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid={`tab-import-${tabKey}`}
            >
              {tabKey === "spreadsheet" ? (
                <span className="flex items-center justify-center gap-1.5">
                  <Upload className="h-3.5 w-3.5" /> {t.importTabSpreadsheet}
                </span>
              ) : (
                <span className="flex items-center justify-center gap-1.5">
                  <FileText className="h-3.5 w-3.5" /> {t.importTabPdf}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* ════════════════════════════════════════════════ */}
        {/* SPREADSHEET TAB                                 */}
        {/* ════════════════════════════════════════════════ */}
        {tab === "spreadsheet" && (
          <>
            <StepDots
              steps={[t.importStep1, t.importStep2, t.importStep3, t.importStep4]}
              currentIndex={["upload", "map", "preview", "done"].indexOf(ssStep)}
            />

            {/* Step 1: Upload */}
            {ssStep === "upload" && (
              <div className="space-y-4">
                <div>
                  <p className="text-sm font-medium mb-2">{t.importTypeLabel}</p>
                  <div className="grid grid-cols-2 gap-2">
                    {(["products", "transactions"] as ImportType[]).map((type) => (
                      <button
                        key={type}
                        onClick={() => setImportType(type)}
                        className={`py-2.5 rounded-lg text-sm font-medium border transition-all ${
                          importType === type
                            ? "bg-primary text-primary-foreground border-primary shadow-sm"
                            : "bg-card border-border text-muted-foreground hover:bg-muted"
                        }`}
                        data-testid={`btn-import-type-${type}`}
                      >
                        {type === "products" ? t.exportScopeProducts : t.exportScopeTransactions}
                      </button>
                    ))}
                  </div>
                </div>
                <div
                  onDragOver={(e) => { e.preventDefault(); setIsDraggingSS(true); }}
                  onDragLeave={() => setIsDraggingSS(false)}
                  onDrop={(e) => { e.preventDefault(); setIsDraggingSS(false); const f = e.dataTransfer.files?.[0]; if (f) processSSFile(f); }}
                  onClick={() => fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                    isDraggingSS ? "border-primary bg-primary/5" : "border-border hover:border-primary/40 hover:bg-muted/30"
                  }`}
                  data-testid="dropzone-import"
                >
                  <Upload className="h-8 w-8 mx-auto mb-3 text-muted-foreground" />
                  <p className="text-sm font-medium">{t.importDropLabel}</p>
                  <p className="text-xs text-muted-foreground mt-1">{t.importDropHint}</p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".csv,.xlsx,.xls"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) processSSFile(f); }}
                    className="hidden"
                    data-testid="input-import-file"
                  />
                </div>
                <p className="text-xs text-muted-foreground text-center">{t.importTemplateHint}</p>
              </div>
            )}

            {/* Step 2: Map */}
            {ssStep === "map" && parsed && (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{fileName}</span>
                  <span className="text-muted-foreground">{parsed.rows.length} {t.importRows}</span>
                </div>
                <p className="text-sm font-medium">{t.importMapLabel}</p>
                <div className="space-y-2">
                  {fields.map(({ key, label }) => (
                    <div key={key} className="flex items-center gap-3">
                      <span className="text-sm w-36 shrink-0 text-muted-foreground">{label}</span>
                      <select
                        value={mapping[key] ?? ""}
                        onChange={(e) => setMapping((m) => ({ ...m, [key]: e.target.value }))}
                        className="flex-1 h-9 rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                        data-testid={`select-map-${key}`}
                      >
                        <option value="">{t.importMapSelectPlaceholder}</option>
                        {parsed.headers.map((h) => <option key={h} value={h}>{h}</option>)}
                      </select>
                      {mapping[key] ? <Check className="h-4 w-4 text-income shrink-0" /> : <AlertCircle className="h-4 w-4 text-muted-foreground shrink-0" />}
                    </div>
                  ))}
                </div>
                <div className="flex gap-2 pt-2">
                  <Button variant="outline" onClick={() => setSsStep("upload")} className="gap-1">
                    <ChevronLeft className="h-4 w-4" />{t.importBack}
                  </Button>
                  <Button onClick={() => setSsStep("preview")} disabled={!allMapped} className="flex-1" data-testid="btn-import-next">
                    {t.importPreview}<ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}

            {/* Step 3: Preview */}
            {ssStep === "preview" && parsed && (
              <div className="space-y-4">
                <p className="text-sm text-muted-foreground">
                  {t.importPreviewLabel} ({Math.min(5, previewRows.length)} {t.importPreviewOf} {parsed.rows.length})
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <table className="text-xs w-full">
                    <thead className="bg-muted/50">
                      <tr>
                        {fields.map(({ label }) => (
                          <th key={label} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap">{label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {previewRows.map((row, i) => {
                        const mapped = importType === "products" ? mapRowToProduct(row, mapping) : mapRowToTransaction(row, mapping);
                        return (
                          <tr key={i} className="border-t border-border/40">
                            {fields.map(({ key }) => (
                              <td key={key} className="px-3 py-2 text-foreground whitespace-nowrap max-w-[140px] truncate">
                                {String((mapped as unknown as Record<string, unknown>)[key] ?? "")}
                              </td>
                            ))}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                {parsed.rows.length > 5 && (
                  <p className="text-xs text-muted-foreground text-center">+{parsed.rows.length - 5} {t.importMoreRows}</p>
                )}
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setSsStep("map")} className="gap-1">
                    <ChevronLeft className="h-4 w-4" />{t.importBack}
                  </Button>
                  <Button onClick={runSSImport} className="flex-1 gap-2" data-testid="btn-import-confirm">
                    <Upload className="h-4 w-4" />{t.importConfirm} {parsed.rows.length} {t.importRows}
                  </Button>
                </div>
              </div>
            )}

            {/* Step 4: Done */}
            {ssStep === "done" && (
              <div className="space-y-5 text-center py-4">
                {progress.done < progress.total ? (
                  <>
                    <Loader2 className="h-10 w-10 mx-auto animate-spin text-primary" />
                    <div>
                      <p className="text-sm font-medium">{t.importingLabel}</p>
                      <p className="text-xs text-muted-foreground mt-1">{progress.done} / {progress.total}</p>
                    </div>
                    <div className="w-full bg-muted rounded-full h-2">
                      <div className="bg-primary h-2 rounded-full transition-all duration-200" style={{ width: `${(progress.done / progress.total) * 100}%` }} />
                    </div>
                  </>
                ) : (
                  <>
                    <div className={`h-12 w-12 mx-auto rounded-full flex items-center justify-center ${progress.errors === 0 ? "bg-income/10" : "bg-amber-50"}`}>
                      {progress.errors === 0 ? <Check className="h-6 w-6 text-income" /> : <AlertCircle className="h-6 w-6 text-amber-500" />}
                    </div>
                    <div>
                      <p className="text-sm font-medium">{progress.done - progress.errors} / {progress.total} {t.importDoneLabel}</p>
                      {progress.errors > 0 && <p className="text-xs text-amber-600 mt-1">{progress.errors} {t.importDoneErrors}</p>}
                    </div>
                    <div className="flex gap-2 justify-center">
                      <Button variant="outline" onClick={resetSS} className="gap-1"><Upload className="h-4 w-4" />{t.importAgain}</Button>
                      <Button onClick={handleClose}>{t.importClose}</Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}

        {/* ════════════════════════════════════════════════ */}
        {/* PDF TAB                                         */}
        {/* ════════════════════════════════════════════════ */}
        {tab === "pdf" && (
          <>
            <StepDots
              steps={[t.invoicePdfStep1, t.invoicePdfStep2, t.invoicePdfStep3, t.invoicePdfStep4, t.invoicePdfStep5]}
              currentIndex={pdfStepIndex(pdfStep)}
              loading={pdfStep === "parsing" || pdfStep === "saving"}
            />

            {/* ── Step 1: Upload ── */}
            {(pdfStep === "upload" || pdfStep === "parsing") && (
              <div className="space-y-4">
                {parseError && (
                  <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" /><span>{parseError}</span>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5 justify-center">
                  {(["1688", "taobao", "tmall", "alibaba", "aliexpress", "manual"] as Platform[]).map((p) => (
                    <span key={p} className={`text-xs px-2 py-0.5 rounded-full border font-medium ${PLATFORM_COLORS[p]}`}>
                      {t[`invoicePlatform_${p}` as keyof typeof t] as string}
                    </span>
                  ))}
                </div>

                {pdfStep === "parsing" ? (
                  <div className="flex flex-col items-center gap-3 py-10">
                    <Loader2 className="h-10 w-10 animate-spin text-primary" />
                    <p className="text-sm font-medium">{t.invoiceParsing}</p>
                  </div>
                ) : (
                  <div
                    onDragOver={(e) => { e.preventDefault(); setIsDraggingPDF(true); }}
                    onDragLeave={() => setIsDraggingPDF(false)}
                    onDrop={(e) => { e.preventDefault(); setIsDraggingPDF(false); const f = e.dataTransfer.files?.[0]; if (f) processPdfFile(f); }}
                    onClick={() => pdfInputRef.current?.click()}
                    className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                      isDraggingPDF ? "border-primary bg-primary/5" : "border-border hover:border-primary/50 hover:bg-muted/30"
                    }`}
                  >
                    <FileText className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
                    <p className="text-sm font-medium">{t.invoiceDropLabel}</p>
                    <p className="text-xs text-muted-foreground mt-1">{t.invoiceDropHint}</p>
                    <input
                      ref={pdfInputRef}
                      type="file"
                      accept="application/pdf,.pdf"
                      onChange={(e) => { const f = e.target.files?.[0]; if (f) processPdfFile(f); e.target.value = ""; }}
                      className="hidden"
                      data-testid="input-invoice-pdf"
                    />
                  </div>
                )}
              </div>
            )}

            {/* ── Step 2: Invoice Details (editable header) ── */}
            {pdfStep === "details" && header && (
              <div className="space-y-4">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${PLATFORM_COLORS[platform]}`}>{platformLabel}</span>
                  {ocrMode && (
                    <span className="text-xs px-2.5 py-1 rounded-full border font-medium bg-violet-50 text-violet-700 border-violet-200 flex items-center gap-1">
                      <span className="inline-block w-1.5 h-1.5 rounded-full bg-violet-400" />
                      {t.invoiceOcrBadge}
                    </span>
                  )}
                  {header.orderNumber && <span className="text-xs text-muted-foreground font-mono"># {header.orderNumber}</span>}
                </div>
                <p className="text-sm font-medium">{t.invoiceEditHeader}</p>
                <div className="grid grid-cols-2 gap-3">
                  {([
                    ["supplierName", t.invoiceSupplier],
                    ["shopName", t.invoiceShopName],
                    ["orderNumber", t.invoiceOrderNumber],
                    ["orderDate", t.invoiceOrderDate],
                    ["paymentTime", t.invoicePaymentTime],
                    ["paymentMethod", t.invoicePaymentMethod],
                    ["currency", t.invoiceCurrency],
                    ["productTotal", t.invoiceProductTotal],
                    ["chinaShipping", t.invoiceChinaShipping],
                    ["discounts", t.invoiceDiscounts],
                    ["totalPaid", t.invoiceTotalPaid],
                  ] as [keyof EditableHeader, string][]).map(([field, label]) => (
                    <div key={field} className="space-y-1">
                      <Label className="text-xs text-muted-foreground">{label}</Label>
                      <Input
                        value={header[field]}
                        onChange={(e) => patchHeader({ [field]: e.target.value })}
                        className="h-8 text-sm"
                        placeholder="—"
                      />
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-3 py-2">{t.invoiceImportSubtitle}</p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={resetPDF} className="gap-1"><X className="h-4 w-4" />{t.importBack}</Button>
                  <Button onClick={() => setPdfStep("products")} className="flex-1" data-testid="btn-pdf-next-details">
                    {t.invoiceItemsHeading} ({rawItems.length})<ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}

            {/* ── Step 3: Products ── */}
            {pdfStep === "products" && header && (
              <div className="space-y-4">
                <p className="text-sm font-medium">{t.invoiceItemsHeading} ({rawItems.length})</p>
                {rawItems.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-4 text-center">{t.invoiceNoItems}</p>
                ) : (
                  <div className="space-y-2 max-h-[44vh] overflow-y-auto pr-1">
                    {rawItems.map((item, i) => {
                      const state = itemStates[i];
                      if (!state) return null;
                      const suggested = findBestMatch(item.name, products);
                      return (
                        <div key={i} className={`rounded-xl border p-3 space-y-2 text-sm transition-colors ${state.action === "skip" ? "opacity-50 bg-muted/20" : "bg-card"}`}>
                          <input
                            value={state.editedName}
                            onChange={(e) => updateItem(i, { editedName: e.target.value })}
                            disabled={state.action === "skip"}
                            placeholder={t.invoiceColProduct}
                            className="w-full font-medium bg-transparent border-0 border-b border-border/40 focus:outline-none focus:border-primary text-sm pb-0.5"
                          />
                          <div className="flex items-center gap-2 flex-wrap">
                            <input
                              value={state.editedSpecs}
                              onChange={(e) => updateItem(i, { editedSpecs: e.target.value })}
                              disabled={state.action === "skip"}
                              placeholder={t.invoiceColSpecs}
                              className="flex-1 min-w-[100px] text-xs bg-transparent border border-border/40 rounded px-2 py-1 focus:outline-none focus:border-primary text-muted-foreground"
                            />
                            <div className="flex items-center gap-1 shrink-0">
                              <button onClick={() => updateItem(i, { editedQty: Math.max(1, state.editedQty - 1) })} disabled={state.action === "skip"} className="w-6 h-6 rounded border flex items-center justify-center hover:bg-muted disabled:opacity-40"><Minus className="w-3 h-3" /></button>
                              <input type="number" min="1" value={state.editedQty} onChange={(e) => updateItem(i, { editedQty: Math.max(1, parseInt(e.target.value) || 1) })} disabled={state.action === "skip"} className="w-12 text-center border rounded h-6 text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary" />
                              <button onClick={() => updateItem(i, { editedQty: state.editedQty + 1 })} disabled={state.action === "skip"} className="w-6 h-6 rounded border flex items-center justify-center hover:bg-muted disabled:opacity-40"><Plus className="w-3 h-3" /></button>
                            </div>
                            <div className="flex items-center gap-0.5 shrink-0">
                              <span className="text-xs text-muted-foreground">{currencySymbol}</span>
                              <input type="number" min="0" step="0.01" value={state.editedUnitCost} onChange={(e) => updateItem(i, { editedUnitCost: parseFloat(e.target.value) || 0 })} disabled={state.action === "skip"} className="w-20 border rounded h-6 text-xs text-right px-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary" />
                            </div>
                          </div>
                          {suggested && state.action !== "skip" && (
                            <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">{t.invoiceMatchSuggestion} <span className="font-medium">{suggested.name}</span></p>
                          )}
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <ActionBtn active={state.action === "create"} onClick={() => updateItem(i, { action: "create", linkedProductId: null })} icon={<Plus className="w-3 h-3" />} label={t.invoiceActionCreate} />
                            <ActionBtn active={state.action === "link"} onClick={() => updateItem(i, { action: "link", linkedProductId: suggested?.id ?? (products[0]?.id ?? null) })} icon={<Link2 className="w-3 h-3" />} label={t.invoiceActionLink} disabled={products.length === 0} />
                            <ActionBtn active={state.action === "skip"} onClick={() => updateItem(i, { action: "skip", linkedProductId: null })} icon={<Minus className="w-3 h-3" />} label={t.invoiceActionSkip} variant="muted" />
                          </div>
                          {state.action === "link" && (
                            <select value={state.linkedProductId ?? ""} onChange={(e) => updateItem(i, { linkedProductId: parseInt(e.target.value) || null })} className="w-full h-8 rounded-lg border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring">
                              <option value="">{t.invoiceSelectProduct}</option>
                              {products.map((p) => <option key={p.id} value={p.id}>{p.name} — stock: {p.stockQuantity}</option>)}
                            </select>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-3 py-2">{t.invoiceSellingPriceNote}</p>
                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setPdfStep("details")} className="gap-1"><ChevronLeft className="h-4 w-4" />{t.importBack}</Button>
                  <Button onClick={() => setPdfStep("settings")} disabled={activeItems.length === 0} className="flex-1" data-testid="btn-pdf-next-products">
                    {t.invoicePdfStep4}<ChevronRight className="h-4 w-4 ml-1" />
                  </Button>
                </div>
              </div>
            )}

            {/* ── Step 4: Settings ── */}
            {pdfStep === "settings" && header && (
              <div className="space-y-4">
                {/* Exchange rate + batch month */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">{t.invoiceExchangeRate}</Label>
                    <Input type="number" step="0.01" min="0.01" value={exchangeRate} onChange={(e) => setExchangeRate(e.target.value)} className="h-9" />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">{t.invoiceBatchMonth}</Label>
                    <Input type="month" value={batchMonth} onChange={(e) => setBatchMonth(e.target.value)} className="h-9" />
                  </div>
                </div>

                {/* Batch warning */}
                {batchMonth && !matchingBatch && (
                  <div className="flex items-start gap-2 rounded-lg bg-amber-50 border border-amber-200 p-3 text-sm text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" /><span>{t.invoiceBatchWarning}</span>
                  </div>
                )}
                {batchMonth && matchingBatch && (
                  <div className="flex items-center gap-2 rounded-lg bg-income/5 border border-income/20 p-3 text-sm text-income">
                    <Check className="h-4 w-4 shrink-0" /><span>{t.invoiceBatchFound}</span>
                  </div>
                )}

                {/* Expense transaction */}
                <div className="rounded-xl border p-3 space-y-3">
                  <label className="flex items-start gap-2 cursor-pointer">
                    <input type="checkbox" checked={createExpense} onChange={(e) => setCreateExpense(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-input accent-primary" />
                    <div>
                      <p className="text-sm font-medium">{t.invoiceCreateExpense}</p>
                      <p className="text-xs text-muted-foreground mt-0.5">{t.invoiceCreateExpenseHint}</p>
                    </div>
                  </label>
                  {createExpense && (
                    <div className="pl-6 space-y-2">
                      <Label className="text-xs text-muted-foreground">{t.invoiceExpenseCategory}</Label>
                      <select value={expenseCategory} onChange={(e) => setExpenseCategory(e.target.value)} className="w-full h-8 rounded-lg border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                        <option value="Inventory Purchase">{t.invoiceCategoryInventoryPurchase}</option>
                        <option value="International Freight">{t.invoiceCategoryFreight}</option>
                        <option value="Supplies">Supplies</option>
                        <option value="Other">Other</option>
                      </select>
                    </div>
                  )}
                </div>

                {/* Shipping expense */}
                {chinaShippingRmb > 0 && (
                  <div className="rounded-xl border p-3 space-y-3">
                    <label className="flex items-start gap-2 cursor-pointer">
                      <input type="checkbox" checked={createShippingExpense} onChange={(e) => setCreateShippingExpense(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-input accent-primary" />
                      <div>
                        <p className="text-sm font-medium">{t.invoiceShippingExpense}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">{currencySymbol}{header.chinaShipping} {t.invoiceChinaShipping}</p>
                      </div>
                    </label>
                    {createShippingExpense && (
                      <div className="pl-6 space-y-2">
                        <Label className="text-xs text-muted-foreground">{t.invoiceExpenseCategory}</Label>
                        <select value={shippingCategory} onChange={(e) => setShippingCategory(e.target.value)} className="w-full h-8 rounded-lg border border-input bg-background px-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring">
                          <option value="International Freight">{t.invoiceCategoryFreight}</option>
                          <option value="Inventory Purchase">{t.invoiceCategoryInventoryPurchase}</option>
                        </select>
                      </div>
                    )}
                  </div>
                )}

                {/* Summary */}
                <div className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-3 py-2 space-y-1">
                  <p>↳ {activeItems.filter((s) => s.action === "create").length} {t.invoiceDoneCreated}, {activeItems.filter((s) => s.action === "link").length} {t.invoiceDoneLinked}</p>
                  {(createExpense || createShippingExpense) && <p>↳ {t.invoiceCreateExpense}</p>}
                </div>

                <div className="flex gap-2">
                  <Button variant="outline" onClick={() => setPdfStep("products")} className="gap-1"><ChevronLeft className="h-4 w-4" />{t.importBack}</Button>
                  <Button onClick={runPdfImport} className="flex-1 gap-2" data-testid="btn-pdf-confirm">
                    <Check className="h-4 w-4" />{t.invoiceConfirmBtn}
                  </Button>
                </div>
              </div>
            )}

            {/* ── Step 5: Saving / Done ── */}
            {(pdfStep === "saving" || pdfStep === "done") && (
              <div className="space-y-5 text-center py-6">
                {pdfStep === "saving" || doneStats === null ? (
                  <>
                    <Loader2 className="h-10 w-10 mx-auto animate-spin text-primary" />
                    <p className="text-sm font-medium">{t.invoiceImportingLabel}</p>
                  </>
                ) : (
                  <>
                    <div className={`h-12 w-12 mx-auto rounded-full flex items-center justify-center ${doneStats.errors === 0 ? "bg-income/10" : "bg-amber-50"}`}>
                      {doneStats.errors === 0 ? <Check className="h-6 w-6 text-income" /> : <AlertCircle className="h-6 w-6 text-amber-500" />}
                    </div>
                    <div className="space-y-1">
                      <p className="text-base font-semibold">{t.invoiceDoneTitle}</p>
                      {doneStats.created > 0 && <p className="text-sm text-muted-foreground">{doneStats.created} {t.invoiceDoneCreated}</p>}
                      {doneStats.linked > 0 && <p className="text-sm text-muted-foreground">{doneStats.linked} {t.invoiceDoneLinked}</p>}
                      {doneStats.transactionsCreated > 0 && <p className="text-sm text-muted-foreground">{doneStats.transactionsCreated} {t.invoiceDoneTransactions}</p>}
                      {doneStats.errors > 0 && <p className="text-sm text-amber-600">{doneStats.errors} {t.invoiceDoneErrors}</p>}
                      {doneStats.pdfPath && <p className="text-xs text-muted-foreground flex items-center justify-center gap-1"><FileText className="h-3 w-3" />{t.invoicePdfSaved}</p>}
                    </div>
                    <div className="flex gap-2 justify-center">
                      <Button variant="outline" onClick={resetPDF} className="gap-1"><FileText className="h-4 w-4" />{t.invoiceImportAnother}</Button>
                      <Button onClick={handleClose}>{t.importClose}</Button>
                    </div>
                  </>
                )}
              </div>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
