import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCreateProduct, useUpdateProduct, useListShippingBatches, getListProductsQueryKey } from "@workspace/api-client-react";
import type { Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

const productSchema = z.object({
  name:          z.string().min(1),
  sku:           z.string().min(1),
  costRmb:       z.coerce.number().min(0),
  exchangeRate:  z.coerce.number().min(0.0001),
  sellingPrice:  z.coerce.number().min(0),
  stockQuantity: z.coerce.number().int().min(0),
});

type ProductFormValues = z.infer<typeof productSchema>;

interface ProductFormProps {
  product?: Product;
  onSuccess: () => void;
  onCancel: () => void;
}

function NzdInput({ field, testId }: { field: object; testId?: string }) {
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none">$</span>
      <Input type="number" step="0.01" min="0" className="pl-7" {...field} data-testid={testId} />
    </div>
  );
}

export function ProductForm({ product, onSuccess, onCancel }: ProductFormProps) {
  const { toast }    = useToast();
  const queryClient  = useQueryClient();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const t            = useT();

  const { data: batches = [] } = useListShippingBatches();
  const latestBatch  = batches[0] ?? null;
  const shippingPerUnit = latestBatch?.shippingPerUnit ?? 0;

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product ? {
      name:          product.name,
      sku:           product.sku,
      costRmb:       product.costRmb,
      exchangeRate:  product.exchangeRate,
      sellingPrice:  product.sellingPrice,
      stockQuantity: product.stockQuantity,
    } : {
      name: "", sku: "",
      costRmb: 0, exchangeRate: 4.85,
      sellingPrice: 0, stockQuantity: 0,
    },
  });

  const costRmb     = form.watch("costRmb") || 0;
  const exchangeRate = form.watch("exchangeRate") || 1;
  const sellingPrice = form.watch("sellingPrice") || 0;

  const costNzd         = exchangeRate > 0 ? costRmb / exchangeRate : 0;
  const totalLandedCost = costNzd + shippingPerUnit;
  const profitUnit      = sellingPrice - totalLandedCost;
  const margin          = sellingPrice > 0 ? (profitUnit / sellingPrice) * 100 : 0;

  const onSubmit = (data: ProductFormValues) => {
    const payload = {
      name:          data.name,
      sku:           data.sku,
      costRmb:       data.costRmb,
      exchangeRate:  data.exchangeRate,
      sellingPrice:  data.sellingPrice,
      stockQuantity: data.stockQuantity,
    };

    if (product) {
      updateProduct.mutate({ id: product.id, data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.productUpdated });
          onSuccess();
        },
        onError: () => toast({ title: t.failedUpdateProduct, variant: "destructive" }),
      });
    } else {
      createProduct.mutate({ data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.productCreated });
          onSuccess();
        },
        onError: () => toast({ title: t.failedCreateProduct, variant: "destructive" }),
      });
    }
  };

  const isPending = createProduct.isPending || updateProduct.isPending;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

        {/* Name + SKU */}
        <div className="grid grid-cols-2 gap-4">
          <FormField control={form.control} name="name" render={({ field }) => (
            <FormItem>
              <FormLabel>{t.nameLabel}</FormLabel>
              <FormControl><Input placeholder="e.g. Widget" {...field} data-testid="input-product-name" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="sku" render={({ field }) => (
            <FormItem>
              <FormLabel>{t.skuLabel}</FormLabel>
              <FormControl><Input placeholder="WDG-01" {...field} data-testid="input-product-sku" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {/* Cost RMB + Exchange Rate */}
        <div className="grid grid-cols-2 gap-4">
          <FormField control={form.control} name="costRmb" render={({ field }) => (
            <FormItem>
              <FormLabel>{t.costRmbLabel}</FormLabel>
              <FormControl>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none">¥</span>
                  <Input type="number" step="0.01" min="0" className="pl-7" {...field} data-testid="input-product-costrmb" />
                </div>
              </FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="exchangeRate" render={({ field }) => (
            <FormItem>
              <FormLabel>{t.exchangeRateLabel}</FormLabel>
              <FormControl><Input type="number" step="0.0001" {...field} data-testid="input-product-exchangerate" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {/* Cost summary */}
        <div className="rounded-xl border border-border/60 bg-muted/20 overflow-hidden">
          <div className="px-4 py-3 space-y-2 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">{t.costNzdLabel}</span>
              <span className="font-medium tabular-nums">NZ${costNzd.toFixed(2)}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">
                {t.shippingPerUnitLabel}
                <span className="ml-1 text-xs opacity-60">({t.shippingFromBatch})</span>
              </span>
              <span className={`font-medium tabular-nums ${shippingPerUnit > 0 ? "text-foreground" : "text-muted-foreground"}`}>
                NZ${shippingPerUnit.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/40 font-semibold">
              <span>{t.totalLandedCostLabel}</span>
              <span className="tabular-nums">NZ${totalLandedCost.toFixed(2)}</span>
            </div>
          </div>
        </div>

        {/* Selling price + Stock */}
        <div className="grid grid-cols-2 gap-4">
          <FormField control={form.control} name="sellingPrice" render={({ field }) => (
            <FormItem>
              <FormLabel>{t.sellingPriceLabel}</FormLabel>
              <FormControl><NzdInput field={field} testId="input-product-sellingprice" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
          <FormField control={form.control} name="stockQuantity" render={({ field }) => (
            <FormItem>
              <FormLabel>{t.initialStockLabel}</FormLabel>
              <FormControl><Input type="number" step="1" {...field} data-testid="input-product-stock" /></FormControl>
              <FormMessage />
            </FormItem>
          )} />
        </div>

        {/* Profit summary */}
        <div className="bg-muted/50 p-4 rounded-xl space-y-2 text-sm border border-border/40">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t.profitUnitLabel}</span>
            <span className={`font-semibold tabular-nums ${profitUnit < 0 ? "text-destructive" : "text-income"}`}>
              {profitUnit < 0 ? "-" : ""}NZ${Math.abs(profitUnit).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t.marginLabel}</span>
            <span className={`font-semibold tabular-nums ${margin < 0 ? "text-destructive" : margin < 10 ? "text-amber-500" : "text-income"}`}>
              {margin.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isPending} data-testid="button-cancel-product">
            {t.cancel}
          </Button>
          <Button type="submit" disabled={isPending} data-testid="button-save-product">
            {isPending ? t.saving : t.saveProduct}
          </Button>
        </div>
      </form>
    </Form>
  );
}
