import { useState, useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetShippingSettings,
  useUpdateShippingSettings,
  getGetShippingSettingsQueryKey,
  getListProductsQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Truck, Save } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

export function ShippingSettingsPanel() {
  const t           = useT();
  const { toast }   = useToast();
  const queryClient = useQueryClient();

  const { data: settings } = useGetShippingSettings();
  const updateSettings     = useUpdateShippingSettings();

  const [totalCostNzd, setTotalCostNzd] = useState("");
  const [totalUnits,   setTotalUnits]   = useState("");
  const [dirty,        setDirty]        = useState(false);

  // Populate fields once settings load
  useEffect(() => {
    if (settings && !dirty) {
      setTotalCostNzd(settings.totalCostNzd > 0 ? String(settings.totalCostNzd) : "");
      setTotalUnits(settings.totalUnits > 0 ? String(settings.totalUnits) : "");
    }
  }, [settings, dirty]);

  const parsedCost  = parseFloat(totalCostNzd) || 0;
  const parsedUnits = parseInt(totalUnits, 10) || 0;
  const previewRate = parsedUnits > 0 ? Math.round((parsedCost / parsedUnits) * 100) / 100 : 0;
  const currentRate = settings?.shippingPerUnit ?? 0;

  const hasChanged = (() => {
    if (!settings) return false;
    return parsedCost !== settings.totalCostNzd || parsedUnits !== settings.totalUnits;
  })();

  const isValid = parsedCost >= 0 && parsedUnits >= 0;

  const handleSave = () => {
    updateSettings.mutate(
      { data: { totalCostNzd: parsedCost, totalUnits: parsedUnits } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getGetShippingSettingsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.shippingBatchAdded });
          setDirty(false);
        },
        onError: () => toast({ title: "Failed to save shipping settings", variant: "destructive" }),
      }
    );
  };

  return (
    <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
      {/* Header */}
      <div className="flex items-center gap-3 px-5 py-4 border-b bg-muted/30">
        <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center shrink-0">
          <Truck className="h-4 w-4 text-primary" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="font-semibold text-sm leading-tight">{t.shippingBatchTitle}</p>
          <p className="text-xs text-muted-foreground mt-0.5 leading-snug">{t.shippingBatchSubtitle}</p>
        </div>
        {/* Current rate pill */}
        <div className="shrink-0 text-right">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{t.shippingCurrentRate}</p>
          <p className="font-bold text-sm tabular-nums text-primary">
            NZ${currentRate.toFixed(2)}<span className="text-xs font-normal text-muted-foreground">/unit</span>
          </p>
        </div>
      </div>

      {/* Inputs */}
      <div className="p-5 space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{t.shippingTotalCost}</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none">$</span>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={totalCostNzd}
                onChange={(e) => { setTotalCostNzd(e.target.value); setDirty(true); }}
                className="pl-7"
                data-testid="input-shipping-cost"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1.5 block">{t.shippingTotalQty}</label>
            <Input
              type="number"
              step="1"
              min="0"
              placeholder="0"
              value={totalUnits}
              onChange={(e) => { setTotalUnits(e.target.value); setDirty(true); }}
              data-testid="input-shipping-qty"
            />
          </div>
        </div>

        {/* Formula display */}
        <div className="flex items-center justify-between gap-4 py-2 px-3 rounded-lg bg-muted/40 border border-border/40 text-sm">
          <span className="text-muted-foreground tabular-nums">
            NZ${parsedCost.toFixed(2)} ÷ {parsedUnits} units
          </span>
          <span className="text-muted-foreground">=</span>
          <span className={`font-bold tabular-nums text-base ${hasChanged ? "text-primary" : "text-foreground"}`}>
            NZ${previewRate.toFixed(2)}<span className="text-xs font-normal text-muted-foreground ml-1">/unit</span>
          </span>
          <Button
            onClick={handleSave}
            disabled={!isValid || !hasChanged || updateSettings.isPending}
            size="sm"
            className="gap-1.5 shrink-0"
            data-testid="btn-save-shipping"
          >
            <Save className="h-3.5 w-3.5" />
            {updateSettings.isPending ? "Saving…" : t.btnSave ?? "Save"}
          </Button>
        </div>

        {hasChanged && parsedCost === 0 && parsedUnits === 0 && (
          <p className="text-xs text-muted-foreground text-center">
            {t.shippingNoBatch}
          </p>
        )}
      </div>
    </div>
  );
}
