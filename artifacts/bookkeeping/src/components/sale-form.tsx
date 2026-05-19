import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { useRecordSale, getListProductsQueryKey, getListTransactionsQueryKey, getGetSummaryQueryKey } from "@workspace/api-client-react";
import type { Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage, FormDescription } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { format } from "date-fns";

const saleSchema = z.object({
  quantity: z.coerce.number().int().min(1, "Must be at least 1"),
  date: z.string().min(1, "Date is required"),
});

type SaleFormValues = z.infer<typeof saleSchema>;

interface SaleFormProps {
  product: Product;
  onSuccess: () => void;
  onCancel: () => void;
}

export function SaleForm({ product, onSuccess, onCancel }: SaleFormProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const recordSale = useRecordSale();
  
  const form = useForm<SaleFormValues>({
    resolver: zodResolver(saleSchema),
    defaultValues: {
      quantity: 1,
      date: format(new Date(), "yyyy-MM-dd"),
    },
  });

  const quantity = form.watch("quantity") || 0;
  const totalSale = quantity * product.sellingPrice;

  const onSubmit = (data: SaleFormValues) => {
    if (data.quantity > product.stockQuantity) {
      form.setError("quantity", { message: "Exceeds available stock" });
      return;
    }

    recordSale.mutate(
      { id: product.id, data },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
          toast({ title: "Sale recorded successfully" });
          onSuccess();
        },
        onError: () => {
          toast({ title: "Failed to record sale", variant: "destructive" });
        }
      }
    );
  };

  const isPending = recordSale.isPending;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <FormField
          control={form.control}
          name="quantity"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Quantity</FormLabel>
              <FormControl>
                <Input type="number" step="1" {...field} data-testid="input-sale-quantity" />
              </FormControl>
              <FormDescription>Available stock: {product.stockQuantity}</FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
        
        <FormField
          control={form.control}
          name="date"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Date</FormLabel>
              <FormControl>
                <Input type="date" {...field} data-testid="input-sale-date" />
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />

        <div className="bg-muted/50 p-4 rounded-md flex justify-between items-center text-sm border">
          <span className="text-muted-foreground">Total Sale Amount</span>
          <span className="font-medium text-lg text-income">NZ${totalSale.toFixed(2)}</span>
        </div>

        <div className="flex justify-end gap-2 pt-4">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isPending} data-testid="button-cancel-sale">
            Cancel
          </Button>
          <Button type="submit" disabled={isPending} data-testid="button-confirm-sale">
            {isPending ? "Recording..." : "Record Sale"}
          </Button>
        </div>
      </form>
    </Form>
  );
}
