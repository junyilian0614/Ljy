import { useGetSummary } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/format";
import { Skeleton } from "@/components/ui/skeleton";
import { ArrowDownRight, ArrowUpRight, Wallet } from "lucide-react";

export function SummaryCards() {
  const { data: summary, isLoading } = useGetSummary();

  if (isLoading) {
    return (
      <div className="grid gap-4 md:grid-cols-3 mb-8">
        {[1, 2, 3].map((i) => (
          <div key={i} className="bg-card border border-border/50 rounded-xl p-6 shadow-sm">
            <Skeleton className="h-4 w-24 mb-4" />
            <Skeleton className="h-8 w-32 mb-2" />
            <Skeleton className="h-3 w-16" />
          </div>
        ))}
      </div>
    );
  }

  const isProfitPositive = summary && summary.profit >= 0;

  return (
    <div className="grid gap-4 md:grid-cols-3 mb-8">
      <div className="bg-card border border-border/50 rounded-xl p-6 shadow-sm relative overflow-hidden group">
        <div className="absolute right-0 top-0 opacity-[0.03] group-hover:opacity-[0.05] transition-opacity -mt-4 -mr-4">
          <ArrowUpRight className="h-32 w-32" />
        </div>
        <div className="relative">
          <p className="text-sm font-medium text-muted-foreground flex items-center mb-2">
            <span className="w-2 h-2 rounded-full bg-income/50 mr-2"></span>
            Total Income
          </p>
          <p className="text-3xl font-serif text-foreground">
            {formatCurrency(summary?.totalIncome || 0)}
          </p>
        </div>
      </div>

      <div className="bg-card border border-border/50 rounded-xl p-6 shadow-sm relative overflow-hidden group">
        <div className="absolute right-0 top-0 opacity-[0.03] group-hover:opacity-[0.05] transition-opacity -mt-4 -mr-4">
          <ArrowDownRight className="h-32 w-32" />
        </div>
        <div className="relative">
          <p className="text-sm font-medium text-muted-foreground flex items-center mb-2">
            <span className="w-2 h-2 rounded-full bg-expense/50 mr-2"></span>
            Total Expenses
          </p>
          <p className="text-3xl font-serif text-foreground">
            {formatCurrency(summary?.totalExpenses || 0)}
          </p>
        </div>
      </div>

      <div className="bg-card border border-border/50 rounded-xl p-6 shadow-sm relative overflow-hidden group">
        <div className="absolute right-0 top-0 opacity-[0.03] group-hover:opacity-[0.05] transition-opacity -mt-4 -mr-4">
          <Wallet className="h-32 w-32" />
        </div>
        <div className="relative">
          <p className="text-sm font-medium text-muted-foreground flex items-center mb-2">
            Profit
          </p>
          <p className={`text-3xl font-serif ${isProfitPositive ? 'text-income' : 'text-expense'}`}>
            {formatCurrency(summary?.profit || 0)}
          </p>
          <p className="text-xs text-muted-foreground mt-2">
            {summary?.transactionCount || 0} records
          </p>
        </div>
      </div>
    </div>
  );
}
