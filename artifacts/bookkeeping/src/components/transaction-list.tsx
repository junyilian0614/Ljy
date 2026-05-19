import { 
  useListTransactions, 
  useDeleteTransaction, 
  getListTransactionsQueryKey, 
  getGetSummaryQueryKey,
  Transaction 
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { formatCurrency } from "@/lib/format";
import { format } from "date-fns";
import { Trash2, FileText, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { Skeleton } from "@/components/ui/skeleton";
import { 
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { useState } from "react";

export function TransactionList() {
  const { data: transactions, isLoading } = useListTransactions();
  const deleteTransaction = useDeleteTransaction();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [deletingId, setDeletingId] = useState<number | null>(null);

  const handleDelete = (id: number) => {
    setDeletingId(id);
    deleteTransaction.mutate(
      { id },
      {
        onSuccess: () => {
          toast({
            title: "Transaction deleted",
            description: "The record has been permanently removed.",
          });
          queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
          setDeletingId(null);
        },
        onError: () => {
          toast({
            title: "Error",
            description: "Failed to delete transaction. Please try again.",
            variant: "destructive",
          });
          setDeletingId(null);
        }
      }
    );
  };

  if (isLoading) {
    return (
      <div className="bg-card border border-border/50 shadow-sm rounded-xl p-6 h-full flex flex-col">
        <h2 className="text-xl font-serif text-foreground mb-6">Recent Records</h2>
        <div className="space-y-4 flex-1">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex justify-between items-center py-3 border-b border-border/40 last:border-0">
              <div className="space-y-2">
                <Skeleton className="h-5 w-32" />
                <Skeleton className="h-3 w-20" />
              </div>
              <Skeleton className="h-5 w-24" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  const sortedTransactions = [...(transactions || [])].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );

  return (
    <div className="bg-card border border-border/50 shadow-sm rounded-xl p-6 flex flex-col h-full">
      <h2 className="text-xl font-serif text-foreground mb-6">Recent Records</h2>
      
      {!sortedTransactions || sortedTransactions.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center text-center p-8 text-muted-foreground">
          <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
            <FileText className="h-8 w-8 opacity-20" />
          </div>
          <p className="font-medium text-foreground mb-1">No records found</p>
          <p className="text-sm max-w-[200px]">Add your first transaction using the form to get started.</p>
        </div>
      ) : (
        <div className="flex-1 overflow-auto -mx-2 px-2">
          <div className="space-y-1">
            {sortedTransactions.map((tx: Transaction) => (
              <div 
                key={tx.id} 
                className="group flex justify-between items-center py-3 px-2 rounded-lg hover:bg-muted/30 transition-colors border-b border-border/40 last:border-0"
              >
                <div className="flex flex-col min-w-0 pr-4">
                  <span className="font-medium text-foreground truncate block">
                    {tx.description}
                  </span>
                  <div className="flex items-center text-xs text-muted-foreground mt-0.5 space-x-2">
                    <span className="px-1.5 py-0.5 bg-muted rounded-md font-medium">{tx.category}</span>
                    <span>•</span>
                    <span>{format(new Date(tx.date), "MMM d, yyyy")}</span>
                  </div>
                </div>
                
                <div className="flex items-center space-x-4 shrink-0">
                  <span className={`font-semibold ${tx.type === 'income' ? 'text-income' : 'text-expense'}`}>
                    {tx.type === 'income' ? '+' : '-'}{formatCurrency(tx.amount)}
                  </span>
                  
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-8 w-8 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity hover:text-destructive hover:bg-destructive/10"
                        disabled={deletingId === tx.id}
                      >
                        {deletingId === tx.id ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Trash2 className="h-4 w-4" />
                        )}
                        <span className="sr-only">Delete</span>
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete record?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This will permanently delete this {tx.type} record for {formatCurrency(tx.amount)}. This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction 
                          onClick={() => handleDelete(tx.id)}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          Delete
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
