export type SuggestionKey =
  | "scale"
  | "increase_price"
  | "improve_marketing"
  | "consider_removing";

export type Priority = "high" | "medium" | "low";

const HIGH_PROFIT_THRESHOLD = 35; // margin %
const LOW_PROFIT_THRESHOLD  = 25; // margin %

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
  const isHighSales  = unitsSold > medianSales;
  const isHighProfit = profitMargin >= HIGH_PROFIT_THRESHOLD;
  const isLowProfit  = profitMargin < LOW_PROFIT_THRESHOLD;
  const isLowSales   = !isHighSales;

  if (isHighSales  && isHighProfit) return "scale";
  if (isHighSales  && isLowProfit)  return "increase_price";
  if (isLowSales   && isHighProfit) return "improve_marketing";
  if (isLowSales   && isLowProfit)  return "consider_removing";
  return null;
}

// Priority mapping: high = urgent action needed, low = positive
export const SUGGESTION_PRIORITY: Record<SuggestionKey, Priority> = {
  consider_removing: "high",
  increase_price:    "high",
  improve_marketing: "medium",
  scale:             "low",
};

// Sort weight: higher number = shown first
export const PRIORITY_ORDER: Record<Priority, number> = {
  high:   3,
  medium: 2,
  low:    1,
};

export const PRIORITY_STYLES: Record<Priority, {
  icon:   string;
  badge:  string;
  dot:    string;
  label:  string;
  labelZh: string;
}> = {
  high: {
    icon:    "🔴",
    badge:   "bg-red-100 text-red-800 border-red-300",
    dot:     "bg-red-500",
    label:   "Urgent",
    labelZh: "紧急",
  },
  medium: {
    icon:    "🟠",
    badge:   "bg-orange-100 text-orange-800 border-orange-300",
    dot:     "bg-orange-500",
    label:   "Attention",
    labelZh: "需注意",
  },
  low: {
    icon:    "🟢",
    badge:   "bg-emerald-100 text-emerald-800 border-emerald-300",
    dot:     "bg-emerald-500",
    label:   "Good",
    labelZh: "良好",
  },
};

// Kept for any existing consumers (profit-analysis page etc.)
export const SUGGESTION_STYLES: Record<
  SuggestionKey,
  { bg: string; text: string; border: string }
> = {
  scale:             { bg: "bg-emerald-50",  text: "text-emerald-700",  border: "border-emerald-200"  },
  increase_price:    { bg: "bg-blue-50",      text: "text-blue-700",      border: "border-blue-200"    },
  improve_marketing: { bg: "bg-violet-50",    text: "text-violet-700",    border: "border-violet-200"  },
  consider_removing: { bg: "bg-red-50",       text: "text-red-700",       border: "border-red-200"     },
};
