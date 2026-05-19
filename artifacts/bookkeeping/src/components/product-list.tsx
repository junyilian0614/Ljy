import { useListProducts, useDeleteProduct, useListTransactions, useListShippingBatches, getListProductsQueryKey } from "@workspace/api-client-react";
import type { Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { AlertCircle, AlertTriangle, Edit, ShoppingCart, Trash2, TrendingUp } from "lucide-react";
import { useState, useMemo } from "react";
import { ProductForm } from "./product-form";
import { SaleForm } from "./sale-form";
import { PricingDialog } from "./pricing-dialog";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";
import {
  getSuggestion, getMedian,
  SUGGESTION_PRIORITY, PRIORITY_ORDER, PRIORITY_STYLES,
  type SuggestionKey,
} from "@/lib/suggestions";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function safe(v: number | undefined | null, fallback = 0): number {
  const n = Number(v);
  return isNaN(n) ? fallback : n;
}
function safeFixed(v: number | undefined | null, decimals = 2): string {
  return safe(v).toFixed(decimals);
}

function formatMonth(m: string): string {
  if (!m || m.length < 7) return m;
  const [y, mo] = m.split("-");
  const date = new Date(parseInt(y), parseInt(mo) - 1);
  return date.toLocaleString("default", { month: "short", year: "numeric" });
}

// ─── Suggestion badge ─────────────────────────────────────────────────────────

function SuggestionBadge({ suggKey, fullWidth }: { suggKey: SuggestionKey; fullWidth?: boolean }) {
  const t        = useT();
  const priority = SUGGESTION_PRIORITY[suggKey];
  const style    = PRIORITY_STYLES[priority];

  const suggLabel:  Record<SuggestionKey, string> = {
    scale:             t.suggScale,
    increase_price:    t.suggIncreasePrice,
    improve_marketing: t.suggImproveMarketing,
    consider_removing: t.suggConsiderRemoving,
  };
  const actionHint: Record<SuggestionKey, string> = {
    scale:             t.suggScaleAction,
    increase_price:    t.suggIncreasePriceAction,
    improve_marketing: t.suggImproveMarketingAction,
    consider_removing: t.suggConsiderRemovingAction,
  };
  const tipLabel: Record<SuggestionKey, string> = {
    scale:             t.suggScaleDesc,
    increase_price:    t.suggIncreasePriceDesc,
    improve_marketing: t.suggImproveMarketingDesc,
    consider_removing: t.suggConsiderRemovingDesc,
  };
  const priorityLabel: Record<string, string> = {
    high:   t.priorityHigh,
    medium: t.priorityMedium,
    low:    t.priorityLow,
  };

  return (
    <div className={`relative group ${fullWidth ? "flex" : "inline-flex"}`}>
      <div className={`
        inline-flex flex-col gap-0.5
        px-2.5 py-1.5 rounded-xl border
        cursor-default select-none
        ${fullWidth ? "w-full" : "min-w-[160px]"}
        ${style.badge}
      `}>
        <div className="flex items-center gap-1.5 text-xs font-semibold">
          <span className="leading-none">{style.icon}</span>
          <span className="opacity-75">{priorityLabel[priority]}</span>
          <span className="opacity-30">·</span>
          <span>{suggLabel[suggKey]}</span>
        </div>
        <div className="text-[11px] font-medium opacity-60 leading-tight pl-0.5">
          → {actionHint[suggKey]}
        </div>
      </div>
      <div className="
        absolute bottom-full left-1/2 -translate-x-1/2 mb-2
        hidden group-hover:block z-50 pointer-events-none
      ">
        <div className="bg-gray-900 text-white text-xs rounded-lg px-3 py-2 shadow-xl text-center max-w-[210px] leading-snug">
          {tipLabel[suggKey]}
        </div>
        <div className="w-2.5 h-2.5 bg-gray-900 rotate-45 mx-auto -mt-[5px]" />
      </div>
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ProductList() {
  const { data: products, isLoading: loadingProducts } = useListProducts();
  const { data: transactions = [] }                    = useListTransactions();
  const { data: batches = [] }                         = useListShippingBatches();
  const deleteProduct = useDeleteProduct();
  const queryClient   = useQueryClient();
  const { toast }     = useToast();
  const t             = useT();

  const [editingProduct,  setEditingProduct]  = useState<Product | null>(null);
  const [sellingProduct,  setSellingProduct]  = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);
  const [pricingProduct,  setPricingProduct]  = useState<Product | null>(null);

  // Build set of months that have a batch
  const batchMonths = useMemo(() => new Set(batches.map((b) => b.month)), [batches]);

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

  const sortedProducts = useMemo(() => {
    if (!products) return [];
    return products
      .map((p) => {
        const landedCost    = safe(p.totalLandedCost);
        const profitPerUnit = safe(p.profitPerUnit);
        const profitMargin  = safe(p.profitMargin);
        const suggestion    = getSuggestion(profitMargin, unitsSoldMap[p.id] ?? 0, medianSales);
        const priorityWeight = suggestion ? PRIORITY_ORDER[SUGGESTION_PRIORITY[suggestion]] : 0;
        return { p, landedCost, profitPerUnit, profitMargin, suggestion, priorityWeight };
      })
      .sort((a, b) => b.priorityWeight - a.priorityWeight);
  }, [products, unitsSoldMap, medianSales]);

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
        onError: () => toast({ title: t.failedDeleteProduct, variant: "destructive" }),
      }
    );
  };

  return (
    <>
      {/* ── Mobile card view (< md) ───────────────────────────────────────────── */}
      <div className="md:hidden space-y-3">
        {sortedProducts.map(({ p: product, profitPerUnit, profitMargin, suggestion }) => {
          const isLowStock       = product.stockQuantity <= 5;
          const hasBatchMonth    = !!product.batchMonth;
          const batchMissing     = hasBatchMonth && !batchMonths.has(product.batchMonth!);
          const shippingPerUnit  = safe(product.shippingPerUnit);
          const profitClass      = profitPerUnit < 0 ? "text-destructive" : "text-income";
          const marginClass      = profitMargin < 0 ? "text-destructive" : profitMargin < 10 ? "text-amber-500" : "text-income";

          return (
            <div
              key={product.id}
              data-testid={`card-product-${product.id}`}
              className="bg-card border rounded-2xl p-4 shadow-sm space-y-3"
            >
              {/* Name + stock */}
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-bold text-base leading-tight">{product.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5">{product.sku}</p>
                  {/* Purchase month tag */}
                  {product.batchMonth && (
                    <div className="flex items-center gap-1 mt-1">
                      <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${
                        batchMissing
                          ? "bg-amber-50 border-amber-200 text-amber-700"
                          : "bg-primary/5 border-primary/20 text-primary"
                      }`}>
                        {batchMissing && <AlertTriangle className="h-2.5 w-2.5" />}
                        {formatMonth(product.batchMonth)}
                        {!batchMissing && (
                          <span className="text-muted-foreground ml-0.5 tabular-nums">
                            · NZ${shippingPerUnit.toFixed(2)}/unit
                          </span>
                        )}
                      </span>
                    </div>
                  )}
                </div>
                <div className={`flex items-center gap-1 shrink-0 px-2.5 py-1 rounded-full text-sm font-semibold border ${
                  isLowStock
                    ? "bg-red-50 border-red-200 text-destructive"
                    : "bg-muted border-border text-foreground"
                }`}>
                  {isLowStock && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
                  <span className="tabular-nums">{product.stockQuantity}</span>
                  <span className="text-xs font-normal opacity-60">{t.colStock.toLowerCase()}</span>
                </div>
              </div>

              {/* Key metrics row */}
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="bg-muted/50 rounded-xl py-2.5 px-1">
                  <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-0.5">{t.colPriceNzd}</p>
                  <p className="font-bold text-sm tabular-nums">NZ${safeFixed(product.sellingPrice)}</p>
                </div>
                <div className="bg-muted/50 rounded-xl py-2.5 px-1">
                  <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-0.5">{t.colProfitUnit}</p>
                  <p className={`font-bold text-sm tabular-nums ${profitClass}`}>
                    {profitPerUnit < 0 ? "-" : ""}NZ${Math.abs(profitPerUnit).toFixed(2)}
                  </p>
                </div>
                <div className="bg-muted/50 rounded-xl py-2.5 px-1">
                  <p className="text-[10px] text-muted-foreground font-medium uppercase tracking-wide mb-0.5">{t.colMargin}</p>
                  <p className={`font-bold text-sm tabular-nums ${marginClass}`}>{profitMargin.toFixed(1)}%</p>
                </div>
              </div>

              {/* Suggestion */}
              <div>
                {suggestion
                  ? <div className="w-full"><SuggestionBadge suggKey={suggestion} fullWidth /></div>
                  : <p className="text-muted-foreground text-xs text-center py-1">—</p>
                }
              </div>

              {/* Action buttons */}
              <div className="grid grid-cols-4 gap-2 pt-1">
                <Button
                  variant="outline" size="sm"
                  className="h-11 flex-col gap-0.5 text-amber-600 border-amber-200 hover:bg-amber-50"
                  onClick={() => setPricingProduct(product)}
                  data-testid={`btn-pricing-${product.id}`}
                >
                  <TrendingUp className="h-4 w-4" />
                  <span className="text-[10px]">{t.pricingTitle}</span>
                </Button>
                <Button
                  variant="outline" size="sm"
                  className="h-11 flex-col gap-0.5 text-primary border-primary/30 hover:bg-primary/5"
                  onClick={() => setSellingProduct(product)}
                  data-testid={`btn-sell-${product.id}`}
                >
                  <ShoppingCart className="h-4 w-4" />
                  <span className="text-[10px]">{t.recordSale}</span>
                </Button>
                <Button
                  variant="outline" size="sm"
                  className="h-11 flex-col gap-0.5"
                  onClick={() => setEditingProduct(product)}
                  data-testid={`btn-edit-${product.id}`}
                >
                  <Edit className="h-4 w-4" />
                  <span className="text-[10px]">{t.editProduct}</span>
                </Button>
                <Button
                  variant="outline" size="sm"
                  className="h-11 flex-col gap-0.5 text-destructive border-destructive/30 hover:bg-destructive/5"
                  onClick={() => setDeletingProduct(product)}
                  data-testid={`btn-delete-${product.id}`}
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="text-[10px]">{t.delete}</span>
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {/* ── Desktop table view (≥ md) ─────────────────────────────────────────── */}
      <div className="hidden md:block rounded-md border bg-card overflow-x-auto shadow-sm">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[180px]">{t.colName}</TableHead>
              <TableHead className="text-right w-20">{t.colStock}</TableHead>
              <TableHead className="text-right w-28">{t.colPriceNzd}</TableHead>
              <TableHead className="text-right w-36">{t.colLandedCost}</TableHead>
              <TableHead className="text-right w-28">{t.colProfitUnit}</TableHead>
              <TableHead className="text-right w-20">{t.colMargin}</TableHead>
              <TableHead className="min-w-[200px]">{t.colSuggestion}</TableHead>
              <TableHead className="text-right w-[120px]">{t.colActions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sortedProducts.map(({ p: product, landedCost, profitPerUnit, profitMargin, suggestion }) => {
              const shippingPerUnit = safe(product.shippingPerUnit);
              const hasShipping     = shippingPerUnit > 0.005;
              const hasBatchMonth   = !!product.batchMonth;
              const batchMissing    = hasBatchMonth && !batchMonths.has(product.batchMonth!);
              const isLowStock      = product.stockQuantity <= 5;

              const marginClass =
                profitMargin < 0  ? "text-destructive font-bold tabular-nums" :
                profitMargin < 10 ? "text-amber-500 font-bold tabular-nums"   :
                                    "text-income font-bold tabular-nums";
              const profitClass = profitPerUnit < 0
                ? "text-destructive font-bold tabular-nums"
                : "text-income font-bold tabular-nums";

              return (
                <TableRow key={product.id} data-testid={`row-product-${product.id}`} className="align-middle">

                  {/* Name — SKU + purchase month tucked underneath */}
                  <TableCell className="py-3">
                    <p className="font-semibold text-sm leading-tight">{product.name}</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5 tabular-nums">
                      {product.sku}&ensp;·&ensp;¥{safeFixed(product.costRmb)} RMB
                    </p>
                    {/* Purchase month pill */}
                    {product.batchMonth && (
                      <span className={`inline-flex items-center gap-1 mt-1 text-[10px] px-1.5 py-0.5 rounded-full border font-medium ${
                        batchMissing
                          ? "bg-amber-50 border-amber-200 text-amber-700"
                          : "bg-primary/5 border-primary/20 text-primary/80"
                      }`}>
                        {batchMissing && <AlertTriangle className="h-2.5 w-2.5 shrink-0" />}
                        {formatMonth(product.batchMonth)}
                      </span>
                    )}
                  </TableCell>

                  {/* Stock */}
                  <TableCell className="text-right py-3">
                    <div className="flex items-center justify-end gap-1.5">
                      {isLowStock && <AlertCircle className="w-3.5 h-3.5 text-destructive shrink-0" />}
                      <span className={`tabular-nums font-semibold ${isLowStock ? "text-destructive" : ""}`}>
                        {product.stockQuantity}
                      </span>
                    </div>
                  </TableCell>

                  {/* Price */}
                  <TableCell className="text-right tabular-nums font-medium py-3">
                    NZ${safeFixed(product.sellingPrice)}
                  </TableCell>

                  {/* Landed Cost — with shipping breakdown */}
                  <TableCell className="text-right py-3">
                    <p className="tabular-nums font-medium text-sm">NZ${landedCost.toFixed(2)}</p>
                    {hasShipping && (
                      <p className="text-[11px] text-muted-foreground tabular-nums">
                        incl. NZ${shippingPerUnit.toFixed(2)} shipping
                      </p>
                    )}
                    {batchMissing && (
                      <p className="text-[10px] text-amber-600 flex items-center gap-0.5 justify-end mt-0.5">
                        <AlertTriangle className="h-2.5 w-2.5" />
                        no batch
                      </p>
                    )}
                  </TableCell>

                  {/* Profit/Unit */}
                  <TableCell className={`text-right py-3 ${profitClass}`}>
                    {profitPerUnit < 0 ? "-" : ""}NZ${Math.abs(profitPerUnit).toFixed(2)}
                  </TableCell>

                  {/* Margin */}
                  <TableCell className={`text-right py-3 ${marginClass}`}>
                    {profitMargin.toFixed(1)}%
                  </TableCell>

                  {/* Suggestion */}
                  <TableCell className="py-3">
                    {suggestion
                      ? <SuggestionBadge suggKey={suggestion} />
                      : <span className="text-muted-foreground text-xs">—</span>
                    }
                  </TableCell>

                  {/* Actions */}
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button
                        variant="ghost" size="icon"
                        className="h-8 w-8 text-amber-600 hover:text-amber-700 hover:bg-amber-50"
                        onClick={() => setPricingProduct(product)}
                        title={t.pricingTitle}
                        data-testid={`btn-pricing-${product.id}`}
                      >
                        <TrendingUp className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost" size="icon"
                        className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10"
                        onClick={() => setSellingProduct(product)}
                        title={t.recordSale}
                        data-testid={`btn-sell-${product.id}`}
                      >
                        <ShoppingCart className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost" size="icon"
                        className="h-8 w-8"
                        onClick={() => setEditingProduct(product)}
                        title={t.editProduct}
                        data-testid={`btn-edit-${product.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button
                        variant="ghost" size="icon"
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
          <DialogHeader><DialogTitle>{t.editProduct}</DialogTitle></DialogHeader>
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
