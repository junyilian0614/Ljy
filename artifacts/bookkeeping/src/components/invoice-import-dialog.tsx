import { useState, useRef, useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListProducts,
  useCreateProduct,
  useUpdateProduct,
  getListProductsQueryKey,
  getGetSummaryQueryKey,
  type Product,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  FileText,
  Upload,
  Loader2,
  Check,
  AlertCircle,
  ChevronLeft,
  Link2,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { useT } from "@/lib/i18n";

/* ── Types ────────────────────────────────────────────────── */

type Platform = "taobao" | "tmall" | "1688" | "alibaba" | "aliexpress" | "manual";

interface InvoiceItem {
  name: string;
  specifications?: string | null;
  quantity: number;
  unitPrice: number;
  itemTotal?: number | null;
}

interface ParsedInvoice {
  platform: Platform;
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

type ItemAction = "create" | "link" | "skip";

interface ItemState {
  action: ItemAction;
  linkedProductId: number | null;
  editedName: string;
  editedSpecs: string;
  editedQty: number;
  editedUnitCost: number;
}

type Step = "upload" | "parsing" | "preview" | "done";

interface DoneStats {
  created: number;
  linked: number;
  errors: number;
  pdfPath: string | null;
}

/* ── Helpers ──────────────────────────────────────────────── */

const PLATFORM_COLORS: Record<Platform, string> = {
  taobao: "bg-orange-100 text-orange-700 border-orange-200",
  tmall: "bg-red-100 text-red-700 border-red-200",
  "1688": "bg-blue-100 text-blue-700 border-blue-200",
  alibaba: "bg-orange-100 text-orange-700 border-orange-200",
  aliexpress: "bg-red-100 text-red-700 border-red-200",
  manual: "bg-muted text-muted-foreground border-border",
};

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

async function uploadPdfToStorage(file: File): Promise<string | null> {
  try {
    const metaRes = await fetch("/api/storage/uploads/request-url", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
    });
    if (!metaRes.ok) return null;
    const { uploadURL, objectPath } = (await metaRes.json()) as { uploadURL: string; objectPath: string };
    const uploadRes = await fetch(uploadURL, {
      method: "PUT",
      body: file,
      headers: { "Content-Type": file.type },
    });
    return uploadRes.ok ? objectPath : null;
  } catch {
    return null;
  }
}

/* ── Dialog ───────────────────────────────────────────────── */

interface Props {
  open: boolean;
  onClose: () => void;
}

export function InvoiceImportDialog({ open, onClose }: Props) {
  const t = useT();
  const queryClient = useQueryClient();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const { data: productsResp } = useListProducts();
  const products: Product[] = productsResp ?? [];

  const fileInputRef = useRef<HTMLInputElement>(null);
  const pdfFileRef = useRef<File | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [step, setStep] = useState<Step>("upload");
  const [platform, setPlatform] = useState<Platform>("manual");
  const [header, setHeader] = useState<EditableHeader | null>(null);
  const [headerExpanded, setHeaderExpanded] = useState(false);
  const [itemStates, setItemStates] = useState<ItemState[]>([]);
  const [exchangeRate, setExchangeRate] = useState("4.85");
  const [batchMonth, setBatchMonth] = useState(() => {
    const n = new Date();
    return `${n.getFullYear()}-${String(n.getMonth() + 1).padStart(2, "0")}`;
  });
  const [parseError, setParseError] = useState<string | null>(null);
  const [doneStats, setDoneStats] = useState<DoneStats | null>(null);
  const [rawItems, setRawItems] = useState<InvoiceItem[]>([]);

  /* ── Helpers ── */

  const reset = () => {
    setStep("upload");
    setPlatform("manual");
    setHeader(null);
    setHeaderExpanded(false);
    setItemStates([]);
    setParseError(null);
    setDoneStats(null);
    setRawItems([]);
    pdfFileRef.current = null;
  };

  const handleClose = () => { reset(); onClose(); };

  const patchHeader = (patch: Partial<EditableHeader>) =>
    setHeader((h) => (h ? { ...h, ...patch } : h));

  const buildItemStates = (items: InvoiceItem[]): ItemState[] =>
    items.map((item) => {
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

  const updateItem = (i: number, patch: Partial<ItemState>) =>
    setItemStates((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  /* ── PDF parse ── */

  const processFile = useCallback(
    async (file: File) => {
      if (file.type !== "application/pdf") {
        setParseError(t.invoiceParseError);
        return;
      }
      pdfFileRef.current = file;
      setStep("parsing");
      setParseError(null);

      // Start PDF upload in background
      const pdfUploadPromise = uploadPdfToStorage(file);

      const form = new FormData();
      form.append("pdf", file);
      try {
        const resp = await fetch("/api/invoices/parse", { method: "POST", body: form });
        if (!resp.ok) {
          const body = await resp.json().catch(() => ({})) as { error?: string };
          setParseError(body.error ?? t.invoiceParseError);
          setStep("upload");
          return;
        }
        const data: ParsedInvoice = await resp.json();
        setPlatform(data.platform ?? "manual");
        setHeader(invoiceToHeader(data));
        setRawItems(data.items);
        setItemStates(buildItemStates(data.items));
        setStep("preview");

        // Store upload promise result for use in done screen
        pdfUploadPromise.then((path) => {
          if (path) {
            setDoneStats((prev) => prev ? { ...prev, pdfPath: path } : null);
          }
        });
      } catch {
        setParseError(t.invoiceParseError);
        setStep("upload");
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [products, t]
  );

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  /* ── Import ── */

  const activeItems = itemStates.filter((s) => s.action !== "skip");

  const runImport = async () => {
    if (!header) return;
    const pdfUploadFinal = pdfFileRef.current ? uploadPdfToStorage(pdfFileRef.current) : Promise.resolve(null);

    setStep("done");
    let created = 0;
    let linked = 0;
    let errors = 0;
    const rate = parseFloat(exchangeRate) || 4.85;

    for (let i = 0; i < itemStates.length; i++) {
      const state = itemStates[i];
      if (state.action === "skip") continue;

      try {
        if (state.action === "create") {
          await new Promise<void>((resolve, reject) => {
            const sku = `IMP-${Date.now()}-${i}`;
            const nameWithSpecs = state.editedSpecs
              ? `${state.editedName} (${state.editedSpecs})`
              : state.editedName;
            createProduct.mutate(
              {
                data: {
                  name: nameWithSpecs || rawItems[i]?.name || "Imported Product",
                  sku,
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

    queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });

    const pdfPath = await pdfUploadFinal;
    setDoneStats({ created, linked, errors, pdfPath });
  };

  /* ── Platform label ── */

  const platformLabel = t[`invoicePlatform_${platform}` as keyof typeof t] as string ?? platform;
  const currencySymbol = header?.currency === "CNY" || !header?.currency ? "¥" : "$";

  /* ── Render ── */

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="sm:max-w-[700px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary shrink-0" />
            {t.invoiceImportTitle}
          </DialogTitle>
          {step === "upload" && (
            <DialogDescription>{t.invoiceImportSubtitle}</DialogDescription>
          )}
        </DialogHeader>

        {/* ── UPLOAD ── */}
        {step === "upload" && (
          <div className="space-y-4">
            {parseError && (
              <div className="flex items-start gap-2 rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{parseError}</span>
              </div>
            )}

            {/* Platform badges */}
            <div className="flex flex-wrap gap-1.5 justify-center">
              {(["1688", "taobao", "tmall", "alibaba", "aliexpress", "manual"] as Platform[]).map((p) => (
                <span
                  key={p}
                  className={`text-xs px-2 py-0.5 rounded-full border font-medium ${PLATFORM_COLORS[p]}`}
                >
                  {t[`invoicePlatform_${p}` as keyof typeof t] as string}
                </span>
              ))}
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors ${
                isDragging
                  ? "border-primary bg-primary/5"
                  : "border-border hover:border-primary/50 hover:bg-muted/30"
              }`}
            >
              <FileText className="h-10 w-10 mx-auto mb-3 text-muted-foreground" />
              <p className="text-sm font-medium">{t.invoiceDropLabel}</p>
              <p className="text-xs text-muted-foreground mt-1">{t.invoiceDropHint}</p>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) processFile(f);
                  e.target.value = "";
                }}
                className="hidden"
                data-testid="input-invoice-pdf"
              />
            </div>
          </div>
        )}

        {/* ── PARSING ── */}
        {step === "parsing" && (
          <div className="flex flex-col items-center gap-4 py-12">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium">{t.invoiceParsing}</p>
          </div>
        )}

        {/* ── PREVIEW ── */}
        {step === "preview" && header && (
          <div className="space-y-4">
            {/* Platform badge */}
            <div className="flex items-center gap-2">
              <span className={`text-xs px-2.5 py-1 rounded-full border font-medium ${PLATFORM_COLORS[platform]}`}>
                {platformLabel}
              </span>
              {header.orderNumber && (
                <span className="text-xs text-muted-foreground font-mono"># {header.orderNumber}</span>
              )}
            </div>

            {/* Editable header (collapsible) */}
            <div className="rounded-xl border overflow-hidden">
              <button
                className="w-full flex items-center justify-between px-4 py-2.5 bg-muted/40 text-sm font-medium hover:bg-muted/60 transition-colors"
                onClick={() => setHeaderExpanded((v) => !v)}
              >
                <span>{t.invoiceEditHeader}</span>
                {headerExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              </button>

              {/* Summary row — always visible */}
              <div className="px-4 py-3 grid grid-cols-2 sm:grid-cols-4 gap-x-4 gap-y-2 text-sm">
                {header.supplierName || header.shopName ? (
                  <div className="col-span-2">
                    <p className="text-xs text-muted-foreground">{header.shopName ? t.invoiceShopName : t.invoiceSupplier}</p>
                    <p className="font-medium truncate">{header.shopName || header.supplierName}</p>
                  </div>
                ) : null}
                {header.orderDate && (
                  <div>
                    <p className="text-xs text-muted-foreground">{t.invoiceOrderDate}</p>
                    <p className="font-medium">{header.orderDate}</p>
                  </div>
                )}
                {header.totalPaid && (
                  <div>
                    <p className="text-xs text-muted-foreground">{t.invoiceTotalPaid}</p>
                    <p className="font-medium text-expense">{currencySymbol}{header.totalPaid}</p>
                  </div>
                )}
              </div>

              {/* Expanded editable fields */}
              {headerExpanded && (
                <div className="border-t px-4 py-3 grid grid-cols-2 gap-3">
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
              )}
            </div>

            {/* Import settings */}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">{t.invoiceExchangeRate}</Label>
                <Input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={exchangeRate}
                  onChange={(e) => setExchangeRate(e.target.value)}
                  className="h-9"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground">{t.invoiceBatchMonth}</Label>
                <Input
                  type="month"
                  value={batchMonth}
                  onChange={(e) => setBatchMonth(e.target.value)}
                  className="h-9"
                />
              </div>
            </div>

            {/* Items */}
            <div>
              <p className="text-sm font-medium mb-2">
                {t.invoiceItemsHeading} ({rawItems.length})
              </p>
              {rawItems.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">{t.invoiceNoItems}</p>
              ) : (
                <div className="space-y-2">
                  {rawItems.map((item, i) => {
                    const state = itemStates[i];
                    if (!state) return null;
                    const suggested = findBestMatch(item.name, products);

                    return (
                      <div
                        key={i}
                        className={`rounded-xl border p-3 space-y-2.5 text-sm transition-colors ${
                          state.action === "skip" ? "opacity-50 bg-muted/20" : "bg-card"
                        }`}
                      >
                        {/* Product name */}
                        <input
                          value={state.editedName}
                          onChange={(e) => updateItem(i, { editedName: e.target.value })}
                          disabled={state.action === "skip"}
                          placeholder={t.invoiceColProduct}
                          className="w-full font-medium bg-transparent border-0 border-b border-border/40 focus:outline-none focus:border-primary text-sm pb-0.5"
                        />

                        {/* Specs + qty + price row */}
                        <div className="flex items-center gap-2 flex-wrap">
                          {/* Specs */}
                          <input
                            value={state.editedSpecs}
                            onChange={(e) => updateItem(i, { editedSpecs: e.target.value })}
                            disabled={state.action === "skip"}
                            placeholder={t.invoiceColSpecs}
                            className="flex-1 min-w-[100px] text-xs bg-transparent border border-border/40 rounded px-2 py-1 focus:outline-none focus:border-primary text-muted-foreground"
                          />

                          {/* Qty stepper */}
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              onClick={() => updateItem(i, { editedQty: Math.max(1, state.editedQty - 1) })}
                              disabled={state.action === "skip"}
                              className="w-6 h-6 rounded border flex items-center justify-center hover:bg-muted disabled:opacity-40"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <input
                              type="number"
                              min="1"
                              value={state.editedQty}
                              onChange={(e) => updateItem(i, { editedQty: Math.max(1, parseInt(e.target.value) || 1) })}
                              disabled={state.action === "skip"}
                              className="w-12 text-center border rounded h-6 text-xs bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                            <button
                              onClick={() => updateItem(i, { editedQty: state.editedQty + 1 })}
                              disabled={state.action === "skip"}
                              className="w-6 h-6 rounded border flex items-center justify-center hover:bg-muted disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>

                          {/* Unit price */}
                          <div className="flex items-center gap-0.5 shrink-0">
                            <span className="text-xs text-muted-foreground">{currencySymbol}</span>
                            <input
                              type="number"
                              min="0"
                              step="0.01"
                              value={state.editedUnitCost}
                              onChange={(e) => updateItem(i, { editedUnitCost: parseFloat(e.target.value) || 0 })}
                              disabled={state.action === "skip"}
                              className="w-20 border rounded h-6 text-xs text-right px-1 bg-background focus:outline-none focus:ring-1 focus:ring-primary"
                            />
                          </div>
                        </div>

                        {/* Match suggestion */}
                        {suggested && state.action !== "skip" && (
                          <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
                            {t.invoiceMatchSuggestion} <span className="font-medium">{suggested.name}</span>
                          </p>
                        )}

                        {/* Action buttons */}
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <ActionBtn
                            active={state.action === "create"}
                            onClick={() => updateItem(i, { action: "create", linkedProductId: null })}
                            icon={<Plus className="w-3 h-3" />}
                            label={t.invoiceActionCreate}
                          />
                          <ActionBtn
                            active={state.action === "link"}
                            onClick={() =>
                              updateItem(i, {
                                action: "link",
                                linkedProductId: suggested?.id ?? (products[0]?.id ?? null),
                              })
                            }
                            icon={<Link2 className="w-3 h-3" />}
                            label={t.invoiceActionLink}
                            disabled={products.length === 0}
                          />
                          <ActionBtn
                            active={state.action === "skip"}
                            onClick={() => updateItem(i, { action: "skip", linkedProductId: null })}
                            icon={<Minus className="w-3 h-3" />}
                            label={t.invoiceActionSkip}
                            variant="muted"
                          />
                        </div>

                        {/* Product selector for link */}
                        {state.action === "link" && (
                          <select
                            value={state.linkedProductId ?? ""}
                            onChange={(e) =>
                              updateItem(i, { linkedProductId: parseInt(e.target.value) || null })
                            }
                            className="w-full h-8 rounded-lg border border-input bg-background px-2 text-xs focus:outline-none focus:ring-2 focus:ring-ring"
                          >
                            <option value="">{t.invoiceSelectProduct}</option>
                            {products.map((p) => (
                              <option key={p.id} value={p.id}>
                                {p.name} — stock: {p.stockQuantity}
                              </option>
                            ))}
                          </select>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Selling price note */}
            <p className="text-xs text-muted-foreground bg-muted/40 rounded-lg px-3 py-2">
              {t.invoiceSellingPriceNote}
            </p>

            {/* Actions */}
            <div className="flex gap-2 pt-1">
              <Button variant="outline" onClick={() => setStep("upload")} className="gap-1">
                <ChevronLeft className="h-4 w-4" />
                {t.importBack}
              </Button>
              <Button
                onClick={runImport}
                disabled={activeItems.length === 0}
                className="flex-1 gap-2"
                data-testid="btn-invoice-import-confirm"
              >
                <Upload className="h-4 w-4" />
                {t.invoiceConfirmBtn} ({activeItems.length})
              </Button>
            </div>
          </div>
        )}

        {/* ── DONE ── */}
        {step === "done" && (
          <div className="space-y-5 text-center py-6">
            {doneStats === null ? (
              <>
                <Loader2 className="h-10 w-10 mx-auto animate-spin text-primary" />
                <p className="text-sm font-medium">{t.invoiceImportingLabel}</p>
              </>
            ) : (
              <>
                <div
                  className={`h-12 w-12 mx-auto rounded-full flex items-center justify-center ${
                    doneStats.errors === 0 ? "bg-income/10" : "bg-amber-50"
                  }`}
                >
                  {doneStats.errors === 0 ? (
                    <Check className="h-6 w-6 text-income" />
                  ) : (
                    <AlertCircle className="h-6 w-6 text-amber-500" />
                  )}
                </div>

                <div className="space-y-1">
                  <p className="text-base font-semibold">{t.invoiceDoneTitle}</p>
                  {doneStats.created > 0 && (
                    <p className="text-sm text-muted-foreground">
                      {doneStats.created} {t.invoiceDoneCreated}
                    </p>
                  )}
                  {doneStats.linked > 0 && (
                    <p className="text-sm text-muted-foreground">
                      {doneStats.linked} {t.invoiceDoneLinked}
                    </p>
                  )}
                  {doneStats.errors > 0 && (
                    <p className="text-sm text-amber-600">
                      {doneStats.errors} {t.invoiceDoneErrors}
                    </p>
                  )}
                  {doneStats.pdfPath && (
                    <p className="text-xs text-muted-foreground mt-2 flex items-center justify-center gap-1">
                      <FileText className="h-3 w-3" />
                      {t.invoicePdfSaved}
                    </p>
                  )}
                </div>

                <div className="flex gap-2 justify-center">
                  <Button variant="outline" onClick={reset} className="gap-1">
                    <FileText className="h-4 w-4" />
                    {t.invoiceImportAnother}
                  </Button>
                  <Button onClick={handleClose}>{t.importClose}</Button>
                </div>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

/* ── Action button sub-component ──────────────────────────── */

function ActionBtn({
  active,
  onClick,
  icon,
  label,
  variant = "primary",
  disabled = false,
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  variant?: "primary" | "muted";
  disabled?: boolean;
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
