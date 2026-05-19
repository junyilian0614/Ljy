import { useMemo } from "react";
import { format, parseISO, startOfMonth } from "date-fns";
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";
import { CalendarDays, TrendingUp, TrendingDown, Minus, Star, Package } from "lucide-react";
import {
  useListTransactions,
  useListProducts,
  type Transaction,
  type Product,
} from "@workspace/api-client-react";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import { useT } from "@/lib/i18n";

// ─── Types ────────────────────────────────────────────────────────────────────

interface MonthData {
  monthKey: string;        // "2026-05"
  monthLabel: string;      // "May 2026"
  revenue: number;
  expenses: number;
  netProfit: number;
  txCount: number;
  bestProduct: string | null;
  lowestProduct: string | null;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function computeMonthlyData(
  transactions: Transaction[],
  productMap: Map<number, string>,
): MonthData[] {
  const byMonth = new Map<string, { revenue: number; expenses: number; txCount: number; productQty: Map<number, number> }>();

  for (const tx of transactions) {
    const d     = parseISO(tx.date);
    const key   = format(startOfMonth(d), "yyyy-MM");

    if (!byMonth.has(key)) {
      byMonth.set(key, { revenue: 0, expenses: 0, txCount: 0, productQty: new Map() });
    }

    const bucket = byMonth.get(key)!;
    bucket.txCount++;

    if (tx.type === "income") {
      bucket.revenue += tx.amount;
    } else {
      bucket.expenses += tx.amount;
    }

    if (tx.productId != null && tx.quantity != null && tx.quantity > 0) {
      const prev = bucket.productQty.get(tx.productId) ?? 0;
      bucket.productQty.set(tx.productId, prev + tx.quantity);
    }
  }

  const months = [...byMonth.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, v]) => {
      const date       = parseISO(`${key}-01`);
      const monthLabel = format(date, "MMM yyyy");

      // best / lowest performing products this month
      const productEntries = [...v.productQty.entries()];
      let bestProduct: string | null    = null;
      let lowestProduct: string | null  = null;

      if (productEntries.length > 0) {
        productEntries.sort(([, a], [, b]) => b - a);
        const bestId   = productEntries[0][0];
        const lowestId = productEntries[productEntries.length - 1][0];
        bestProduct    = productMap.get(bestId) ?? `#${bestId}`;
        lowestProduct  = productEntries.length > 1
          ? (productMap.get(lowestId) ?? `#${lowestId}`)
          : null;
      }

      return {
        monthKey:     key,
        monthLabel,
        revenue:      v.revenue,
        expenses:     v.expenses,
        netProfit:    v.revenue - v.expenses,
        txCount:      v.txCount,
        bestProduct,
        lowestProduct,
      };
    });

  return months;
}

// ─── Custom tooltip ───────────────────────────────────────────────────────────

function ChartTooltip({ active, payload, label }: { active?: boolean; payload?: Array<{ name: string; value: number; color: string }>; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-border/50 bg-card/95 backdrop-blur-sm shadow-lg p-3 text-sm min-w-[160px]">
      <p className="font-semibold text-foreground mb-2">{label}</p>
      {payload.map((entry) => (
        <div key={entry.name} className="flex justify-between gap-4 items-center py-0.5">
          <span className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-2.5 w-2.5 rounded-full shrink-0" style={{ background: entry.color }} />
            {entry.name}
          </span>
          <span className="font-medium tabular-nums">{formatCurrency(entry.value)}</span>
        </div>
      ))}
    </div>
  );
}

// ─── Stat card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, accent }: { label: string; value: string; sub?: string; accent?: "income" | "expense" | "neutral" }) {
  const cls = accent === "income"
    ? "text-income"
    : accent === "expense"
    ? "text-expense"
    : "text-foreground";
  return (
    <div className="rounded-xl border border-border/50 bg-card p-4">
      <p className="text-xs text-muted-foreground font-medium mb-1">{label}</p>
      <p className={`text-xl font-bold tabular-nums ${cls}`}>{value}</p>
      {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
    </div>
  );
}

// ─── Month card (mobile) ──────────────────────────────────────────────────────

