import { useState, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useCreateProduct,
  useCreateTransaction,
  getListProductsQueryKey,
  getListTransactionsQueryKey,
  getGetSummaryQueryKey,
  TransactionInputType,
} from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Upload, ChevronRight, ChevronLeft, Check, X, AlertCircle, Loader2 } from "lucide-react";
import {
  parseFile,
  autoDetectProductMapping,
  autoDetectTransactionMapping,
  mapRowToProduct,
  mapRowToTransaction,
  type ParsedFile,
} from "@/lib/export-import";
import { useT } from "@/lib/i18n";

type ImportType = "products" | "transactions";
type Step = "upload" | "map" | "preview" | "done";

interface ImportDialogProps {
  open: boolean;
  onClose: () => void;
}

const PRODUCT_FIELDS = ["name", "sku", "costRmb", "exchangeRate", "sellingPrice", "stockQuantity"] as const;
const TRANSACTION_FIELDS = ["type", "amount", "description", "category", "date"] as const;

export function ImportDialog({ open, onClose }: ImportDialogProps) {
  const t = useT();
  const queryClient = useQueryClient();
  const createProduct = useCreateProduct();
  const createTransaction = useCreateTransaction();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [step, setStep] = useState<Step>("upload");
  const [importType, setImportType] = useState<ImportType>("products");
  const [parsed, setParsed] = useState<ParsedFile | null>(null);
  const [fileName, setFileName] = useState("");
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [progress, setProgress] = useState({ done: 0, total: 0, errors: 0 });
  const [isDragging, setIsDragging] = useState(false);

  const reset = () => {
    setStep("upload");
    setParsed(null);
    setFileName("");
    setMapping({});
    setProgress({ done: 0, total: 0, errors: 0 });
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const processFile = async (file: File) => {
    try {
      const result = await parseFile(file);
      setParsed(result);
      setFileName(file.name);
      const autoMap =
        importType === "products"
          ? autoDetectProductMapping(result.headers)
          : autoDetectTransactionMapping(result.headers);
      setMapping(autoMap);
      setStep("map");
    } catch {
      alert(t.importParseError);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) processFile(file);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) processFile(file);
  };

  const previewRows = parsed ? parsed.rows.slice(0, 5) : [];
  const allMapped =
    importType === "products"
      ? PRODUCT_FIELDS.every((f) => mapping[f])
      : TRANSACTION_FIELDS.every((f) => f === "category" || mapping[f]);

  const fields =
    importType === "products"
      ? PRODUCT_FIELDS.map((f) => ({ key: f, label: t[`importField_${f}` as keyof typeof t] as string }))
      : TRANSACTION_FIELDS.map((f) => ({ key: f, label: t[`importField_${f}` as keyof typeof t] as string }));

  const runImport = async () => {
    if (!parsed) return;
    const rows = parsed.rows;
    setProgress({ done: 0, total: rows.length, errors: 0 });
    setStep("done");
    let errors = 0;

    for (let i = 0; i < rows.length; i++) {
      try {
        if (importType === "products") {
          const product = mapRowToProduct(rows[i], mapping);
          await new Promise<void>((resolve, reject) => {
            createProduct.mutate(
              { data: product },
              { onSuccess: () => resolve(), onError: () => reject() }
            );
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

  return (
    <Dialog open={open} onOpenChange={(o) => !o && handleClose()}>
      <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t.importTitle}</DialogTitle>
        </DialogHeader>

        {/* Step indicators */}
        <div className="flex items-center gap-1 text-xs text-muted-foreground mb-2">
          {(["upload", "map", "preview", "done"] as Step[]).map((s, i) => (
            <span key={s} className="flex items-center gap-1">
              <span className={`w-5 h-5 rounded-full flex items-center justify-center font-medium text-[11px] ${
                step === s ? "bg-primary text-primary-foreground" :
                (["upload", "map", "preview", "done"].indexOf(step) > i)
                  ? "bg-income/20 text-income" : "bg-muted text-muted-foreground"
              }`}>
                {["upload", "map", "preview", "done"].indexOf(step) > i ? <Check className="w-3 h-3" /> : i + 1}
              </span>
              <span className={step === s ? "text-foreground font-medium" : ""}>
                {[t.importStep1, t.importStep2, t.importStep3, t.importStep4][i]}
              </span>
              {i < 3 && <ChevronRight className="w-3 h-3 opacity-40" />}
            </span>
          ))}
        </div>

        {/* ── STEP 1: Upload ── */}
        {step === "upload" && (
          <div className="space-y-4">
            {/* Import type */}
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

            {/* Drop zone */}
            <div
              onDragOver={(e) => { e.preventDefault(); setIsDragging(true); }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
                isDragging ? "border-primary bg-primary/5" : "border-border hover:border-primary/40 hover:bg-muted/30"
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
                onChange={handleFileChange}
                className="hidden"
                data-testid="input-import-file"
              />
            </div>

            {/* Template hint */}
            <p className="text-xs text-muted-foreground text-center">{t.importTemplateHint}</p>
          </div>
        )}

        {/* ── STEP 2: Column mapping ── */}
        {step === "map" && parsed && (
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
                    {parsed.headers.map((h) => (
                      <option key={h} value={h}>{h}</option>
                    ))}
                  </select>
                  {mapping[key] ? (
                    <Check className="h-4 w-4 text-income shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-muted-foreground shrink-0" />
                  )}
                </div>
              ))}
            </div>

            <div className="flex gap-2 pt-2">
              <Button variant="outline" onClick={() => setStep("upload")} className="gap-1">
                <ChevronLeft className="h-4 w-4" />
                {t.importBack}
              </Button>
              <Button
                onClick={() => setStep("preview")}
                disabled={!allMapped}
                className="flex-1"
                data-testid="btn-import-next"
              >
                {t.importPreview}
                <ChevronRight className="h-4 w-4 ml-1" />
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 3: Preview ── */}
        {step === "preview" && parsed && (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              {t.importPreviewLabel} ({Math.min(5, previewRows.length)} {t.importPreviewOf} {parsed.rows.length})
            </p>

            <div className="overflow-x-auto rounded-lg border">
              <table className="text-xs w-full">
                <thead className="bg-muted/50">
                  <tr>
                    {fields.map(({ label }) => (
                      <th key={label} className="px-3 py-2 text-left font-medium text-muted-foreground whitespace-nowrap">
                        {label}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, i) => {
                    const mapped =
                      importType === "products"
                        ? mapRowToProduct(row, mapping)
                        : mapRowToTransaction(row, mapping);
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
              <p className="text-xs text-muted-foreground text-center">
                +{parsed.rows.length - 5} {t.importMoreRows}
              </p>
            )}

            <div className="flex gap-2">
              <Button variant="outline" onClick={() => setStep("map")} className="gap-1">
                <ChevronLeft className="h-4 w-4" />
                {t.importBack}
              </Button>
              <Button onClick={runImport} className="flex-1 gap-2" data-testid="btn-import-confirm">
                <Upload className="h-4 w-4" />
                {t.importConfirm} {parsed.rows.length} {t.importRows}
              </Button>
            </div>
          </div>
        )}

        {/* ── STEP 4: Done / Progress ── */}
        {step === "done" && (
          <div className="space-y-5 text-center py-4">
            {progress.done < progress.total ? (
              <>
                <Loader2 className="h-10 w-10 mx-auto animate-spin text-primary" />
                <div>
                  <p className="text-sm font-medium">{t.importingLabel}</p>
                  <p className="text-xs text-muted-foreground mt-1">
                    {progress.done} / {progress.total}
                  </p>
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div
                    className="bg-primary h-2 rounded-full transition-all duration-200"
                    style={{ width: `${(progress.done / progress.total) * 100}%` }}
                  />
                </div>
              </>
            ) : (
              <>
                <div className={`h-12 w-12 mx-auto rounded-full flex items-center justify-center ${
                  progress.errors === 0 ? "bg-income/10" : "bg-amber-50"
                }`}>
                  {progress.errors === 0 ? (
                    <Check className="h-6 w-6 text-income" />
                  ) : (
                    <AlertCircle className="h-6 w-6 text-amber-500" />
                  )}
                </div>
                <div>
                  <p className="text-sm font-medium">
                    {progress.done - progress.errors} / {progress.total} {t.importDoneLabel}
                  </p>
                  {progress.errors > 0 && (
                    <p className="text-xs text-amber-600 mt-1">
                      {progress.errors} {t.importDoneErrors}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 justify-center">
                  <Button variant="outline" onClick={() => { reset(); }} className="gap-1">
                    <Upload className="h-4 w-4" />
                    {t.importAgain}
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
