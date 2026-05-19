import { useMemo } from "react";
import { useListProducts, useListTransactions, type Product } from "@workspace/api-client-react";
import { formatCurrency } from "@/lib/format";
import {
  TrendingUp,
  TrendingDown,
  AlertTriangle,
  Star,
  PackageX,
  BarChart2,
  DollarSign,
} from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";
import { useT } from "@/lib/i18n";
import {
  getSuggestion,
  getMedian,
  SUGGESTION_STYLES,
  type SuggestionKey,
} from "@/lib/suggestions";

// ─── shared mini components ───────────────────────────────────────────────────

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
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold border ${style.bg} ${style.text} ${style.border}`}>
      {labels[suggKey]}
    </span>
  );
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

// ─── Business Suggestion group card ──────────────────────────────────────────

type GroupConfig = {
  key: SuggestionKey;
  header: string;      // bg colour for header strip
  border: string;      // border colour
  body: string;        // bg of body area
  chipBg: string;      // product name chip bg
  chipBorder: string;
  chipText: string;
  reasonText: string;  // colour of the reason line
  countBg: string;     // badge bg in header
  icon: React.ReactNode;
};

function SuggestionGroupCard({
  config,
  products,
  title,
  reason,
  emptyLabel,
  count,
}: {
  config: GroupConfig;
  products: Product[];
  title: string;
  reason: string;
  emptyLabel: string;
  count: number;
}) {
  const t = useT();
  return (
    <div className={`rounded-xl overflow-hidden border ${config.border} shadow-sm`}>
      {/* Coloured header */}
      <div className={`${config.header} px-5 py-4`}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5 text-white">
            {config.icon}
            <h3 className="font-bold text-base leading-tight">{title}</h3>
          </div>
          <span className={`${config.countBg} text-white text-sm font-bold px-2.5 py-0.5 rounded-full tabular-nums`}>
            {count} {t.paProducts}
          </span>
        </div>
      </div>

      {/* Body */}
      <div className={`${config.body} p-5 min-h-[120px]`}>
        {products.length === 0 ? (
          <p className={`text-sm ${config.reasonText} opacity-60 italic`}>{emptyLabel}</p>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-2">
              {products.map((p) => (
                <span
                  key={p.id}
                  className={`inline-flex items-center px-3 py-1 rounded-lg text-sm font-medium bg-white border ${config.chipBorder} ${config.chipText} shadow-sm`}
                >
                  {p.name}
                </span>
              ))}
            </div>
            <p className={`text-xs font-medium ${config.reasonText}`}>{reason}</p>
          </div>
        )}
      </div>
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

  // Group products by suggestion key
  const grouped = useMemo(() => {
    const groups: Record<SuggestionKey, Product[]> = {
      increase_price: [],
      improve_marketing: [],
      consider_removing: [],
      scale: [],
    };
    for (const p of products) {
      const key = getSuggestion(p.profitMargin, unitsSoldMap[p.id] ?? 0, medianSales);
      if (key) groups[key].push(p);
    }
    return groups;
  }, [products, unitsSoldMap, medianSales]);

  // For analysis sections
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

  const groupConfigs: Record<SuggestionKey, GroupConfig> = {
    increase_price: {
      key: "increase_price",
      header: "bg-blue-600",
      border: "border-blue-200",
      body: "bg-blue-50",
      chipBg: "bg-white",
      chipBorder: "border-blue-200",
      chipText: "text-blue-900",
      reasonText: "text-blue-700",
      countBg: "bg-blue-800",
      icon: <DollarSign className="h-5 w-5" />,
    },
    improve_marketing: {
      key: "improve_marketing",
      header: "bg-violet-600",
      border: "border-violet-200",
      body: "bg-violet-50",
      chipBg: "bg-white",
      chipBorder: "border-violet-200",
      chipText: "text-violet-900",
      reasonText: "text-violet-700",
      countBg: "bg-violet-800",
      icon: <BarChart2 className="h-5 w-5" />,
    },
    consider_removing: {
      key: "consider_removing",
      header: "bg-red-600",
      border: "border-red-200",
      body: "bg-red-50",
      chipBg: "bg-white",
      chipBorder: "border-red-200",
      chipText: "text-red-900",
      reasonText: "text-red-700",
      countBg: "bg-red-800",
      icon: <AlertTriangle className="h-5 w-5" />,
    },
    scale: {
      key: "scale",
      header: "bg-emerald-600",
      border: "border-emerald-200",
      body: "bg-emerald-50",
      chipBg: "bg-white",
      chipBorder: "border-emerald-200",
      chipText: "text-emerald-900",
      reasonText: "text-emerald-700",
      countBg: "bg-emerald-800",
      icon: <Star className="h-5 w-5" />,
    },
  };

  return (
    <div className="space-y-8">
      {/* Page header */}
      <div>
        <h2 className="text-2xl font-serif font-medium tracking-tight">{t.profitAnalysisTitle}</h2>
        <p className="text-sm text-muted-foreground mt-1">{t.profitAnalysisSubtitle}</p>
      </div>

      {/* ── Business Suggestions — 4 large grouped cards ── */}
      <section className="space-y-4">
        <div>
          <h3 className="text-lg font-semibold text-foreground">{t.suggSectionTitle}</h3>
          <p className="text-sm text-muted-foreground">{t.suggSectionSubtitle}</p>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="rounded-xl overflow-hidden border border-border">
                <Skeleton className="h-16 w-full rounded-none" />
                <div className="p-5 space-y-2">
                  <Skeleton className="h-8 w-3/4" />
                  <Skeleton className="h-4 w-full" />
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <SuggestionGroupCard
              config={groupConfigs.increase_price}
              products={grouped.increase_price}
              title={t.suggIncreasePrice}
              reason={t.suggIncreasePriceDesc}
              emptyLabel={t.paAllGood}
              count={grouped.increase_price.length}
            />
            <SuggestionGroupCard
              config={groupConfigs.improve_marketing}
              products={grouped.improve_marketing}
              title={t.suggImproveMarketing}
              reason={t.suggImproveMarketingDesc}
              emptyLabel={t.paAllGood}
              count={grouped.improve_marketing.length}
            />
            <SuggestionGroupCard
              config={groupConfigs.consider_removing}
              products={grouped.consider_removing}
              title={t.suggConsiderRemoving}
              reason={t.suggConsiderRemovingDesc}
              emptyLabel={t.paAllGood}
              count={grouped.consider_removing.length}
            />
            <SuggestionGroupCard
              config={groupConfigs.scale}
              products={grouped.scale}
              title={t.suggScale}
              reason={t.suggScaleDesc}
              emptyLabel={t.paAllGood}
              count={grouped.scale.length}
            />
          </div>
        )}
      </section>

      {/* ── Analysis cards (2-column grid) ── */}
      <section className="space-y-4">
        <h3 className="text-lg font-semibold text-foreground">{t.profitAnalysisSubtitle}</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">

          {/* Top Profit */}
          <SectionCard icon={<Star className="h-4 w-4 text-amber-600" />} title={t.paTopProfit} accent="bg-amber-50">
            {isLoading ? <LoadingRows /> : topProfit.length === 0 ? (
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
          <SectionCard icon={<TrendingUp className="h-4 w-4 text-emerald-600" />} title={t.paBestSelling} accent="bg-emerald-50">
            {isLoading ? <LoadingRows /> : bestSelling.length === 0 ? (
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
                      <td className="py-2.5 text-right text-xs font-semibold tabular-nums">{unitsSoldMap[p.id] ?? 0}</td>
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
          <SectionCard icon={<TrendingDown className="h-4 w-4 text-orange-500" />} title={t.paLowProfit} accent="bg-orange-50">
            {isLoading ? <LoadingRows /> : lowProfit.length === 0 ? (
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
          <SectionCard icon={<AlertTriangle className="h-4 w-4 text-red-500" />} title={t.paDanger} subtitle={t.paDangerDesc} accent="bg-red-50">
            {isLoading ? <LoadingRows /> : danger.length === 0 ? (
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
                      <td className="py-2.5 text-right text-xs font-semibold tabular-nums">{unitsSoldMap[p.id] ?? 0}</td>
                      <td className="py-2.5 pl-3"><MarginBar value={p.profitMargin} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </SectionCard>

        </div>
      </section>
    </div>
  );
}
