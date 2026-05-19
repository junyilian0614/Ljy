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
  name: z.string().min(1),
  sku: z.string().min(1),
  costRmb: z.coerce.number().min(0.01),
  exchangeRate: z.coerce.number().min(0.01),
  sellingPrice: z.coerce.number().min(0),
  stockQuantity: z.coerce.number().int().min(0),
});

type ProductFormValues = z.infer<typeof productSchema>;

interface ProductFormProps {
  product?: Product;
  onSuccess: () => void;
  onCancel: () => void;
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
      name: product.name,
      sku: product.sku,
      costRmb: product.costRmb,
      exchangeRate: product.exchangeRate,
      sellingPrice: product.sellingPrice,
      stockQuantity: product.stockQuantity,
    } : {
      name: "",
      sku: "",
      costRmb: 0,
      exchangeRate: 4.85,
      sellingPrice: 0,
      stockQuantity: 0,
    },
  });

  const costRmb = form.watch("costRmb") || 0;
  const exchangeRate = form.watch("exchangeRate") || 1;
  const sellingPrice = form.watch("sellingPrice") || 0;

  const costNzd = exchangeRate > 0 ? costRmb / exchangeRate : 0;
  const profitUnit = sellingPrice - costNzd;
  const margin = sellingPrice > 0 ? (profitUnit / sellingPrice) * 100 : 0;

  const onSubmit = (data: ProductFormValues) => {
    if (product) {
      updateProduct.mutate(
        { id: product.id, data },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
            toast({ title: t.productUpdated });
            onSuccess();
          },
          onError: () => {
            toast({ title: t.failedUpdateProduct, variant: "destructive" });
          }
        }
      );
    } else {
      createProduct.mutate(
        { data },
        {
          onSuccess: () => {
            queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
            toast({ title: t.productCreated });
            onSuccess();
          },
          onError: () => {
            toast({ title: t.failedCreateProduct, variant: "destructive" });
          }
        }
      );
    }
  };

  const isPending = createProduct.isPending || updateProduct.isPending;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="name"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.nameLabel}</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. Widget" {...field} data-testid="input-product-name" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="sku"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.skuLabel}</FormLabel>
                <FormControl>
                  <Input placeholder="e.g. WDG-01" {...field} data-testid="input-product-sku" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="costRmb"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.costRmbLabel}</FormLabel>
                <FormControl>
                  <Input type="number" step="0.01" {...field} data-testid="input-product-costrmb" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="exchangeRate"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.exchangeRateLabel}</FormLabel>
                <FormControl>
                  <Input type="number" step="0.0001" {...field} data-testid="input-product-exchangerate" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <FormField
            control={form.control}
            name="sellingPrice"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.sellingPriceLabel}</FormLabel>
                <FormControl>
                  <Input type="number" step="0.01" {...field} data-testid="input-product-sellingprice" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="stockQuantity"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.initialStockLabel}</FormLabel>
                <FormControl>
                  <Input type="number" step="1" {...field} data-testid="input-product-stock" />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <div className="bg-muted/50 p-4 rounded-md space-y-2 text-sm border">
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t.costNzdLabel}</span>
            <span className="font-medium">NZ${costNzd.toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t.profitUnitLabel}</span>
            <span className={`font-medium ${profitUnit < 0 ? 'text-destructive' : 'text-income'}`}>
              {profitUnit < 0 ? "-" : ""}NZ${Math.abs(profitUnit).toFixed(2)}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">{t.marginLabel}</span>
            <span className={`font-medium ${margin < 0 ? 'text-destructive' : margin < 10 ? 'text-amber-500' : 'text-income'}`}>
              {margin.toFixed(1)}%
            </span>
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-4">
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
