import { useState, useMemo } from "react";
import { useListProducts, useListTransactions } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, CalendarDays } from "lucide-react";
import { exportToCSV, exportToExcel } from "@/lib/export-import";
import { useT } from "@/lib/i18n";

type Scope = "products" | "transactions" | "all";
type Format = "csv" | "excel";
type Preset = "month" | "lastMonth" | "year" | "all";

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
}

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

function getPresetRange(preset: Preset): { start: string; end: string } {
  const now = new Date();
  const y = now.getFullYear();
  const m = now.getMonth();

  if (preset === "month") {
    const start = new Date(y, m, 1).toISOString().split("T")[0];
    const end = new Date(y, m + 1, 0).toISOString().split("T")[0];
    return { start, end };
  }
  if (preset === "lastMonth") {
    const start = new Date(y, m - 1, 1).toISOString().split("T")[0];
    const end = new Date(y, m, 0).toISOString().split("T")[0];
    return { start, end };
  }
  if (preset === "year") {
    return { start: `${y}-01-01`, end: `${y}-12-31` };
  }
  return { start: "", end: "" };
}

export function ExportDialog({ open, onClose }: ExportDialogProps) {
  const t = useT();
  const [scope, setScope] = useState<Scope>("all");
  const [format, setFormat] = useState<Format>("excel");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [activePreset, setActivePreset] = useState<Preset>("all");

  const { data: products = [] } = useListProducts();
  const { data: transactions = [] } = useListTransactions();

  const applyPreset = (preset: Preset) => {
    setActivePreset(preset);
    const range = getPresetRange(preset);
    setStartDate(range.start);
    setEndDate(range.end);
  };

  const filteredTransactions = useMemo(() => {
    if (!startDate && !endDate) return transactions;
    return transactions.filter((tx) => {
      const d = tx.date;
      if (startDate && d < startDate) return false;
      if (endDate && d > endDate) return false;
      return true;
    });
  }, [transactions, startDate, endDate]);

  const showDateFilter = scope === "transactions" || scope === "all";

  const handleExport = () => {
    const txToExport = showDateFilter ? filteredTransactions : transactions;
    if (format === "csv") {
      exportToCSV(products, txToExport, scope);
    } else {
      exportToExcel(products, txToExport, scope);
    }
    onClose();
  };

  const scopeOptions: { value: Scope; label: string }[] = [
    { value: "all", label: t.exportScopeAll },
    { value: "products", label: t.exportScopeProducts },
    { value: "transactions", label: t.exportScopeTransactions },
  ];

  const formatOptions: { value: Format; label: string; ext: string }[] = [
    { value: "excel", label: t.exportFormatExcel, ext: ".xlsx" },
    { value: "csv", label: t.exportFormatCsv, ext: ".csv" },
  ];

  const presets: { value: Preset; label: string }[] = [
    { value: "month", label: t.exportPresetMonth },
    { value: "lastMonth", label: t.exportPresetLastMonth },
    { value: "year", label: t.exportPresetYear },
    { value: "all", label: t.exportPresetAll },
  ];

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{t.exportTitle}</DialogTitle>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          {/* Scope */}
          <div>
            <p className="text-sm font-medium mb-2">{t.exportWhatLabel}</p>
            <div className="grid grid-cols-3 gap-2">
              {scopeOptions.map((o) => (
                <button
                  key={o.value}
                  onClick={() => setScope(o.value)}
                  className={`py-2.5 px-2 rounded-lg text-sm font-medium border transition-all ${
                    scope === o.value
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-card border-border text-muted-foreground hover:bg-muted"
                  }`}
                  data-testid={`btn-scope-${o.value}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>

          {/* Date range filter — only when transactions are included */}
          {showDateFilter && (
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <CalendarDays className="h-4 w-4 text-muted-foreground" />
                <p className="text-sm font-medium">{t.exportDateRange}</p>
              </div>

              {/* Quick presets */}
              <div className="grid grid-cols-4 gap-1.5">
                {presets.map((p) => (
                  <button
                    key={p.value}
                    onClick={() => applyPreset(p.value)}
                    className={`py-1.5 rounded-lg text-xs font-medium border transition-all ${
                      activePreset === p.value
                        ? "bg-accent text-accent-foreground border-accent shadow-sm"
                        : "bg-card border-border text-muted-foreground hover:bg-muted"
                    }`}
                    data-testid={`btn-preset-${p.value}`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              {/* Custom date inputs */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">{t.exportDateFrom}</label>
                  <input
                    type="date"
                    value={startDate}
                    max={endDate || todayStr()}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      setActivePreset("all");
                    }}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    data-testid="input-date-start"
                  />
                </div>
                <div>
                  <label className="text-xs text-muted-foreground mb-1 block">{t.exportDateTo}</label>
                  <input
                    type="date"
                    value={endDate}
                    min={startDate}
                    max={todayStr()}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setActivePreset("all");
                    }}
                    className="w-full h-9 rounded-lg border border-input bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    data-testid="input-date-end"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Format */}
          <div>
            <p className="text-sm font-medium mb-2">{t.exportFormatLabel}</p>
            <div className="grid grid-cols-2 gap-2">
              {formatOptions.map((o) => (
                <button
                  key={o.value}
                  onClick={() => setFormat(o.value)}
                  className={`py-2.5 rounded-lg text-sm font-medium border transition-all ${
                    format === o.value
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-card border-border text-muted-foreground hover:bg-muted"
                  }`}
                  data-testid={`btn-format-${o.value}`}
                >
                  {o.label}
                  <span className="ml-1 opacity-60 text-xs">{o.ext}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Summary */}
          <div className="bg-muted/50 rounded-lg p-3 border text-sm space-y-1">
            {(scope === "products" || scope === "all") && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t.exportScopeProducts}</span>
                <span className="font-medium text-foreground">{products.length} {t.exportRows}</span>
              </div>
            )}
            {showDateFilter && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t.exportScopeTransactions}</span>
                <span className="font-medium text-foreground">
                  {filteredTransactions.length}
                  {filteredTransactions.length !== transactions.length && (
                    <span className="text-muted-foreground font-normal"> / {transactions.length}</span>
                  )}{" "}
                  {t.exportRows}
                </span>
              </div>
            )}
          </div>

          <Button onClick={handleExport} className="w-full gap-2">
            <Download className="h-4 w-4" />
            {t.exportDownload}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
