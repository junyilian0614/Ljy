import { useMemo } from "react";
import { useListProducts, useListTransactions, type Product } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/format";
import { TrendingUp, TrendingDown, AlertTriangle, Star, PackageX, Lightbulb } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/lib/i18n";
import {
  getSuggestion,
  getMedian,
  SUGGESTION_STYLES,
  type SuggestionKey,
} from "@/lib/suggestions";

// ─── helpers ─────────────────────────────────────────────────────────────────

function Badge({ variant }: { variant: "best" | "high" | "low" | "danger" }) {
  const t = useT();
  const styles = {
    best:   "bg-amber-100 text-amber-800 border border-amber-200",
    high:   "bg-emerald-100 text-emerald-800 border border-emerald-200",
    low:    "bg-orange-100 text-orange-800 border border-orange-200",
    danger: "bg-red-100 text-red-800 border border-red-200",
  };
  const labels = {
    best:   t.paBadgeBest,
    high:   t.paBadgeHighProfit,
    low:    t.paBadgeLowProfit,
    danger: t.paBadgeDanger,
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold ${styles[variant]}`}>
      {labels[variant]}
    </span>
  );
}

function SuggestionPill({ suggKey }: { suggKey: SuggestionKey }) {
  const t = useT();
  if (!suggKey) return null;
  const style = SUGGESTION_STYLES[suggKey];
  const labels: Record<SuggestionKey, string> = {
    scale: t.suggScale,
    increase_price: t.suggIncreasePrice,
    improve_marketing: t.suggImproveMarketing,
    consider_removing: t.suggConsiderRemoving,
  };
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${style.bg} ${style.text} ${style.border}`}
    >
      {labels[suggKey]}
    </span>
  );
}

function SuggestionDesc({ suggKey }: { suggKey: SuggestionKey }) {
  const t = useT();
  if (!suggKey) return null;
  const descs: Record<SuggestionKey, string> = {
    scale: t.suggScaleDesc,
    increase_price: t.suggIncreasePriceDesc,
    improve_marketing: t.suggImproveMarketingDesc,
    consider_removing: t.suggConsiderRemovingDesc,
  };
  return <span className="text-xs text-muted-foreground">{descs[suggKey]}</span>;
}

function MarginBar({ value }: { value: number }) {
  const pct = Math.min(Math.max(value, 0), 100);
  const color = pct >= 40 ? "bg-emerald-500" : pct >= 20 ? "bg-amber-400" : "bg-red-400";
  return (
    <div className="flex items-center gap-2 min-w-[80px]">
      <div className="flex-1 h-1.5 rounded-full bg-muted overflow-hidden">
        <div className={`h-full rounded-full ${color}`} style={{ width: `${pct}%` }} />
      </div>
      <span className="text-xs tabular-nums text-muted-foreground w-9 text-right">{pct.toFixed(0)}%</span>
    </div>
  );
}

