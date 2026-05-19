import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import {
  useCreateProduct,
  useUpdateProduct,
  useListShippingBatches,
  getListProductsQueryKey,
  type ShippingBatch,
} from "@workspace/api-client-react";
import type { Product } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";
import { TrendingUp, TrendingDown, Minus, Calculator, Tag, DollarSign, Lightbulb, Truck, AlertTriangle } from "lucide-react";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function r2(n: number) { return Math.round(n * 100) / 100; }

function currentYearMonth(): string {
  const now  = new Date();
  const yyyy = now.getFullYear();
  const mm   = String(now.getMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

function formatMonth(m: string): string {
  if (!m || m.length < 7) return m;
  const [y, mo] = m.split("-");
  const date = new Date(parseInt(y), parseInt(mo) - 1);
  return date.toLocaleString("default", { month: "long", year: "numeric" });
}

// ─── Schema ──────────────────────────────────────────────────────────────────

const productSchema = z.object({
  name:          z.string().min(1),
  sku:           z.string().min(1),
  costRmb:       z.coerce.number().min(0),
  exchangeRate:  z.coerce.number().min(0.0001),
  sellingPrice:  z.coerce.number().min(0),
  stockQuantity: z.coerce.number().int().min(0),
  batchMonth:    z.string().nullable().optional(),
});

type ProductFormValues = z.infer<typeof productSchema>;

interface ProductFormProps {
  product?: Product;
  onSuccess: () => void;
  onCancel: () => void;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function NzdInput({ field, testId }: { field: object; testId?: string }) {
  return (
    <div className="relative">
      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none">$</span>
      <Input type="number" step="0.01" min="0" className="pl-7" {...field} data-testid={testId} />
    </div>
  );
}

function SectionHeader({ icon, label, note }: { icon: React.ReactNode; label: string; note?: string }) {
  return (
    <div className="flex items-center gap-2 pb-2 border-b border-border/50">
      <span className="text-muted-foreground">{icon}</span>
      <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{label}</span>
      {note && <span className="ml-auto text-[10px] text-muted-foreground/60 italic">{note}</span>}
    </div>
  );
}

function CalcRow({
  label, value, dimmed, bold, topBorder, color, prefix = "NZ$",
}: {
  label: string; value: string; dimmed?: boolean; bold?: boolean;
  topBorder?: boolean; color?: string; prefix?: string;
}) {
  return (
    <div className={`flex items-center justify-between text-sm ${topBorder ? "pt-2 mt-1 border-t border-border/40" : ""}`}>
      <span className={dimmed ? "text-muted-foreground" : "text-foreground"}>{label}</span>
      <span className={`tabular-nums ${bold ? "font-semibold" : "font-medium"} ${color ?? (dimmed ? "text-muted-foreground" : "text-foreground")}`}>
        {prefix}{value}
      </span>
    </div>
  );
}

// ─── Purchase month select ────────────────────────────────────────────────────

function PurchaseMonthSelect({
  value, onChange, batches, noBatchLabel,
}: {
  value: string | null | undefined;
  onChange: (v: string | null) => void;
  batches: ShippingBatch[];
  noBatchLabel: string;
}) {
  const sorted = [...batches].sort((a, b) => b.month.localeCompare(a.month));
  return (
    <Select
      value={value ?? "none"}
      onValueChange={(v) => onChange(v === "none" ? null : v)}
    >
      <SelectTrigger data-testid="select-batch-month">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value="none">{noBatchLabel}</SelectItem>
        {sorted.map((b) => (
          <SelectItem key={b.month} value={b.month}>
            <span>{formatMonth(b.month)}</span>
            <span className="ml-2 text-muted-foreground text-xs tabular-nums">
              NZ${r2(b.shippingPerUnit).toFixed(2)}/unit
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

export function ProductForm({ product, onSuccess, onCancel }: ProductFormProps) {
  const { toast }     = useToast();
  const queryClient   = useQueryClient();
  const createProduct = useCreateProduct();
  const updateProduct = useUpdateProduct();
  const t             = useT();

  const { data: batches = [] } = useListShippingBatches();
  const batchMap = new Map(batches.map((b) => [b.month, r2(b.shippingPerUnit)]));

  const form = useForm<ProductFormValues>({
    resolver: zodResolver(productSchema),
    defaultValues: product
      ? {
          name: product.name, sku: product.sku,
          costRmb: product.costRmb, exchangeRate: product.exchangeRate,
          sellingPrice: product.sellingPrice, stockQuantity: product.stockQuantity,
          batchMonth: product.batchMonth ?? currentYearMonth(),
        }
      : {
          name: "", sku: "", costRmb: 0, exchangeRate: 4.85,
          sellingPrice: 0, stockQuantity: 0,
          batchMonth: currentYearMonth(),
        },
  });

  const costRmb      = form.watch("costRmb")     || 0;
  const exchangeRate = form.watch("exchangeRate") || 1;
  const sellingPrice = form.watch("sellingPrice") || 0;
  const batchMonth   = form.watch("batchMonth");

  const selectedBatch     = batches.find((b) => b.month === batchMonth);
  const batchExists       = batchMonth ? batchMap.has(batchMonth) : false;
  const showNoBatchWarn   = !!batchMonth && !batchExists;
  const shippingPerUnit   = batchMonth ? (batchMap.get(batchMonth) ?? 0) : 0;

  const costNzd         = exchangeRate > 0 ? costRmb / exchangeRate : 0;
  const totalLandedCost = costNzd + shippingPerUnit;
  const profitUnit      = sellingPrice - totalLandedCost;
  const margin          = sellingPrice > 0 ? (profitUnit / sellingPrice) * 100 : 0;

  type SuggLevel = "low" | "ok" | "good" | "great";
  const level: SuggLevel = margin < 30 ? "low" : margin < 40 ? "ok" : margin < 55 ? "good" : "great";

  const suggConfig: Record<SuggLevel, { label: string; bg: string; text: string; icon: React.ReactNode }> = {
    low:   { label: t.suggestionLow,   bg: "bg-destructive/8 border-destructive/30", text: "text-destructive", icon: <TrendingDown className="h-3.5 w-3.5" /> },
    ok:    { label: t.suggestionOk,    bg: "bg-amber-50 border-amber-200",            text: "text-amber-600",   icon: <Minus className="h-3.5 w-3.5" /> },
    good:  { label: t.suggestionGood,  bg: "bg-income/8 border-income/30",           text: "text-income",      icon: <TrendingUp className="h-3.5 w-3.5" /> },
    great: { label: t.suggestionGreat, bg: "bg-primary/8 border-primary/30",         text: "text-primary",     icon: <TrendingUp className="h-3.5 w-3.5" /> },
  };
  const sugg = suggConfig[level];

  const targets = [
    { pct: 40, price: totalLandedCost > 0 ? totalLandedCost / 0.6 : 0 },
    { pct: 50, price: totalLandedCost > 0 ? totalLandedCost / 0.5 : 0 },
    { pct: 60, price: totalLandedCost > 0 ? totalLandedCost / 0.4 : 0 },
  ];

  const onSubmit = (data: ProductFormValues) => {
    const payload = {
      name: data.name, sku: data.sku,
      costRmb: data.costRmb, exchangeRate: data.exchangeRate,
      sellingPrice: data.sellingPrice, stockQuantity: data.stockQuantity,
      batchMonth: data.batchMonth ?? null,
    };
    if (product) {
      updateProduct.mutate({ id: product.id, data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.productUpdated });
          onSuccess();
        },
        onError: () => toast({ title: t.failedUpdateProduct, variant: "destructive" }),
      });
    } else {
      createProduct.mutate({ data: payload }, {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.productCreated });
          onSuccess();
        },
        onError: () => toast({ title: t.failedCreateProduct, variant: "destructive" }),
      });
    }
  };

  const isPending = createProduct.isPending || updateProduct.isPending;

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)}>
        <div className="space-y-6 max-h-[68vh] overflow-y-auto px-1 pb-1">

          {/* ── Section 1: Product Info ───────────────────────────── */}
          <div className="space-y-3">
            <SectionHeader icon={<Tag className="h-3.5 w-3.5" />} label={t.sectionProductInfo} />
            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="name" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.nameLabel}</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g. Pet brush" {...field} data-testid="input-product-name" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="sku" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.skuLabel}</FormLabel>
                  <FormControl>
                    <Input placeholder="PB-001" {...field} data-testid="input-product-sku" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
          </div>

          {/* ── Section 2: Pricing ───────────────────────────────── */}
          <div className="space-y-3">
            <SectionHeader icon={<DollarSign className="h-3.5 w-3.5" />} label={t.sectionPricing} />
            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="costRmb" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.costRmbLabel}</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none">¥</span>
                      <Input type="number" step="0.01" min="0" className="pl-7" {...field} data-testid="input-product-costrmb" />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="exchangeRate" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.exchangeRateLabel}</FormLabel>
                  <FormControl>
                    <Input type="number" step="0.0001" {...field} data-testid="input-product-exchangerate" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <FormField control={form.control} name="sellingPrice" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.sellingPriceLabel}</FormLabel>
                  <FormControl>
                    <NzdInput field={field} testId="input-product-sellingprice" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
              <FormField control={form.control} name="stockQuantity" render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.initialStockLabel}</FormLabel>
                  <FormControl>
                    <Input type="number" step="1" min="0" {...field} data-testid="input-product-stock" />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )} />
            </div>
          </div>

          {/* ── Section 3: Purchase Month ─────────────────────────── */}
          <div className="space-y-3">
            <SectionHeader icon={<Truck className="h-3.5 w-3.5" />} label={t.productBatchMonth} />

            <FormField control={form.control} name="batchMonth" render={({ field }) => (
              <FormItem>
                <FormControl>
                  <PurchaseMonthSelect
                    value={field.value ?? null}
                    onChange={field.onChange}
                    batches={batches}
                    noBatchLabel={t.productNoBatch}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )} />

            {/* Matched batch info */}
            {selectedBatch && (
              <div className="flex items-center gap-2 px-3 py-2 rounded-lg bg-primary/5 border border-primary/20 text-xs text-primary">
                <Truck className="h-3.5 w-3.5 shrink-0" />
                <span className="font-medium">{formatMonth(selectedBatch.month)}</span>
                <span className="text-muted-foreground">—</span>
                <span className="tabular-nums font-semibold">NZ${r2(selectedBatch.shippingPerUnit).toFixed(2)}/unit</span>
                <span className="text-muted-foreground italic ml-auto">
                  NZ${selectedBatch.totalCostNzd.toFixed(2)} ÷ {selectedBatch.totalUnits} units
                </span>
              </div>
            )}

            {/* No batch warning */}
            {showNoBatchWarn && (
              <div className="flex items-start gap-2 px-3 py-2.5 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-700">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                <span>{t.productNoBatchWarning}</span>
              </div>
            )}
          </div>

          {/* ── Section 4: Auto Calculations ─────────────────────── */}
          <div className="space-y-3">
            <SectionHeader
              icon={<Calculator className="h-3.5 w-3.5" />}
              label={t.sectionAutoCalc}
              note={t.calcReadOnly}
            />
            <div className="rounded-xl border border-border/50 bg-muted/25 divide-y divide-border/30 overflow-hidden">
              <div className="px-4 py-3 space-y-2">
                <CalcRow label={t.costNzdLabel}         value={costNzd.toFixed(2)}        dimmed />
                <CalcRow
                  label={`${t.shippingPerUnitLabel} (${t.shippingFromBatch})`}
                  value={shippingPerUnit.toFixed(2)}
                  dimmed
                  color={shippingPerUnit > 0 ? undefined : "text-muted-foreground/50"}
                />
                <CalcRow label={t.totalLandedCostLabel} value={totalLandedCost.toFixed(2)} bold topBorder />
              </div>
              <div className="px-4 py-3 space-y-2">
                <CalcRow
                  label={t.profitUnitLabel}
                  value={`${profitUnit < 0 ? "-" : ""}${Math.abs(profitUnit).toFixed(2)}`}
                  bold
                  color={profitUnit < 0 ? "text-destructive" : "text-income"}
                />
                <CalcRow
                  label={t.marginLabel}
                  value={`${margin.toFixed(1)}%`}
                  bold prefix=""
                  color={margin < 0 ? "text-destructive" : margin < 30 ? "text-destructive" : margin < 40 ? "text-amber-500" : "text-income"}
                />
              </div>
            </div>
          </div>

          {/* ── Section 5: Suggestions ───────────────────────────── */}
          <div className="space-y-3">
            <SectionHeader icon={<Lightbulb className="h-3.5 w-3.5" />} label={t.sectionSuggestions} />
            {sellingPrice > 0 && (
              <div className={`flex items-center gap-2 px-3 py-2.5 rounded-lg border text-sm font-medium ${sugg.bg} ${sugg.text}`}>
                {sugg.icon}
                <span>{sugg.label}</span>
                {level === "low" && totalLandedCost > 0 && (
                  <span className="ml-auto text-xs font-normal">
                    {t.suggestionRaiseTo} NZ${(totalLandedCost / 0.6).toFixed(2)} {t.suggestionFor} 40% {t.suggestionMarginTarget}
                  </span>
                )}
              </div>
            )}
            {totalLandedCost > 0 && (
              <div className="grid grid-cols-3 gap-2">
                {targets.map(({ pct, price }) => {
                  const isMatch = Math.abs(margin - pct) < 3;
                  return (
                    <div
                      key={pct}
                      className={`rounded-lg border px-3 py-2.5 text-center transition-colors ${isMatch ? "border-primary/40 bg-primary/5" : "border-border/50 bg-muted/20"}`}
                    >
                      <p className={`text-[10px] font-semibold uppercase tracking-wide mb-1 ${isMatch ? "text-primary" : "text-muted-foreground"}`}>
                        {pct}% {t.suggestionMarginTarget}
                      </p>
                      <p className={`text-base font-serif font-semibold tabular-nums leading-tight ${isMatch ? "text-primary" : "text-foreground"}`}>
                        NZ${price.toFixed(2)}
                      </p>
                      <p className={`text-[10px] tabular-nums mt-0.5 ${isMatch ? "text-primary/70" : "text-muted-foreground"}`}>
                        +NZ${(price - totalLandedCost).toFixed(2)}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

        </div>

        {/* Footer */}
        <div className="flex justify-end gap-2 pt-4 mt-2 border-t border-border/40">
          <Button type="button" variant="outline" onClick={onCancel} disabled={isPending} data-testid="button-cancel-product">
            {t.cancel}
          </Button>
          <Button type="submit" disabled={isPending} data-testid="button-save-product">
            {isPending ? t.saving : t.saveProduct}
          </Button>
        </div>
      </form>
    </Form>
  );
}
