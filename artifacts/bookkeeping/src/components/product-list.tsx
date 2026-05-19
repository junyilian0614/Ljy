import { useListProducts, useDeleteProduct, useListTransactions, getListProductsQueryKey } from "@workspace/api-client-react";
import type { Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, Edit, ShoppingCart, Trash2, TrendingUp } from "lucide-react";
import { useState, useMemo } from "react";
import { ProductForm } from "./product-form";
import { SaleForm } from "./sale-form";
import { PricingDialog } from "./pricing-dialog";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";
import { getSuggestion, getMedian, SUGGESTION_STYLES, type SuggestionKey } from "@/lib/suggestions";

// Safe number coercion — prevents toFixed crashes on undefined/null API values
function safe(v: number | undefined | null, fallback = 0): number {
  const n = Number(v);
  return isNaN(n) ? fallback : n;
}

function safeFixed(v: number | undefined | null, decimals = 2): string {
  return safe(v).toFixed(decimals);
}

// Recalculate totalLandedCost client-side for products that may be missing it
function getLandedCost(p: Product): number {
  if (p.totalLandedCost != null && !isNaN(Number(p.totalLandedCost))) {
    return safe(p.totalLandedCost);
  }
  const costNzd = safe(p.exchangeRate) > 0 ? safe(p.costRmb) / safe(p.exchangeRate) : 0;
  return costNzd + safe(p.chinaShipping) + safe(p.internationalFreight) + safe(p.packaging) + safe(p.platformFee);
}

