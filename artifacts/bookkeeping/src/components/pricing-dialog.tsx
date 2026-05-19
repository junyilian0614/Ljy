import type { Product } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TrendingUp, TrendingDown, CheckCircle2, AlertTriangle } from "lucide-react";
import { useT } from "@/lib/i18n";

interface PricingDialogProps {
  product: Product | null;
  onClose: () => void;
}

const TARGET_MARGINS = [0.4, 0.5, 0.6] as const;

type MarginStatus = "low" | "good" | "over";

function getStatus(currentPrice: number, recommendedPrice: number): MarginStatus {
  const ratio = currentPrice / recommendedPrice;
  if (ratio < 0.97) return "low";
  if (ratio > 1.08) return "over";
  return "good";
}

const STATUS_STYLES: Record<MarginStatus, {
  card: string;
  badge: string;
  priceColor: string;
  icon: React.ReactNode;
  label: (t: ReturnType<typeof useT>) => string;
}> = {
  low: {
    card:       "border-destructive/50 bg-destructive/[0.04] ring-destructive/20",
    badge:      "bg-destructive/10 text-destructive border-destructive/30",
    priceColor: "text-destructive",
    icon:       <TrendingDown className="h-3.5 w-3.5 shrink-0" />,
    label:      (t) => t.priceLabelLow,
  },
  good: {
    card:       "border-income/50 bg-income/[0.04] ring-income/20",
    badge:      "bg-income/10 text-income border-income/30",
    priceColor: "text-income",
    icon:       <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />,
    label:      (t) => t.priceLabelGood,
  },
  over: {
    card:       "border-primary/40 bg-primary/[0.03] ring-primary/20",
    badge:      "bg-primary/10 text-primary border-primary/30",
    priceColor: "text-primary",
    icon:       <TrendingUp className="h-3.5 w-3.5 shrink-0" />,
    label:      (t) => t.priceLabelHigh,
  },
};

