import { useState } from "react";
import type { Product } from "@workspace/api-client-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useT } from "@/lib/i18n";

interface PricingDialogProps {
  product: Product | null;
  onClose: () => void;
}

const TARGET_MARGINS = [0.4, 0.5, 0.6] as const;

function getLabel(
  currentPrice: number,
  recommendedPrice: number,
  t: ReturnType<typeof useT>
) {
  const ratio = currentPrice / recommendedPrice;
  if (ratio < 0.97) return { text: t.priceLabelLow, color: "text-expense bg-expense/10 border-expense/20" };
  if (ratio > 1.08) return { text: t.priceLabelHigh, color: "text-income bg-income/10 border-income/20" };
  return { text: t.priceLabelGood, color: "text-primary bg-primary/10 border-primary/20" };
}

export function PricingDialog({ product, onClose }: PricingDialogProps) {
  const t = useT();
  const [selectedMargin, setSelectedMargin] = useState<number>(0.5);

  if (!product) return null;

  const costNzd = product.costNzd;
  const currentPrice = product.sellingPrice;
  const recommendedPrice = costNzd / (1 - selectedMargin);
  const difference = currentPrice - recommendedPrice;
  const label = getLabel(currentPrice, recommendedPrice, t);

  return (
    <Dialog open={!!product} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-[420px]">
        <DialogHeader>
          <DialogTitle>{t.pricingTitle}: {product.name}</DialogTitle>
        </DialogHeader>

        <div className="space-y-5 pt-1">
          {/* Cost summary */}
          <div className="bg-muted/50 rounded-lg p-4 border text-sm space-y-1.5">
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t.costRmbLabel}</span>
              <span className="font-medium tabular-nums">¥{product.costRmb.toFixed(2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">{t.costNzdLabel}</span>
              <span className="font-medium tabular-nums">NZ${costNzd.toFixed(2)}</span>
            </div>
          </div>

          {/* Margin selector */}
          <div>
            <p className="text-sm font-medium mb-2">{t.pricingTargetMargin}</p>
            <div className="flex gap-2">
              {TARGET_MARGINS.map((m) => (
                <button
                  key={m}
                  onClick={() => setSelectedMargin(m)}
                  className={`flex-1 py-2.5 rounded-lg text-sm font-semibold border transition-all ${
                    selectedMargin === m
                      ? "bg-primary text-primary-foreground border-primary shadow-sm"
                      : "bg-card border-border text-muted-foreground hover:bg-muted"
                  }`}
                  data-testid={`btn-margin-${Math.round(m * 100)}`}
                >
                  {Math.round(m * 100)}%
                </button>
              ))}
            </div>
          </div>

          {/* Recommendation result */}
          <div className="rounded-xl border bg-card p-5 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-muted-foreground mb-1">{t.pricingRecommended}</p>
                <p className="text-3xl font-serif font-medium">
                  NZ${recommendedPrice.toFixed(2)}
                </p>
              </div>
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full border ${label.color}`}>
                {label.text}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="bg-muted/40 rounded-lg p-3 text-sm">
                <p className="text-xs text-muted-foreground mb-1">{t.pricingCurrentPrice}</p>
                <p className="font-semibold tabular-nums">NZ${currentPrice.toFixed(2)}</p>
              </div>
              <div className="bg-muted/40 rounded-lg p-3 text-sm">
                <p className="text-xs text-muted-foreground mb-1">{t.pricingDifference}</p>
                <p className={`font-semibold tabular-nums ${difference >= 0 ? "text-income" : "text-expense"}`}>
                  {difference >= 0 ? "+" : ""}NZ${difference.toFixed(2)}
                </p>
              </div>
            </div>

            <div className="text-xs text-muted-foreground pt-1 border-t border-border/40">
              {t.pricingFormula}: NZ${costNzd.toFixed(2)} ÷ (1 − {Math.round(selectedMargin * 100)}%) = NZ${recommendedPrice.toFixed(2)}
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