function SectionCard({
  icon,
  title,
  subtitle,
  accent,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  accent: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-card border border-border/50 shadow-sm rounded-xl p-5 flex flex-col gap-4">
      <div className="flex items-start gap-3">
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${accent}`}>
          {icon}
        </div>
        <div>
          <h3 className="font-semibold text-sm text-foreground leading-tight">{title}</h3>
          {subtitle && <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {children}
    </div>
  );
}

function EmptyState({ message, sub }: { message: string; sub: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-6 text-center text-muted-foreground gap-1">
      <PackageX className="h-6 w-6 opacity-20 mb-1" />
      <p className="text-sm font-medium text-foreground">{message}</p>
      <p className="text-xs">{sub}</p>
    </div>
  );
}

function LoadingRows() {
  return (
    <div className="space-y-2">
      {[1, 2, 3].map((i) => (
        <div key={i} className="flex gap-3 py-1.5">
          <Skeleton className="h-4 w-4" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-20" />
        </div>
      ))}
    </div>
  );
}

// ─── page ────────────────────────────────────────────────────────────────────

export default function ProfitAnalysis() {
  const t = useT();
  const { data: products = [], isLoading: loadingProducts } = useListProducts();
  const { data: transactions = [], isLoading: loadingTx } = useListTransactions();
  const isLoading = loadingProducts || loadingTx;

  const unitsSoldMap = useMemo(() => {
    const map: Record<number, number> = {};
    for (const tx of transactions) {
      if (tx.productId != null && tx.quantity != null && tx.type === "income") {
        map[tx.productId] = (map[tx.productId] ?? 0) + tx.quantity;
      }
    }
    return map;
  }, [transactions]);

  const revenueMap = useMemo(() => {
    const map: Record<number, number> = {};
    for (const tx of transactions) {
      if (tx.productId != null && tx.type === "income") {
        map[tx.productId] = (map[tx.productId] ?? 0) + tx.amount;
      }
    }
    return map;
  }, [transactions]);

  const medianSales = useMemo(
    () => getMedian(products.map((p) => unitsSoldMap[p.id] ?? 0)),
    [products, unitsSoldMap]
  );

  const byMarginDesc = useMemo(
    () => [...products].sort((a, b) => b.profitMargin - a.profitMargin),
    [products]
  );

  const topProfit = useMemo(() => byMarginDesc.slice(0, 5), [byMarginDesc]);

  const bestSelling = useMemo(
    () =>
      [...products]
        .filter((p) => (unitsSoldMap[p.id] ?? 0) > 0)
        .sort((a, b) => (unitsSoldMap[b.id] ?? 0) - (unitsSoldMap[a.id] ?? 0))
        .slice(0, 5),
    [products, unitsSoldMap]
  );

  const lowProfit = useMemo(
    () =>
      [...products]
        .filter((p) => p.profitMargin < 20)
        .sort((a, b) => a.profitMargin - b.profitMargin)
        .slice(0, 5),
    [products]
  );

  const danger = useMemo(
    () =>
      [...products]
        .filter((p) => (unitsSoldMap[p.id] ?? 0) > 0 && p.profitMargin < 25)
        .sort(
          (a, b) =>
            (unitsSoldMap[b.id] ?? 0) - (unitsSoldMap[a.id] ?? 0) ||
            a.profitMargin - b.profitMargin
        )
        .slice(0, 5),
    [products, unitsSoldMap]
  );

  // All products with a suggestion, sorted by priority
  const PRIORITY: Record<SuggestionKey, number> = {
    consider_removing: 0,
    increase_price: 1,
    improve_marketing: 2,
    scale: 3,
  };

  const suggestions = useMemo(
    () =>
      products
        .map((p) => ({
          product: p,
          key: getSuggestion(p.profitMargin, unitsSoldMap[p.id] ?? 0, medianSales),
          unitsSold: unitsSoldMap[p.id] ?? 0,
        }))
        .filter((s): s is { product: Product; key: SuggestionKey; unitsSold: number } => s.key !== null)
        .sort((a, b) => (PRIORITY[a.key] ?? 99) - (PRIORITY[b.key] ?? 99)),
    [products, unitsSoldMap, medianSales]
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-serif font-medium tracking-tight">{t.profitAnalysisTitle}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t.profitAnalysisSubtitle}</p>
      </div>

      {/* ── Smart Suggestions (full width) ── */}
      <SectionCard
        icon={<Lightbulb className="h-4 w-4 text-yellow-600" />}
        title={t.suggSectionTitle}
        subtitle={t.suggSectionSubtitle}
        accent="bg-yellow-50"
      >
        {isLoading ? (
          <LoadingRows />
        ) : suggestions.length === 0 ? (
          <EmptyState message={t.paNoData} sub={t.paNoDataDesc} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {suggestions.map(({ product, key }) => (
              <div
                key={product.id}
                className="flex items-start gap-3 p-3 rounded-lg bg-muted/30 border border-border/30"
              >
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-foreground truncate">{product.name}</p>
                  <SuggestionDesc suggKey={key} />
                </div>
                <SuggestionPill suggKey={key} />
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {/* ── 2-column grid ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

        {/* Top Profit */}
        <SectionCard
          icon={<Star className="h-4 w-4 text-amber-600" />}
          title={t.paTopProfit}
          accent="bg-amber-50"
        >
          {isLoading ? (
            <LoadingRows />
          ) : topProfit.length === 0 ? (
            <EmptyState message={t.paNoData} sub={t.paNoDataDesc} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/40">
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-6">#</th>
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2">{t.paProduct}</th>
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-28">{t.paMargin}</th>
                  <th className="text-right text-xs font-medium text-muted-foreground pb-2">{t.paProfitUnit}</th>
                </tr>
              </thead>
              <tbody>
                {topProfit.map((p, i) => (
                  <tr key={p.id} className="border-b border-border/20 last:border-0">
                    <td className="py-2.5 text-xs text-muted-foreground">{i + 1}</td>
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-foreground truncate max-w-[110px]">{p.name}</span>
                        {i === 0 && <Badge variant="best" />}
                        {i > 0 && p.profitMargin >= 40 && <Badge variant="high" />}
                      </div>
                    </td>
                    <td className="py-2.5 pr-2"><MarginBar value={p.profitMargin} /></td>
                    <td className="py-2.5 text-right text-xs font-semibold text-income tabular-nums">
                      +{formatCurrency(p.profitPerUnit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>

        {/* Best Selling */}
        <SectionCard
          icon={<TrendingUp className="h-4 w-4 text-emerald-600" />}
          title={t.paBestSelling}
          accent="bg-emerald-50"
        >
          {isLoading ? (
            <LoadingRows />
          ) : bestSelling.length === 0 ? (
            <EmptyState message={t.paNoSalesData} sub={t.paNoDataDesc} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/40">
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-6">#</th>
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2">{t.paProduct}</th>
                  <th className="text-right text-xs font-medium text-muted-foreground pb-2">{t.paUnitsSold}</th>
                  <th className="text-right text-xs font-medium text-muted-foreground pb-2">{t.paRevenue}</th>
                </tr>
              </thead>
              <tbody>
                {bestSelling.map((p, i) => (
                  <tr key={p.id} className="border-b border-border/20 last:border-0">
                    <td className="py-2.5 text-xs text-muted-foreground">{i + 1}</td>
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-foreground truncate max-w-[110px]">{p.name}</span>
                        {i === 0 && <Badge variant="best" />}
                      </div>
                    </td>
                    <td className="py-2.5 text-right text-xs font-semibold tabular-nums">
                      {unitsSoldMap[p.id] ?? 0}
                    </td>
                    <td className="py-2.5 text-right text-xs font-semibold text-income tabular-nums">
                      {formatCurrency(revenueMap[p.id] ?? 0)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>

        {/* Low Profit */}
        <SectionCard
          icon={<TrendingDown className="h-4 w-4 text-orange-500" />}
          title={t.paLowProfit}
          accent="bg-orange-50"
        >
          {isLoading ? (
            <LoadingRows />
          ) : lowProfit.length === 0 ? (
            <EmptyState message={t.paAllGood} sub={t.paAllGoodDesc} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/40">
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-6">#</th>
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2">{t.paProduct}</th>
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-28">{t.paMargin}</th>
                  <th className="text-right text-xs font-medium text-muted-foreground pb-2">{t.paProfitUnit}</th>
                </tr>
              </thead>
              <tbody>
                {lowProfit.map((p, i) => (
                  <tr key={p.id} className="border-b border-border/20 last:border-0">
                    <td className="py-2.5 text-xs text-muted-foreground">{i + 1}</td>
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-foreground truncate max-w-[110px]">{p.name}</span>
                        <Badge variant="low" />
                      </div>
                    </td>
                    <td className="py-2.5 pr-2"><MarginBar value={p.profitMargin} /></td>
                    <td className="py-2.5 text-right text-xs font-semibold text-expense tabular-nums">
                      +{formatCurrency(p.profitPerUnit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>

        {/* Danger */}
        <SectionCard
          icon={<AlertTriangle className="h-4 w-4 text-red-500" />}
          title={t.paDanger}
          subtitle={t.paDangerDesc}
          accent="bg-red-50"
        >
          {isLoading ? (
            <LoadingRows />
          ) : danger.length === 0 ? (
            <EmptyState message={t.paAllGood} sub={t.paAllGoodDesc} />
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border/40">
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-6">#</th>
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2">{t.paProduct}</th>
                  <th className="text-right text-xs font-medium text-muted-foreground pb-2">{t.paUnitsSold}</th>
                  <th className="text-left text-xs font-medium text-muted-foreground pb-2 w-28 pl-3">{t.paMargin}</th>
                </tr>
              </thead>
              <tbody>
                {danger.map((p, i) => (
                  <tr key={p.id} className="border-b border-border/20 last:border-0">
                    <td className="py-2.5 text-xs text-muted-foreground">{i + 1}</td>
                    <td className="py-2.5 pr-2">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-medium text-foreground truncate max-w-[100px]">{p.name}</span>
                        <Badge variant="danger" />
                      </div>
                    </td>
                    <td className="py-2.5 text-right text-xs font-semibold tabular-nums">
                      {unitsSoldMap[p.id] ?? 0}
                    </td>
                    <td className="py-2.5 pl-3"><MarginBar value={p.profitMargin} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </SectionCard>

      </div>
    </div>
  );
}
