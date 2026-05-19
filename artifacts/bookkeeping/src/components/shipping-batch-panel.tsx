import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListShippingBatches,
  useCreateShippingBatch,
  useDeleteShippingBatch,
  getListShippingBatchesQueryKey,
  getListProductsQueryKey,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Truck, Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

export function ShippingBatchPanel() {
  const t            = useT();
  const { toast }    = useToast();
  const queryClient  = useQueryClient();

  const { data: batches = [] }    = useListShippingBatches();
  const createBatch               = useCreateShippingBatch();
  const deleteBatch               = useDeleteShippingBatch();

  const [totalCostNzd,  setTotalCostNzd]  = useState("");
  const [totalQuantity, setTotalQuantity] = useState("");
  const [notes,         setNotes]         = useState("");
  const [showHistory,   setShowHistory]   = useState(false);

  const latest          = batches[0] ?? null;
  const currentRate     = latest?.shippingPerUnit ?? 0;
  const previewRate     = (() => {
    const c = parseFloat(totalCostNzd);
    const q = parseInt(totalQuantity, 10);
    if (isNaN(c) || isNaN(q) || q <= 0) return null;
    return Math.round((c / q) * 100) / 100;
  })();

  const handleAdd = () => {
    const c = parseFloat(totalCostNzd);
    const q = parseInt(totalQuantity, 10);
    if (isNaN(c) || c < 0 || isNaN(q) || q < 1) return;

    createBatch.mutate(
      { data: { totalCostNzd: c, totalQuantity: q, notes: notes.trim() || "" } },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListShippingBatchesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.shippingBatchAdded });
          setTotalCostNzd("");
          setTotalQuantity("");
          setNotes("");
        },
        onError: () => toast({ title: "Failed to add batch", variant: "destructive" }),
      }
    );
  };

  const handleDelete = (id: number) => {
    deleteBatch.mutate(
      { id },
      {
        onSuccess: () => {
          queryClient.invalidateQueries({ queryKey: getListShippingBatchesQueryKey() });
          queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
          toast({ title: t.shippingBatchDeleted });
        },
        onError: () => toast({ title: "Failed to remove batch", variant: "destructive" }),
      }
    );
  };

  const isValid = (() => {
    const c = parseFloat(totalCostNzd);
    const q = parseInt(totalQuantity, 10);
    return !isNaN(c) && c >= 0 && !isNaN(q) && q >= 1;
  })();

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

      {/* Add form */}
      <div className="p-5 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">{t.shippingTotalCost}</label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm select-none">$</span>
              <Input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={totalCostNzd}
                onChange={(e) => setTotalCostNzd(e.target.value)}
                className="pl-7"
                data-testid="input-shipping-cost"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground mb-1 block">{t.shippingTotalQty}</label>
            <Input
              type="number"
              step="1"
              min="1"
              placeholder="0"
              value={totalQuantity}
              onChange={(e) => setTotalQuantity(e.target.value)}
              data-testid="input-shipping-qty"
            />
          </div>
        </div>

        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">{t.shippingNotes}</label>
          <Input
            placeholder="e.g. May shipment, 3 boxes"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            data-testid="input-shipping-notes"
          />
        </div>

        <div className="flex items-center justify-between gap-3 pt-1">
          {/* Live per-unit preview */}
          {previewRate !== null && (
            <p className="text-sm text-muted-foreground">
              → <span className="font-semibold text-foreground tabular-nums">NZ${previewRate.toFixed(2)}</span>
              <span className="text-xs"> /unit</span>
            </p>
          )}
          <Button
            onClick={handleAdd}
            disabled={!isValid || createBatch.isPending}
            className="gap-2 ml-auto"
            data-testid="btn-add-shipping-batch"
          >
            <Plus className="h-4 w-4" />
            {t.shippingAddBatch}
          </Button>
        </div>
      </div>

      {/* History toggle */}
      {batches.length > 0 && (
        <div className="border-t">
          <button
            onClick={() => setShowHistory((v) => !v)}
            className="w-full flex items-center justify-between px-5 py-3 text-xs font-medium text-muted-foreground hover:bg-muted/30 transition-colors"
          >
            <span>{t.shippingBatchHistory} ({batches.length})</span>
            {showHistory ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>

          {showHistory && (
            <div className="px-5 pb-4 space-y-2">
              {batches.map((batch, i) => (
                <div
                  key={batch.id}
                  className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm ${
                    i === 0 ? "bg-primary/5 border border-primary/20" : "bg-muted/40"
                  }`}
                >
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold tabular-nums">NZ${batch.totalCostNzd.toFixed(2)}</span>
                      <span className="text-muted-foreground">÷ {batch.totalQuantity} units</span>
                      <span className="font-medium text-primary tabular-nums">= NZ${batch.shippingPerUnit.toFixed(2)}/unit</span>
                      {i === 0 && (
                        <span className="text-[10px] font-semibold uppercase tracking-wide text-primary bg-primary/10 px-1.5 py-0.5 rounded">
                          {t.shippingCurrentRate}
                        </span>
                      )}
                    </div>
                    {batch.notes && (
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">{batch.notes}</p>
                    )}
                  </div>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-7 w-7 shrink-0 text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                    onClick={() => handleDelete(batch.id)}
                    disabled={deleteBatch.isPending}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
