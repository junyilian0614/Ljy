import { useListTransactions } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/format";
import { format } from "date-fns";
import { ArrowRight, FileText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Link } from "wouter";
import { useT } from "@/lib/i18n";

const PREVIEW_COUNT = 5;

export function TransactionList() {
  const { data: transactions, isLoading } = useListTransactions();
  const t = useT();

  const preview = [...(transactions || [])]
    .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
    .slice(0, PREVIEW_COUNT);

  const hasMore = (transactions?.length ?? 0) > PREVIEW_COUNT;

  return (
    <div className="bg-card border border-border/50 shadow-sm rounded-xl p-6">
      {/* Header */}
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-serif text-foreground">{t.recentRecords}</h2>
        <Link href="/transactions">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1 text-xs text-muted-foreground hover:text-foreground h-7 px-2"
          >
            {t.viewAll}
            <ArrowRight className="h-3 w-3" />
          </Button>
        </Link>
      </div>

      {isLoading ? (
        <div className="space-y-2">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex gap-4 py-2">
              <Skeleton className="h-4 w-20" />
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-4 w-16 ml-auto" />
            </div>
          ))}
        </div>
      ) : preview.length === 0 ? (
        <div className="flex flex-col items-center justify-center text-center py-10 text-muted-foreground">
          <div className="h-12 w-12 rounded-full bg-muted/50 flex items-center justify-center mb-3">
            <FileText className="h-6 w-6 opacity-20" />
          </div>
          <p className="text-sm font-medium text-foreground">{t.noRecords}</p>
          <p className="text-xs mt-0.5">{t.noRecordsDesc}</p>
        </div>
      ) : (
        <>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border/50">
                <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-28">
                  {t.colDate}
                </th>
                <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-20">
                  {t.colType}
                </th>
                <th className="text-right text-xs font-medium text-muted-foreground pb-2">
                  {t.colAmount}
                </th>
              </tr>
            </thead>
            <tbody>
              {preview.map((tx) => (
                <tr key={tx.id} className="border-b border-border/30 last:border-0">
                  <td className="py-2.5 text-xs text-muted-foreground tabular-nums">
                    {format(new Date(tx.date), "MMM d, yyyy")}
                  </td>
                  <td className="py-2.5">
                    <span
                      className={`inline-flex items-center px-1.5 py-0.5 rounded text-xs font-semibold ${
                        tx.type === "income"
                          ? "bg-income/10 text-income"
                          : "bg-expense/10 text-expense"
                      }`}
                    >
                      {tx.type === "income" ? t.filterIncome : t.filterExpense}
                    </span>
                  </td>
                  <td
                    className={`py-2.5 text-right text-sm font-semibold tabular-nums ${
                      tx.type === "income" ? "text-income" : "text-expense"
                    }`}
                  >
                    {tx.type === "income" ? "+" : "-"}
                    {formatCurrency(tx.amount)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {hasMore && (
            <div className="mt-3 pt-3 border-t border-border/40">
              <Link href="/transactions">
                <Button variant="outline" size="sm" className="w-full gap-1.5 text-xs h-8">
                  {t.viewAll}
                  <ArrowRight className="h-3 w-3" />
                </Button>
              </Link>
            </div>
          )}
        </>
      )}
    </div>
  );
}
