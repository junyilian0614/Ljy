import { ProductList } from "@/components/product-list";
import { ProductForm } from "@/components/product-form";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Plus } from "lucide-react";
import { useState } from "react";
import { useT } from "@/lib/i18n";

export default function Inventory() {
  const [isAddOpen, setIsAddOpen] = useState(false);
  const t = useT();

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-serif font-medium tracking-tight">{t.inventoryTitle}</h2>
          <p className="text-sm text-muted-foreground mt-1">{t.inventorySubtitle}</p>
        </div>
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

      <ProductList />
    </div>
  );
}
