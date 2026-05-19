import { useState, useMemo } from "react";
import {
  useListTransactions,
  useDeleteTransaction,
  getListTransactionsQueryKey,
  getGetSummaryQueryKey,
  type Transaction,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { Search, Trash2, Loader2, FileText, Receipt, ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatCurrency } from "@/lib/format";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

type FilterType = "all" | "income" | "expense";

// ─── Receipt preview dialog ───────────────────────────────────────────────────

function ReceiptDialog({ tx, onClose }: { tx: Transaction | null; onClose: () => void }) {
  if (!tx?.receiptPath) return null;
  const isPdf = tx.receiptPath.endsWith(".pdf") || tx.receiptPath.includes("application/pdf");
  const url   = `/api/storage${tx.receiptPath}`;

  return (
    <Dialog open={!!tx} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[680px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Receipt className="h-4 w-4" />
            {tx.description}
          </DialogTitle>
        </DialogHeader>
        {isPdf ? (
          <div className="flex flex-col items-center gap-3 py-4">
            <FileText className="h-16 w-16 text-muted-foreground opacity-40" />
            <p className="text-sm text-muted-foreground">PDF receipt</p>
            <a href={url} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" size="sm" className="gap-1.5">
                <ExternalLink className="h-3.5 w-3.5" />
                Open PDF
              </Button>
            </a>
          </div>
        ) : (
          <div className="overflow-hidden rounded-lg border border-border/40">
            <img
              src={url}
              alt={`Receipt for ${tx.description}`}
              className="w-full object-contain max-h-[60vh]"
            />
          </div>
        )}
        <div className="flex justify-between items-center pt-2 text-xs text-muted-foreground">
          <span>{format(new Date(tx.date), "PPP")}</span>
          <a href={url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 hover:text-foreground transition-colors">
            <ExternalLink className="h-3 w-3" />
            Open full size
          </a>
        </div>
      </DialogContent>
    </Dialog>
  );
}

// ─── Receipt cell ─────────────────────────────────────────────────────────────

function ReceiptCell({ tx, onView }: { tx: Transaction; onView: (tx: Transaction) => void }) {
  const t = useT();
  if (!tx.receiptPath) {
    return <span className="text-muted-foreground/40 text-xs">—</span>;
  }
  return (
    <Button
      variant="ghost"
      size="sm"
      className="h-7 px-2 gap-1 text-xs text-primary hover:bg-primary/10"
      onClick={() => onView(tx)}
    >
      <Receipt className="h-3 w-3" />
      {t.receiptView}
    </Button>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Transactions() {
  const t = useT();
  const { data: transactions = [], isLoading } = useListTransactions();
  const deleteTransaction = useDeleteTransaction();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [search,         setSearch]         = useState("");
  const [filter,         setFilter]         = useState<FilterType>("all");
  const [deletingId,     setDeletingId]     = useState<number | null>(null);
  const [viewingReceipt, setViewingReceipt] = useState<Transaction | null>(null);

  const filtered = useMemo(() => {
    const q = search.toLowerCase().trim();
    return [...transactions]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((tx) => {
        if (filter !== "all" && tx.type !== filter) return false;
        if (q && !tx.description.toLowerCase().includes(q) && !tx.category.toLowerCase().includes(q))
          return false;
        return true;
      });
  }, [transactions, search, filter]);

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
        },
      }
    );
  };

  const filterOptions: { value: FilterType; label: string }[] = [
    { value: "all", label: t.filterAll },
    { value: "income", label: t.filterIncome },
    { value: "expense", label: t.filterExpense },
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-serif font-medium tracking-tight">{t.transactionsTitle}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t.transactionsSubtitle}</p>
      </div>

      {/* Search + Filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground pointer-events-none" />
          <input
            type="text"
            placeholder={t.txSearchPlaceholder}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 rounded-lg border border-input bg-background text-sm focus:outline-none focus:ring-2 focus:ring-ring"
            data-testid="input-tx-search"
          />
        </div>

        <div className="flex gap-1 rounded-lg border border-border p-1 bg-muted/30 self-start">
          {filterOptions.map((o) => (
            <button
              key={o.value}
              onClick={() => setFilter(o.value)}
              className={`px-3 py-1.5 rounded-md text-sm font-medium transition-all ${
                filter === o.value
                  ? "bg-card shadow-sm text-foreground"
                  : "text-muted-foreground hover:text-foreground"
              }`}
              data-testid={`btn-filter-${o.value}`}
            >
              {o.label}
            </button>
          ))}
        </div>
      </div>

      {/* Count */}
      {!isLoading && (
        <p className="text-xs text-muted-foreground">
          {filtered.length} {t.txResultCount}
        </p>
      )}

      {/* Table */}
      <div className="rounded-xl border border-border/60 bg-card shadow-sm overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-4">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="flex gap-4">
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 w-16" />
                <Skeleton className="h-5 w-20" />
                <Skeleton className="h-5 w-24" />
                <Skeleton className="h-5 flex-1" />
              </div>
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center text-center py-16 px-6 text-muted-foreground">
            <div className="h-14 w-14 rounded-full bg-muted/50 flex items-center justify-center mb-4">
              <FileText className="h-7 w-7 opacity-20" />
            </div>
            <p className="font-medium text-foreground mb-1">{t.noResults}</p>
            <p className="text-sm">{t.noResultsDesc}</p>
          </div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="w-28">{t.colDate}</TableHead>
                <TableHead className="w-24">{t.colType}</TableHead>
                <TableHead className="w-28 text-right">{t.colAmount}</TableHead>
                <TableHead className="w-32">{t.colCategory}</TableHead>
                <TableHead>{t.colDescription}</TableHead>
                <TableHead className="w-28">{t.colReceipt}</TableHead>
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((tx: Transaction) => (
                <TableRow key={tx.id} className="group">
                  <TableCell className="text-muted-foreground tabular-nums text-sm">
                    {format(new Date(tx.date), "MMM d, yyyy")}
                  </TableCell>
                  <TableCell>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${
                        tx.type === "income"
                          ? "bg-income/10 text-income"
                          : "bg-expense/10 text-expense"
                      }`}
                    >
                      {tx.type === "income" ? t.filterIncome : t.filterExpense}
                    </span>
                  </TableCell>
                  <TableCell
                    className={`text-right font-semibold tabular-nums ${
                      tx.type === "income" ? "text-income" : "text-expense"
                    }`}
                  >
                    {tx.type === "income" ? "+" : "-"}
                    {formatCurrency(tx.amount)}
                  </TableCell>
                  <TableCell>
                    <span className="px-1.5 py-0.5 bg-muted rounded-md text-xs font-medium text-muted-foreground">
                      {tx.category}
                    </span>
                  </TableCell>
                  <TableCell className="text-foreground max-w-[180px] truncate">
                    {tx.description}
                  </TableCell>
                  <TableCell>
                    <ReceiptCell tx={tx} onView={setViewingReceipt} />
                  </TableCell>
                  <TableCell>
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-muted-foreground opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity hover:text-destructive hover:bg-destructive/10"
                          disabled={deletingId === tx.id}
                          data-testid={`btn-delete-tx-${tx.id}`}
                        >
                          {deletingId === tx.id ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Trash2 className="h-4 w-4" />
                          )}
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
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Receipt preview dialog */}
      <ReceiptDialog
        tx={viewingReceipt}
        onClose={() => setViewingReceipt(null)}
      />
    </div>
  );
}
