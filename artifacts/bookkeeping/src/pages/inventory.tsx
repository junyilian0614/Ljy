import { ProductList } from "@/components/product-list";
import { ProductForm } from "@/components/product-form";
import { ShippingBatchPanel } from "@/components/shipping-batch-panel";
import { ExportDialog } from "@/components/export-dialog";
import { ImportDialog } from "@/components/import-dialog";
import { InvoiceImportDialog } from "@/components/invoice-import-dialog";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plus, Upload, Download, FileText } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";

export default function Inventory() {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isInvoiceImportOpen, setIsInvoiceImportOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const t = useT();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-2xl font-serif font-medium tracking-tight">{t.inventoryTitle}</h2>
          <p className="text-sm text-muted-foreground mt-1">{t.inventorySubtitle}</p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setIsInvoiceImportOpen(true)}
            data-testid="button-import-invoice"
          >
            <FileText className="w-4 h-4" />
            {t.invoiceImportBtn}
          </Button>

          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setIsImportOpen(true)}
            data-testid="button-import"
          >
            <Upload className="w-4 h-4" />
            {t.btnImport}
          </Button>

          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setIsExportOpen(true)}
            data-testid="button-export"
          >
            <Download className="w-4 h-4" />
            {t.btnExport}
          </Button>

          <Dialog open={isAddOpen} onOpenChange={setIsAddOpen}>
            <DialogTrigger asChild>
              <Button data-testid="button-add-product" className="gap-2">
                <Plus className="w-4 h-4" />
                {t.addProduct}
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-[500px]">
              <DialogHeader>
                <DialogTitle>{t.addProduct}</DialogTitle>
              </DialogHeader>
              <ProductForm onSuccess={() => setIsAddOpen(false)} onCancel={() => setIsAddOpen(false)} />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      <ShippingBatchPanel />

      <ProductList />

      <ImportDialog open={isImportOpen} onClose={() => setIsImportOpen(false)} />
      <InvoiceImportDialog open={isInvoiceImportOpen} onClose={() => setIsInvoiceImportOpen(false)} />
      <ExportDialog open={isExportOpen} onClose={() => setIsExportOpen(false)} />
    </div>
  );
}
