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
import { Trash2, FileText, Loader2, ArrowRight } from "lucide-react";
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
import { Link } from "wouter";
import { useT } from "@/lib/i18n";

const PREVIEW_COUNT = 5;

export function TransactionList() {
  const { data: transactions, isLoading } = useListTransactions();
  const deleteTransaction = useDeleteTransaction();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [deletingId, setDeletingId] = useState<number | null>(null);
  const t = useT();

  const handleDelete = (id: number) => {
    setDeletingId(id);
    deleteTransaction.mutate(
      { id },
      {
        onSuccess: () => {
          toast({ title: t.transactionDeleted, description: t.transactionDeletedDesc });
          queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
          setDeletingId(null);
        },
        onError: () => {
          toast({ title: t.deleteError, description: t.deleteErrorDesc, variant: "destructive" });
          setDeletingId(null);
        }
      }
    );
  };

  if (isLoading) {
    return (
      <div className="bg-card border border-border/50 shadow-sm rounded-xl p-6 flex flex-col">
        <h2 className="text-xl font-serif text-foreground mb-6">{t.recentRecords}</h2>
        <div className="space-y-4">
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

  const sorted = [...(transactions || [])].sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
  const preview = sorted.slice(0, PREVIEW_COUNT);
  const hasMore = sorted.length > PREVIEW_COUNT;

  return (
    <div className="bg-card border border-border/50 shadow-sm rounded-xl p-6 flex flex-col">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-xl font-serif text-foreground">{t.recentRecords}</h2>
        {sorted.length > 0 && (
          <Link href="/transactions">
            <Button variant="ghost" size="sm" className="gap-1.5 text-sm text-muted-foreground hover:text-foreground h-8">
              {t.viewAll}
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        )}
      </div>

      {preview.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center p-8 text-muted-foreground">
          <div className="h-16 w-16 rounded-full bg-muted/50 flex items-center justify-center mb-4">
            <FileText className="h-8 w-8 opacity-20" />
          </div>
          <p className="font-medium text-foreground mb-1">{t.noRecords}</p>
          <p className="text-sm max-w-[200px]">{t.noRecordsDesc}</p>
        </div>
      ) : (
        <>
          <div className="space-y-1">
            {preview.map((tx: Transaction) => (
              <div
                key={tx.id}
                className="group flex justify-between items-center py-3 px-2 rounded-lg hover:bg-muted/30 transition-colors border-b border-border/40 last:border-0"
              >
                <div className="flex flex-col min-w-0 pr-4">
                  <span className="font-medium text-foreground truncate block">{tx.description}</span>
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
                        <span className="sr-only">{t.delete}</span>
                      </Button>
                    </AlertDialogTrigger>
                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>{t.deleteRecord}</AlertDialogTitle>
                        <AlertDialogDescription>
                          {t.deleteRecordDesc(tx.type, formatCurrency(tx.amount))}
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>{t.cancel}</AlertDialogCancel>
                        <AlertDialogAction
                          onClick={() => handleDelete(tx.id)}
                          className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                          {t.delete}
                        </AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                </div>
              </div>
            ))}
          </div>

          {hasMore && (
            <div className="mt-4 pt-3 border-t border-border/40">
              <Link href="/transactions">
                <Button variant="outline" size="sm" className="w-full gap-2 text-sm">
                  {t.viewAll} ({sorted.length} {t.records})
                  <ArrowRight className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