function MonthCard({ m, t }: { m: MonthData; t: ReturnType<typeof useT> }) {
  const profitPositive = m.netProfit >= 0;
  const Icon = m.netProfit > 0 ? TrendingUp : m.netProfit < 0 ? TrendingDown : Minus;

  return (
    <div className="rounded-xl border border-border/50 bg-card shadow-sm overflow-hidden">
      {/* Month header */}
      <div className="px-4 py-3 bg-muted/30 border-b border-border/40 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-muted-foreground" />
          <span className="font-semibold text-sm">{m.monthLabel}</span>
        </div>
        <div className="flex items-center gap-1.5">
          <Icon className={`h-3.5 w-3.5 ${profitPositive ? "text-income" : "text-expense"}`} />
          <span className={`text-sm font-bold tabular-nums ${profitPositive ? "text-income" : "text-expense"}`}>
            {profitPositive ? "+" : ""}{formatCurrency(m.netProfit)}
          </span>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 divide-x divide-border/40 border-b border-border/40">
        <div className="px-3 py-3">
          <p className="text-[10px] text-muted-foreground mb-0.5">{t.msColRevenue}</p>
          <p className="text-sm font-semibold tabular-nums text-income">{formatCurrency(m.revenue)}</p>
        </div>
        <div className="px-3 py-3">
          <p className="text-[10px] text-muted-foreground mb-0.5">{t.msColExpenses}</p>
          <p className="text-sm font-semibold tabular-nums text-expense">{formatCurrency(m.expenses)}</p>
        </div>
        <div className="px-3 py-3">
          <p className="text-[10px] text-muted-foreground mb-0.5">{t.msColTxCount}</p>
          <p className="text-sm font-semibold tabular-nums">{m.txCount}</p>
        </div>
      </div>

      {/* Products row */}
      {(m.bestProduct || m.lowestProduct) && (
        <div className="grid grid-cols-2 divide-x divide-border/40 px-0">
          <div className="px-3 py-2.5">
            <p className="text-[10px] text-muted-foreground flex items-center gap-1 mb-0.5">
              <Star className="h-2.5 w-2.5 text-amber-500" />
              {t.msColBestProduct}
            </p>
            <p className="text-xs font-medium text-foreground truncate">{m.bestProduct ?? "—"}</p>
          </div>
          <div className="px-3 py-2.5">
            <p className="text-[10px] text-muted-foreground flex items-center gap-1 mb-0.5">
              <Package className="h-2.5 w-2.5 text-muted-foreground" />
              {t.msColLowestProduct}
            </p>
            <p className="text-xs font-medium text-foreground truncate">{m.lowestProduct ?? "—"}</p>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Skeleton loaders ─────────────────────────────────────────────────────────

function ChartSkeleton() {
  return <div className="rounded-xl border border-border/50 bg-card p-5"><Skeleton className="h-52 w-full" /></div>;
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function MonthlySummary() {
  const t = useT();
  const { data: transactions = [], isLoading: txLoading } = useListTransactions();
  const { data: products = [],     isLoading: prodLoading } = useListProducts();

  const productMap = useMemo(() => {
    const m = new Map<number, string>();
    (products as Product[]).forEach((p) => m.set(p.id, p.name));
    return m;
  }, [products]);

  const months = useMemo(
    () => computeMonthlyData(transactions as Transaction[], productMap),
    [transactions, productMap],
  );

  const isLoading = txLoading || prodLoading;

  // Aggregate totals
  const totals = useMemo(() => ({
    revenue:   months.reduce((s, m) => s + m.revenue,   0),
    expenses:  months.reduce((s, m) => s + m.expenses,  0),
    netProfit: months.reduce((s, m) => s + m.netProfit, 0),
    txCount:   months.reduce((s, m) => s + m.txCount,   0),
  }), [months]);

  // Chart data — most recent 12 months, short label for x-axis
  const chartData = useMemo(
    () =>
      months.slice(-12).map((m) => ({
        month:    format(parseISO(`${m.monthKey}-01`), "MMM yy"),
        [t.msLegendRevenue]:  m.revenue,
        [t.msLegendExpenses]: m.expenses,
        [t.msLegendProfit]:   m.netProfit,
      })),
    [months, t],
  );

  // Chart colours
  const C = { revenue: "var(--income)", expenses: "var(--expense)", profit: "#8b7355" };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-serif font-medium tracking-tight">{t.monthlySummaryTitle}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t.monthlySummarySubtitle}</p>
      </div>

      {/* Loading */}
      {isLoading ? (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {[1,2,3,4].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
          </div>
          <ChartSkeleton />
          <ChartSkeleton />
          <div className="space-y-3">
            {[1,2,3].map((i) => <Skeleton key={i} className="h-32 rounded-xl" />)}
          </div>
        </div>
      ) : months.length === 0 ? (
        /* Empty state */
        <div className="flex flex-col items-center justify-center text-center py-20 px-6 text-muted-foreground rounded-xl border border-border/40 bg-card">
          <CalendarDays className="h-14 w-14 opacity-15 mb-4" />
          <p className="font-semibold text-foreground text-lg mb-1">{t.msNoData}</p>
          <p className="text-sm max-w-xs">{t.msNoDataDesc}</p>
        </div>
      ) : (
        <>
          {/* Summary stat cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <StatCard label={t.msColRevenue}  value={formatCurrency(totals.revenue)}  accent="income" />
            <StatCard label={t.msColExpenses} value={formatCurrency(totals.expenses)} accent="expense" />
            <StatCard
              label={t.msColNetProfit}
              value={formatCurrency(totals.netProfit)}
              accent={totals.netProfit >= 0 ? "income" : "expense"}
            />
            <StatCard
              label={t.msColTxCount}
              value={String(totals.txCount)}
              sub={`${months.length} ${t.msTotalMonths(months.length)}`}
            />
          </div>

          {/* Revenue & Expenses chart */}
          {chartData.length > 0 && (
            <div className="rounded-xl border border-border/50 bg-card shadow-sm p-5">
              <h3 className="text-sm font-semibold text-foreground mb-4">{t.msRevenueTrend}</h3>
              <ResponsiveContainer width="100%" height={220}>
                <AreaChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={C.revenue}  stopOpacity={0.18} />
                      <stop offset="95%" stopColor={C.revenue}  stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="gradExpenses" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={C.expenses} stopOpacity={0.15} />
                      <stop offset="95%" stopColor={C.expenses} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" strokeOpacity={0.5} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false} axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false} axisLine={false}
                    tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                    width={52}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Legend
                    wrapperStyle={{ fontSize: 12, paddingTop: 12 }}
                    formatter={(value) => <span className="text-muted-foreground">{value}</span>}
                  />
                  <Area
                    type="monotone"
                    dataKey={t.msLegendRevenue}
                    stroke={C.revenue}
                    strokeWidth={2}
                    fill="url(#gradRevenue)"
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                  />
                  <Area
                    type="monotone"
                    dataKey={t.msLegendExpenses}
                    stroke={C.expenses}
                    strokeWidth={2}
                    fill="url(#gradExpenses)"
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Net Profit trend chart */}
          {chartData.length > 0 && (
            <div className="rounded-xl border border-border/50 bg-card shadow-sm p-5">
              <h3 className="text-sm font-semibold text-foreground mb-4">{t.msProfitTrend}</h3>
              <ResponsiveContainer width="100%" height={180}>
                <LineChart data={chartData} margin={{ top: 4, right: 4, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="gradProfit" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={C.profit} stopOpacity={0.15} />
                      <stop offset="95%" stopColor={C.profit} stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" strokeOpacity={0.5} />
                  <XAxis
                    dataKey="month"
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false} axisLine={false}
                  />
                  <YAxis
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                    tickLine={false} axisLine={false}
                    tickFormatter={(v: number) => `$${v >= 1000 ? `${(v / 1000).toFixed(1)}k` : v}`}
                    width={52}
                  />
                  <Tooltip content={<ChartTooltip />} />
                  <Line
                    type="monotone"
                    dataKey={t.msLegendProfit}
                    stroke={C.profit}
                    strokeWidth={2.5}
                    dot={{ r: 3.5, fill: C.profit, strokeWidth: 0 }}
                    activeDot={{ r: 5, strokeWidth: 0 }}
                  />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Month-by-month breakdown — reversed so newest is on top */}
          <div>
            <h3 className="text-sm font-semibold text-foreground mb-3">{t.msColMonth}</h3>
            <div className="space-y-3">
              {[...months].reverse().map((m) => (
                <MonthCard key={m.monthKey} m={m} t={t} />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
