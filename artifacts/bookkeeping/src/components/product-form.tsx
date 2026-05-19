import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useCreateProduct, useUpdateProduct, getListProductsQueryKey } from "@workspace/api-client-react";
import type { Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

const productSchema = z.object({
  name:                 z.string().min(1),
  sku:                  z.string().min(1),
  costRmb:              z.coerce.number().min(0),
  exchangeRate:         z.coerce.number().min(0.0001),
  chinaShipping:        z.coerce.number().min(0),
  internationalFreight: z.coerce.number().min(0),
  packaging:            z.coerce.number().min(0),
  platformFee:          z.coerce.number().min(0),
  sellingPrice:         z.coerce.number().min(0),
  stockQuantity:        z.coerce.number().int().min(0),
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
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const t = useT();

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product ? {
      name:                 product.name,
      sku:                  product.sku,
      costRmb:              product.costRmb,
      exchangeRate:         product.exchangeRate,
      chinaShipping:        product.chinaShipping,
      internationalFreight: product.internationalFreight,
      packaging:            product.packaging,
      platformFee:          product.platformFee,
      sellingPrice:         product.sellingPrice,
      stockQuantity:        product.stockQuantity,
    } : {
      name: "", sku: "",
      costRmb: 0, exchangeRate: 4.85,
      chinaShipping: 0, internationalFreight: 0,
      packaging: 0, platformFee: 0,
      sellingPrice: 0, stockQuantity: 0,
    },
  });

  const costRmb              = form.watch("costRmb") || 0;
  const exchangeRate         = form.watch("exchangeRate") || 1;
  const chinaShipping        = form.watch("chinaShipping") || 0;
  const internationalFreight = form.watch("internationalFreight") || 0;
  const packaging            = form.watch("packaging") || 0;
  const platformFee          = form.watch("platformFee") || 0;
  const sellingPrice         = form.watch("sellingPrice") || 0;

  const costNzd         = exchangeRate > 0 ? costRmb / exchangeRate : 0;
  const totalLandedCost = costNzd + chinaShipping + internationalFreight + packaging + platformFee;
  const profitUnit      = sellingPrice - totalLandedCost;
  const margin          = sellingPrice > 0 ? (profitUnit / sellingPrice) * 100 : 0;

  const onSubmit = (data: ProductFormValues) => {
    const payload = {
      name:                 data.name,
      sku:                  data.sku,
      costRmb:              data.costRmb,
      exchangeRate:         data.exchangeRate,
      chinaShipping:        data.chinaShipping,
      internationalFreight: data.internationalFreight,
      packaging:            data.packaging,
      platformFee:          data.platformFee,
      sellingPrice:         data.sellingPrice,
      stockQuantity:        data.stockQuantity,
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

        {/* Cost breakdown section */}
        <div className="rounded-xl border border-border/60 bg-muted/20 overflow-hidden">
          <p className="px-4 py-2.5 text-xs font-semibold text-muted-foreground uppercase tracking-wide border-b border-border/40 bg-muted/30">
            {t.costBreakdownTitle}
          </p>
          <div className="p-4 space-y-3">

            {/* Computed product cost (read-only) */}
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">{t.costNzdLabel}</span>
              <span className="font-medium tabular-nums">NZ${costNzd.toFixed(2)}</span>
            </div>

            {/* Editable cost lines */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <FormField control={form.control} name="chinaShipping" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">{t.chinaShippingLabel}</FormLabel>
                  <FormControl><NzdInput field={field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="internationalFreight" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">{t.intlFreightLabel}</FormLabel>
                  <FormControl><NzdInput field={field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="packaging" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">{t.packagingLabel}</FormLabel>
                  <FormControl><NzdInput field={field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="platformFee" render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs">{t.platformFeeLabel}</FormLabel>
                  <FormControl><NzdInput field={field} /></FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>

            {/* Total landed cost */}
            <div className="flex items-center justify-between pt-2 mt-1 border-t border-border/40 text-sm font-semibold">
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