function SuggestionChip({ suggKey }: { suggKey: SuggestionKey }) {
  const t = useT();
  if (!suggKey) return null;
  const style = SUGGESTION_STYLES[suggKey];
  const labels: Record<SuggestionKey, string> = {
    scale: t.suggScale,
    increase_price: t.suggIncreasePrice,
    improve_marketing: t.suggImproveMarketing,
    consider_removing: t.suggConsiderRemoving,
  };
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${style.bg} ${style.text} ${style.border}`}
    >
      {labels[suggKey]}
    </span>
  );
}

export function ProductList() {
  const { data: products, isLoading: loadingProducts } = useListProducts();
  const { data: transactions = [] } = useListTransactions();
  const deleteProduct = useDeleteProduct();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const t = useT();

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [sellingProduct, setSellingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [pricingProduct, setPricingProduct] = useState<Product | null>(null);

  const unitsSoldMap = useMemo(() => {
    const map: Record<number, number> = {};
    for (const tx of transactions) {
      if (tx.productId != null && tx.quantity != null && tx.type === "income") {
        map[tx.productId] = (map[tx.productId] ?? 0) + tx.quantity;
      }
    }
    return map;
  }, [transactions]);

  const medianSales = useMemo(() => {
    if (!products) return 0;
    return getMedian(products.map((p) => unitsSoldMap[p.id] ?? 0));
  }, [products, unitsSoldMap]);

  if (loadingProducts) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-full" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-20 w-full" />
      </div>
    );
  }

  if (!products || products.length === 0) {
    return (
      <div className="text-center py-12 bg-card rounded-lg border border-dashed">
        <p className="text-muted-foreground">{t.noProducts}</p>
      </div>
    );
  }

  const handleDelete = () => {
    if (!deletingProduct) return;
    deleteProduct.mutate(
      { id: deletingProduct.id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.productDeleted });
          setDeletingProduct(null);
        },
        onError: () => {
          toast({ title: t.failedDeleteProduct, variant: "destructive" });
        }
      }
    );
  };

  return (
    <>
      <div className="rounded-md border bg-card overflow-x-auto shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t.colName}</TableHead>
              <TableHead>{t.colSku}</TableHead>
              <TableHead className="text-right">{t.colCostRmb}</TableHead>
              <TableHead className="text-right">{t.colLandedCost}</TableHead>
              <TableHead className="text-right">{t.colPriceNzd}</TableHead>
              <TableHead className="text-right">{t.colStock}</TableHead>
              <TableHead className="text-right">{t.colProfitUnit}</TableHead>
              <TableHead className="text-right">{t.colMargin}</TableHead>
              <TableHead className="text-right w-[150px]">{t.colActions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product) => {
              const landedCost   = getLandedCost(product);
              const costNzd      = safe(product.costNzd);
              const sellingPrice = safe(product.sellingPrice);
              const profitPerUnit = sellingPrice - landedCost;
              const profitMargin  = sellingPrice > 0 ? (profitPerUnit / sellingPrice) * 100 : 0;
              const hasExtraFees  = landedCost > costNzd + 0.005;

              const isLowStock = product.stockQuantity <= 5;
              const marginClass =
                profitMargin < 0   ? "text-destructive font-medium" :
                profitMargin < 10  ? "text-amber-500 font-medium" :
                                     "text-income font-medium";
              const profitClass = profitPerUnit < 0 ? "text-destructive font-medium" : "text-income font-medium";

              const suggestion = getSuggestion(
                safe(product.profitMargin, profitMargin),
                unitsSoldMap[product.id] ?? 0,
                medianSales
              );

              return (
                <TableRow key={product.id} data-testid={`row-product-${product.id}`}>
                  <TableCell className="font-medium">
                    <div className="flex flex-col gap-1">
                      <span>{product.name}</span>
                      {suggestion && <SuggestionChip suggKey={suggestion} />}
                    </div>
                  </TableCell>
                  <TableCell className="text-muted-foreground text-xs">{product.sku}</TableCell>
                  <TableCell className="text-right tabular-nums">¥{safeFixed(product.costRmb)}</TableCell>
                  <TableCell className="text-right tabular-nums text-xs">
                    <div>NZ${landedCost.toFixed(2)}</div>
                    {hasExtraFees && (
                      <div className="text-muted-foreground">NZ${costNzd.toFixed(2)} + fees</div>
                    )}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">NZ${safeFixed(product.sellingPrice)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      {isLowStock && <AlertCircle className="w-4 h-4 text-destructive" />}
                      <span className={`tabular-nums ${isLowStock ? "text-destructive font-bold" : ""}`}>
                        {product.stockQuantity}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${profitClass}`}>
                    {profitPerUnit < 0 ? "-" : ""}NZ${Math.abs(profitPerUnit).toFixed(2)}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${marginClass}`}>
                    {profitMargin.toFixed(1)}%
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                        onClick={() => setPricingProduct(product)}
                        title={t.pricingTitle}
                        data-testid={`btn-pricing-${product.id}`}
                      >
                        <TrendingUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10"
                        onClick={() => setSellingProduct(product)}
                        title={t.recordSale}
                        data-testid={`btn-sell-${product.id}`}
                      >
                        <ShoppingCart className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditingProduct(product)}
                        title={t.editProduct}
                        data-testid={`btn-edit-${product.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setDeletingProduct(product)}
                        title={t.delete}
                        data-testid={`btn-delete-${product.id}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      <PricingDialog product={pricingProduct} onClose={() => setPricingProduct(null)} />

      <Dialog open={!!editingProduct} onOpenChange={(open) => !open && setEditingProduct(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>{t.editProduct}</DialogTitle>
          </DialogHeader>
          {editingProduct && (
            <ProductForm
              product={editingProduct}
              onSuccess={() => setEditingProduct(null)}
              onCancel={() => setEditingProduct(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!sellingProduct} onOpenChange={(open) => !open && setSellingProduct(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>{sellingProduct ? t.recordSaleTitle(sellingProduct.name) : ""}</DialogTitle>
          </DialogHeader>
          {sellingProduct && (
            <SaleForm
              product={sellingProduct}
              onSuccess={() => setSellingProduct(null)}
              onCancel={() => setSellingProduct(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deletingProduct} onOpenChange={(open) => !open && setDeletingProduct(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t.deleteProductTitle}</AlertDialogTitle>
            <AlertDialogDescription>
              {deletingProduct ? t.deleteProductDesc(deletingProduct.name) : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteProduct.isPending}
            >
              {deleteProduct.isPending ? t.deleting : t.delete}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
