export type SuggestionKey =
  | "scale"
  | "increase_price"
  | "improve_marketing"
  | "consider_removing";

const HIGH_PROFIT_THRESHOLD = 35; // margin %
const LOW_PROFIT_THRESHOLD = 25;  // margin %

export function getMedian(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

export function getSuggestion(
  profitMargin: number,
  unitsSold: number,
  medianSales: number
): SuggestionKey | null {
  const isHighSales = unitsSold > medianSales;
  const isHighProfit = profitMargin >= HIGH_PROFIT_THRESHOLD;
  const isLowProfit = profitMargin < LOW_PROFIT_THRESHOLD;
  const isLowSales = !isHighSales;

  if (isHighSales && isHighProfit) return "scale";
  if (isHighSales && isLowProfit) return "increase_price";
  if (isLowSales && isHighProfit) return "improve_marketing";
  if (isLowSales && isLowProfit) return "consider_removing";
  return null;
}

export const SUGGESTION_STYLES: Record<
  SuggestionKey,
  { bg: string; text: string; border: string }
> = {
  scale: {
    bg: "bg-emerald-50",
    text: "text-emerald-700",
    border: "border-emerald-200",
  },
  increase_price: {
    bg: "bg-blue-50",
    text: "text-blue-700",
    border: "border-blue-200",
  },
  improve_marketing: {
    bg: "bg-violet-50",
    text: "text-violet-700",
    border: "border-violet-200",
  },
  consider_removing: {
    bg: "bg-red-50",
    text: "text-red-700",
    border: "border-red-200",
  },
};
