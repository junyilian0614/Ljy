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
} from "lucide-react";
import { useT } from "@/lib/i18n";

/* ── Types ────────────────────────────────────────────────── */

interface InvoiceItem {
  name: string;
  quantity: number;
  unitCost: number;
  subtotal?: number | null;
}

interface ParsedInvoice {
  supplierName?: string | null;
  orderDate?: string | null;
  currency?: string;
  totalPaid?: number | null;
  chinaShipping?: number | null;
  items: InvoiceItem[];
}

type ItemAction = "create" | "link" | "skip";

interface ItemState {
  action: ItemAction;
  linkedProductId: number | null;
  editedName: string;
  editedQty: number;
  editedUnitCost: number;
}

type Step = "upload" | "parsing" | "preview" | "done";

interface DoneStats {
  created: number;
  linked: number;
  errors: number;
}

/* ── Matching ─────────────────────────────────────────────── */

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
    const pWords = normalize(p.name)
      .split(/\s+/)
      .filter((w) => w.length > 1);
    const overlap = nWords.filter((w) =>
      pWords.some((pw) => pw.includes(w) || w.includes(pw))
    ).length;
    if (overlap > bestScore && overlap >= 2) {
      bestScore = overlap;
      best = p;
    }
  }
  return best;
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
  const [isDragging, setIsDragging] = useState(false);
  const [step, setStep] = useState<Step>("upload");
  const [invoice, setInvoice] = useState<ParsedInvoice | null>(null);
  const [itemStates, setItemStates] = useState<ItemState[]>([]);
  const [exchangeRate, setExchangeRate] = useState("4.85");
  const [batchMonth, setBatchMonth] = useState(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  });
  const [parseError, setParseError] = useState<string | null>(null);
  const [doneStats, setDoneStats] = useState<DoneStats | null>(null);

  /* ── Helpers ── */

  const reset = () => {
    setStep("upload");
    setInvoice(null);
    setItemStates([]);
    setParseError(null);
    setDoneStats(null);
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const buildItemStates = (items: InvoiceItem[]): ItemState[] =>
    items.map((item) => {
      const match = findBestMatch(item.name, products);
      return {
        action: match ? "link" : "create",
        linkedProductId: match?.id ?? null,
        editedName: item.name,
        editedQty: item.quantity,
        editedUnitCost: item.unitCost,
      };
    });

  const updateItem = (i: number, patch: Partial<ItemState>) =>
    setItemStates((prev) => prev.map((s, idx) => (idx === i ? { ...s, ...patch } : s)));

  /* ── PDF upload & parse ── */

  const processFile = useCallback(
    async (file: File) => {
      if (file.type !== "application/pdf") {
        setParseError(t.invoiceParseError);
        return;
      }
      setStep("parsing");
      setParseError(null);

      const form = new FormData();
      form.append("pdf", file);

      try {
        const resp = await fetch("/api/invoices/parse", { method: "POST", body: form });
        if (!resp.ok) {
          const body = await resp.json().catch(() => ({}));
          setParseError((body as { error?: string }).error ?? t.invoiceParseError);
          setStep("upload");
          return;
        }
        const data: ParsedInvoice = await resp.json();
        setInvoice(data);
        setItemStates(buildItemStates(data.items));
        setStep("preview");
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
    if (!invoice) return;
    setStep("done");
    let created = 0;
    let linked = 0;
    let errors = 0;
    const rate = parseFloat(exchangeRate) || 4.85;

    for (let i = 0; i < itemStates.length; i++) {
      const state = itemStates[i];
      const raw = invoice.items[i];
      if (!raw || state.action === "skip") continue;

      try {
        if (state.action === "create") {
          await new Promise<void>((resolve, reject) => {
            const sku = `IMP-${Date.now()}-${i}`;
            createProduct.mutate(
              {
                data: {
                  name: state.editedName || raw.name,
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
    setDoneStats({ created, linked, errors });
  };

  /* ── Render ── */

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="sm:max-w-[680px] max-h-[92vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-primary" />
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
                {parseError}
              </div>
            )}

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
          <div className="flex flex-col items-center gap-4 py-10">
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-sm font-medium">{t.invoiceParsing}</p>
          </div>
        )}

        {/* ── PREVIEW ── */}
        {step === "preview" && invoice && (
          <div className="space-y-5">
            {/* Invoice header */}
            <div className="rounded-xl border bg-muted/30 p-4 grid grid-cols-2 gap-x-6 gap-y-2 text-sm">
              {invoice.supplierName && (
                <div>
                  <span className="text-muted-foreground text-xs">{t.invoiceSupplier}</span>
                  <p className="font-medium truncate">{invoice.supplierName}</p>
                </div>
              )}
              {invoice.orderDate && (
                <div>
                  <span className="text-muted-foreground text-xs">{t.invoiceOrderDate}</span>
                  <p className="font-medium">{invoice.orderDate}</p>
                </div>
              )}
              {invoice.totalPaid != null && (
                <div>
                  <span className="text-muted-foreground text-xs">{t.invoiceTotalPaid}</span>
                  <p className="font-medium">¥{invoice.totalPaid.toFixed(2)}</p>
                </div>
              )}
              {invoice.chinaShipping != null && invoice.chinaShipping > 0 && (
                <div>
                  <span className="text-muted-foreground text-xs">{t.invoiceChinaShipping}</span>
                  <p className="font-medium">¥{invoice.chinaShipping.toFixed(2)}</p>
                </div>
              )}
            </div>

            {/* Settings row */}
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
              <p className="text-sm font-medium mb-2">{t.invoiceItemsHeading}</p>
              {invoice.items.length === 0 ? (
                <p className="text-sm text-muted-foreground py-4 text-center">{t.invoiceNoItems}</p>
              ) : (
                <div className="space-y-2">
                  {invoice.items.map((item, i) => {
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
                        {/* Product name + qty/cost */}
                        <div className="flex items-start gap-2">
                          <div className="flex-1 min-w-0">
                            <input
                              value={state.editedName}
                              onChange={(e) => updateItem(i, { editedName: e.target.value })}
                              className="w-full font-medium bg-transparent border-0 border-b border-border/40 focus:outline-none focus:border-primary text-sm pb-0.5 truncate"
                              disabled={state.action === "skip"}
                            />
                          </div>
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
                            <span className="text-muted-foreground ml-1">×</span>
                            <span className="text-muted-foreground text-xs">¥</span>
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

                        {/* Suggestion banner */}
                        {suggested && state.action !== "skip" && (
                          <p className="text-xs text-amber-700 bg-amber-50 rounded px-2 py-1">
                            {t.invoiceMatchSuggestion}{" "}
                            <span className="font-medium">{suggested.name}</span>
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
                          />
                          <ActionBtn
                            active={state.action === "skip"}
                            onClick={() => updateItem(i, { action: "skip", linkedProductId: null })}
                            icon={<Minus className="w-3 h-3" />}
                            label={t.invoiceActionSkip}
                            variant="muted"
                          />
                        </div>

                        {/* Product selector when linking */}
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
                                {p.name} (stock: {p.stockQuantity})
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

            {/* Note */}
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

/* ── Small sub-component ─────────────────────────────────── */

function ActionBtn({
  active,
  onClick,
  icon,
  label,
  variant = "primary",
}: {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  variant?: "primary" | "muted";
}) {
  const activeClass =
    variant === "muted"
      ? "bg-muted border-border text-foreground"
      : "bg-primary text-primary-foreground border-primary";
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1 px-2 py-1 rounded-md border text-xs font-medium transition-all ${
        active ? activeClass : "border-border text-muted-foreground hover:bg-muted"
      }`}
    >
      {icon}
      {label}
    </button>
  );
}
