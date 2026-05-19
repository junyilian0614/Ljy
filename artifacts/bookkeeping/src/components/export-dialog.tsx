import { useState } from "react";
import { useListProducts, useListTransactions } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Download, Loader2 } from "lucide-react";
import { exportToCSV, exportToExcel } from "@/lib/export-import";
import { useT } from "@/lib/i18n";

type Scope = "products" | "transactions" | "all";
type Format = "csv" | "excel";

interface ExportDialogProps {
  open: boolean;
  onClose: () => void;
}

export function ExportDialog({ open, onClose }: ExportDialogProps) {
  const t = useT();
  const [scope, setScope] = useState<Scope>("all");
  const [format, setFormat] = useState<Format>("excel");

  const { data: products = [] } = useListProducts();
  const { data: transactions = [] } = useListTransactions();

  const handleExport = () => {
    if (format === "csv") {
      exportToCSV(products, transactions, scope);
    } else {
      exportToExcel(products, transactions, scope);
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

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[400px]">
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
            {(scope === "transactions" || scope === "all") && (
              <div className="flex justify-between text-muted-foreground">
                <span>{t.exportScopeTransactions}</span>
                <span className="font-medium text-foreground">{transactions.length} {t.exportRows}</span>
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