export function PricingDialog({ product, onClose }: PricingDialogProps) {
  const t = useT();

  if (!product) return null;

  const landedCost    = (product.totalLandedCost ?? product.costNzd) || 0;
  const currentPrice  = product.sellingPrice || 0;
  const currentProfit = currentPrice - landedCost;
  const currentMargin = currentPrice > 0
    ? ((currentPrice - landedCost) / currentPrice) * 100
    : 0;

  return (
    <Dialog open={!!product} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-primary" />
            {t.pricingTitle}: {product.name}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-5 pt-1">

          {/* ── Cost + current price summary ─────────────────────────── */}
          <div className="rounded-xl border border-border/50 bg-muted/30 p-4 text-sm space-y-2">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t.costRmbLabel}</span>
              <span className="font-medium tabular-nums">¥{product.costRmb.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t.pricingLandedCost}</span>
              <span className="font-medium tabular-nums">NZ${landedCost.toFixed(2)}</span>
            </div>
            <div className="border-t border-border/40 pt-2 mt-1 flex justify-between items-center">
              <span className="text-muted-foreground">{t.pricingCurrentPrice}</span>
              <div className="flex items-center gap-2">
                <span className="font-bold tabular-nums">NZ${currentPrice.toFixed(2)}</span>
                <span className={`text-xs font-semibold tabular-nums px-1.5 py-0.5 rounded-full ${
                  currentMargin < 0  ? "bg-destructive/10 text-destructive" :
                  currentMargin < 40 ? "bg-amber-100 text-amber-600"       :
                                       "bg-income/10 text-income"
                }`}>
                  {currentMargin.toFixed(1)}%
                </span>
              </div>
            </div>
          </div>

          {/* ── Three margin cards (all shown simultaneously) ───────── */}
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground mb-3">
              {t.pricingTargetMargin}
            </p>
            <div className="grid grid-cols-3 gap-3">
              {TARGET_MARGINS.map((margin) => {
                const recPrice  = landedCost > 0 ? landedCost / (1 - margin) : 0;
                const recProfit = recPrice - landedCost;
                const diff      = currentPrice - recPrice;
                const status    = getStatus(currentPrice, recPrice);
                const styles    = STATUS_STYLES[status];

                return (
                  <div
                    key={margin}
                    className={`rounded-xl border-2 p-3.5 transition-all ${styles.card}`}
                    data-testid={`pricing-card-${Math.round(margin * 100)}`}
                  >
                    {/* Target % pill */}
                    <div className="mb-3">
                      <span className="text-xs font-bold bg-muted text-muted-foreground px-2 py-0.5 rounded-full">
                        {Math.round(margin * 100)}% {t.pricingTargetLabel}
                      </span>
                    </div>

                    {/* Recommended price */}
                    <p className="text-[10px] text-muted-foreground mb-0.5 uppercase tracking-wide">
                      {t.pricingRecommended}
                    </p>
                    <p className={`text-xl font-serif font-bold tabular-nums leading-tight ${styles.priceColor}`}>
                      NZ${recPrice.toFixed(2)}
                    </p>

                    {/* Stats */}
                    <div className="mt-3 pt-2.5 border-t border-border/30 space-y-1.5">
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{t.pricingProfitUnit}</span>
                        <span className="font-semibold tabular-nums text-income">
                          NZ${recProfit.toFixed(2)}
                        </span>
                      </div>
                      <div className="flex justify-between text-xs">
                        <span className="text-muted-foreground">{t.pricingDifference}</span>
                        <span className={`font-semibold tabular-nums ${diff >= 0 ? "text-income" : "text-destructive"}`}>
                          {diff >= 0 ? "+" : ""}NZ${diff.toFixed(2)}
                        </span>
                      </div>
                    </div>

                    {/* Status badge */}
                    <div className={`mt-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold px-2 py-1.5 rounded-lg border ${styles.badge}`}>
                      {styles.icon}
                      {styles.label(t)}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* ── Current price visual position bar ───────────────────── */}
          <div className="rounded-xl border border-border/50 bg-muted/20 p-4 space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-muted-foreground">{t.pricingCurrentMargin}</span>
              <span className={`font-bold tabular-nums text-lg ${
                currentMargin < 0  ? "text-destructive" :
                currentMargin < 40 ? "text-amber-500"   :
                currentMargin < 55 ? "text-income"      : "text-primary"
              }`}>
                {currentMargin.toFixed(1)}%
              </span>
            </div>

            {/* Bar: spans 0–70% range */}
            <div className="relative h-2.5 rounded-full bg-muted">
              <div className="absolute inset-y-0 left-0 w-[57%] rounded-l-full bg-destructive/25" />
              <div className="absolute inset-y-0 left-[57%] w-[14%] bg-amber-300/50" />
              <div className="absolute inset-y-0 left-[71%] w-[15%] bg-income/40" />
              <div className="absolute inset-y-0 left-[86%] right-0 rounded-r-full bg-primary/30" />

              {/* Tick marks at 40 / 50 / 60 */}
              {[40, 50, 60].map((m) => (
                <div
                  key={m}
                  className="absolute top-1/2 -translate-y-1/2 w-0.5 h-4 bg-border rounded-full z-10"
                  style={{ left: `${(m / 70) * 100}%` }}
                />
              ))}

              {/* Current price dot */}
              <div
                className="absolute top-1/2 -translate-y-1/2 -translate-x-1/2 w-4 h-4 rounded-full border-2 border-white shadow-md z-20 transition-all"
                style={{
                  left: `${Math.min(Math.max((currentMargin / 70) * 100, 0), 100)}%`,
                  backgroundColor:
                    currentMargin < 40 ? "hsl(var(--destructive))" :
                    currentMargin < 55 ? "hsl(var(--color-income, 142 71% 45%))" : "hsl(var(--primary))",
                }}
              />
            </div>

            <div className="flex justify-between text-[10px] text-muted-foreground">
              <span>0%</span>
              <span>40%</span>
              <span>50%</span>
              <span>60%</span>
              <span>70%+</span>
            </div>

            {/* Actionable alert when price is too low */}
            {currentMargin < 40 && currentPrice > 0 && (
              <div className="flex items-start gap-2 bg-destructive/8 border border-destructive/25 rounded-lg px-3 py-2.5 text-xs text-destructive font-medium">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>
                  {t.pricingAdjust} NZ${Math.max(0, landedCost / 0.6 - currentPrice).toFixed(2)} {t.pricingTargetLabel} 40%
                </span>
              </div>
            )}

            <div className="text-xs text-muted-foreground border-t border-border/30 pt-2">
              {t.pricingProfitUnit}:{" "}
              <span className={`font-semibold tabular-nums ${currentProfit < 0 ? "text-destructive" : "text-income"}`}>
                {currentProfit < 0 ? "-" : ""}NZ${Math.abs(currentProfit).toFixed(2)}
              </span>
              <span className="mx-2 opacity-40">·</span>
              {t.pricingFormula}: NZ${landedCost.toFixed(2)} ÷ (1 − m)
            </div>
          </div>

        </div>
      </DialogContent>
    </Dialog>
  );
}
