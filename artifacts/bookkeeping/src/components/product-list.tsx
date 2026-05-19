import { useListProducts, useDeleteProduct, getListProductsQueryKey } from "@workspace/api-client-react";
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
import { AlertCircle, Edit, ShoppingCart, Trash2 } from "lucide-react";
import { useState } from "react";
import { ProductForm } from "./product-form";
import { SaleForm } from "./sale-form";
import { useToast } from "@/hooks/use-toast";

export function ProductList() {
  const { data: products, isLoading } = useListProducts();
  const deleteProduct = useDeleteProduct();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [sellingProduct, setSellingProduct] = useState<Product | null>(null);
  const [deletingProduct, setDeletingProduct] = useState<Product | null>(null);

  if (isLoading) {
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
        <p className="text-muted-foreground">No products found. Add one to get started.</p>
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
          toast({ title: "Product deleted" });
          setDeletingProduct(null);
        },
        onError: () => {
          toast({ title: "Failed to delete product", variant: "destructive" });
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
              <TableHead>Name</TableHead>
              <TableHead>SKU</TableHead>
              <TableHead className="text-right">Cost (RMB)</TableHead>
              <TableHead className="text-right">Cost (NZD)</TableHead>
              <TableHead className="text-right">Price (NZD)</TableHead>
              <TableHead className="text-right">Stock</TableHead>
              <TableHead className="text-right">Profit/Unit</TableHead>
              <TableHead className="text-right">Margin</TableHead>
              <TableHead className="text-right w-[150px]">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {products.map((product) => {
              const isLowStock = product.stockQuantity <= 5;
              const marginClass = 
                product.profitMargin < 0 ? "text-destructive font-medium" : 
                product.profitMargin < 10 ? "text-amber-500 font-medium" : 
                "text-income font-medium";
              
              const profitClass = product.profitPerUnit < 0 ? "text-destructive font-medium" : "text-income font-medium";

              return (
                <TableRow key={product.id} data-testid={`row-product-${product.id}`}>
                  <TableCell className="font-medium">{product.name}</TableCell>
                  <TableCell className="text-muted-foreground text-xs">{product.sku}</TableCell>
                  <TableCell className="text-right tabular-nums">¥{product.costRmb.toFixed(2)}</TableCell>
                  <TableCell className="text-right tabular-nums">NZ${product.costNzd.toFixed(2)}</TableCell>
                  <TableCell className="text-right tabular-nums">NZ${product.sellingPrice.toFixed(2)}</TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-2">
                      {isLowStock && (
                        <AlertCircle className="w-4 h-4 text-destructive" />
                      )}
                      <span className={`tabular-nums ${isLowStock ? 'text-destructive font-bold' : ''}`}>
                        {product.stockQuantity}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${profitClass}`}>
                    {product.profitPerUnit < 0 ? "-" : ""}NZ${Math.abs(product.profitPerUnit).toFixed(2)}
                  </TableCell>
                  <TableCell className={`text-right tabular-nums ${marginClass}`}>
                    {product.profitMargin.toFixed(1)}%
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex items-center justify-end gap-1">
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-primary hover:text-primary hover:bg-primary/10"
                        onClick={() => setSellingProduct(product)}
                        title="Record Sale"
                        data-testid={`btn-sell-${product.id}`}
                      >
                        <ShoppingCart className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8"
                        onClick={() => setEditingProduct(product)}
                        title="Edit"
                        data-testid={`btn-edit-${product.id}`}
                      >
                        <Edit className="h-4 w-4" />
                      </Button>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-destructive hover:text-destructive hover:bg-destructive/10"
                        onClick={() => setDeletingProduct(product)}
                        title="Delete"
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

      {/* Edit Dialog */}
      <Dialog open={!!editingProduct} onOpenChange={(open) => !open && setEditingProduct(null)}>
        <DialogContent className="sm:max-w-[500px]">
          <DialogHeader>
            <DialogTitle>Edit Product</DialogTitle>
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

      {/* Sale Dialog */}
      <Dialog open={!!sellingProduct} onOpenChange={(open) => !open && setSellingProduct(null)}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Record Sale: {sellingProduct?.name}</DialogTitle>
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

      {/* Delete Alert */}
      <AlertDialog open={!!deletingProduct} onOpenChange={(open) => !open && setDeletingProduct(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete the product "{deletingProduct?.name}". This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90" disabled={deleteProduct.isPending}>
              {deleteProduct.isPending ? "Deleting..." : "Delete"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
