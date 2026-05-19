import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useListShippingBatches,
  useCreateShippingBatch,
  useUpdateShippingBatch,
  useDeleteShippingBatch,
  getListShippingBatchesQueryKey,
  getListProductsQueryKey,
  type ShippingBatch,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Truck, Plus, Pencil, Trash2, Check, X } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function r2(n: number) { return Math.round(n * 100) / 100; }

function formatMonth(m: string): string {
  if (!m || m.length < 7) return m;
  const [y, mo] = m.split("-");
  const date = new Date(parseInt(y), parseInt(mo) - 1);
  return date.toLocaleString("default", { month: "long", year: "numeric" });
}

// ─── Blank form state ────────────────────────────────────────────────────────

interface BatchForm {
  month: string;
  totalCostNzd: string;
  totalUnits: string;
  notes: string;
}

function blankForm(): BatchForm {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm   = String(now.getMonth() + 1).padStart(2, "0");
  return { month: `${yyyy}-${mm}`, totalCostNzd: "", totalUnits: "", notes: "" };
}

function fromBatch(b: ShippingBatch): BatchForm {
  return {
    month:        b.month,
    totalCostNzd: String(b.totalCostNzd),
    totalUnits:   String(b.totalUnits),
    notes:        b.notes ?? "",
  };
}

// ─── Inline batch form ────────────────────────────────────────────────────────

function BatchFormRow({
  initial,
  onSave,
  onCancel,
  isPending,
}: {
  initial: BatchForm;
  onSave: (f: BatchForm) => void;
  onCancel: () => void;
  isPending: boolean;
}) {
  const t   = useT();
  const [f, setF] = useState<BatchForm>(initial);
  const set = (k: keyof BatchForm) => (v: string) => setF((p) => ({ ...p, [k]: v }));

  const cost  = parseFloat(f.totalCostNzd) || 0;
  const units = parseInt(f.totalUnits, 10) || 0;
  const rate  = units > 0 ? r2(cost / units) : 0;
  const valid = f.month.length >= 7 && cost >= 0 && units >= 0;

  return (
    <div className="bg-muted/30 border border-border/50 rounded-xl p-4 space-y-3">
      {/* Row 1: month + cost + units */}
      <div className="grid grid-cols-3 gap-3">
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">{t.shippingBatchMonth}</label>
          <Input
            type="month"
            value={f.month}
            onChange={(e) => set("month")(e.target.value)}
            className="text-sm"
            data-testid="input-batch-month"
          />
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">{t.shippingTotalCost}</label>
          <div className="relative">
            <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground text-xs select-none">$</span>
            <Input
              type="number"
              step="0.01"
              min="0"
              placeholder="0.00"
              value={f.totalCostNzd}
              onChange={(e) => set("totalCostNzd")(e.target.value)}
              className="pl-6 text-sm"
              data-testid="input-batch-cost"
            />
          </div>
        </div>
        <div>
          <label className="text-xs font-medium text-muted-foreground mb-1 block">{t.shippingTotalQty}</label>
          <Input
            type="number"
            step="1"
            min="0"
            placeholder="0"
            value={f.totalUnits}
            onChange={(e) => set("totalUnits")(e.target.value)}
            className="text-sm"
            data-testid="input-batch-qty"
          />
        </div>
      </div>

      {/* Row 2: notes + rate preview + actions */}
      <div className="flex items-center gap-3">
        <Input
          placeholder={t.shippingNotes}
          value={f.notes}
          onChange={(e) => set("notes")(e.target.value)}
          className="text-sm flex-1"
          data-testid="input-batch-notes"
        />
        <div className="shrink-0 text-right min-w-[90px]">
          <p className="text-[10px] text-muted-foreground uppercase tracking-wide">{t.shippingCurrentRate}</p>
          <p className="font-bold text-sm tabular-nums text-primary">
            NZ${rate.toFixed(2)}<span className="text-[10px] font-normal text-muted-foreground">/unit</span>
          </p>
        </div>
        <div className="flex gap-1.5 shrink-0">
          <Button
            size="sm"
            onClick={() => onSave(f)}
            disabled={!valid || isPending}
            className="gap-1"
            data-testid="btn-save-batch"
          >
            <Check className="h-3.5 w-3.5" />
            {t.btnSave}
          </Button>
          <Button size="sm" variant="ghost" onClick={onCancel} disabled={isPending}>
            <X className="h-3.5 w-3.5" />
          </Button>
        </div>
      </div>
    </div>
  );
}

// ─── Main panel ───────────────────────────────────────────────────────────────

export function ShippingBatchPanel() {
  const t           = useT();
  const { toast }   = useToast();
  const queryClient = useQueryClient();

  const { data: batches = [] } = useListShippingBatches();
  const createBatch            = useCreateShippingBatch();
  const updateBatch            = useUpdateShippingBatch();
  const deleteBatch            = useDeleteShippingBatch();

  const [isAdding,  setIsAdding]  = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: getListShippingBatchesQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
  }

  function handleCreate(f: BatchForm) {
    createBatch.mutate(
      { data: { month: f.month, totalCostNzd: parseFloat(f.totalCostNzd) || 0, totalUnits: parseInt(f.totalUnits, 10) || 0, notes: f.notes } },
      {
        onSuccess: () => { invalidate(); setIsAdding(false); toast({ title: t.shippingBatchAdded }); },
        onError:   () => toast({ title: "Failed to save batch", variant: "destructive" }),
      }
    );
  }

  function handleUpdate(id: number, f: BatchForm) {
    updateBatch.mutate(
      { id, data: { month: f.month, totalCostNzd: parseFloat(f.totalCostNzd) || 0, totalUnits: parseInt(f.totalUnits, 10) || 0, notes: f.notes } },
      {
        onSuccess: () => { invalidate(); setEditingId(null); toast({ title: t.shippingBatchUpdated }); },
        onError:   () => toast({ title: "Failed to update batch", variant: "destructive" }),
      }
    );
  }

  function handleDelete(id: number) {
    deleteBatch.mutate(
      { id },
      {
        onSuccess: () => { invalidate(); toast({ title: t.shippingBatchDeleted }); },
        onError:   () => toast({ title: "Failed to delete batch", variant: "destructive" }),
      }
    );
  }

  const sorted = [...batches].sort((a, b) => b.month.localeCompare(a.month));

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
        {!isAdding && (
          <Button
            size="sm"
            variant="outline"
            className="gap-1.5 shrink-0"
            onClick={() => { setIsAdding(true); setEditingId(null); }}
            data-testid="btn-add-batch"
          >
            <Plus className="h-3.5 w-3.5" />
            {t.shippingAddBatch}
          </Button>
        )}
      </div>

      {/* Body */}
      <div className="p-5 space-y-3">
        {/* Add form */}
        {isAdding && (
          <BatchFormRow
            initial={blankForm()}
            onSave={handleCreate}
            onCancel={() => setIsAdding(false)}
            isPending={createBatch.isPending}
          />
        )}

        {/* Existing batches */}
        {sorted.length === 0 && !isAdding ? (
          <p className="text-sm text-muted-foreground text-center py-4">{t.shippingBatchEmpty}</p>
        ) : (
          <div className="space-y-2">
            {sorted.map((batch) =>
              editingId === batch.id ? (
                <BatchFormRow
                  key={batch.id}
                  initial={fromBatch(batch)}
                  onSave={(f) => handleUpdate(batch.id, f)}
                  onCancel={() => setEditingId(null)}
                  isPending={updateBatch.isPending}
                />
              ) : (
                <div
                  key={batch.id}
                  className="flex items-center gap-3 px-4 py-3 rounded-lg border border-border/40 bg-muted/10 hover:bg-muted/20 transition-colors"
                >
                  {/* Month */}
                  <div className="w-28 shrink-0">
                    <p className="font-medium text-sm">{formatMonth(batch.month)}</p>
                    <p className="text-[10px] text-muted-foreground tabular-nums">{batch.month}</p>
                  </div>

                  {/* Cost + units */}
                  <div className="flex-1 flex items-center gap-4 text-sm text-muted-foreground">
                    <span className="tabular-nums">NZ${batch.totalCostNzd.toFixed(2)}</span>
                    <span>÷</span>
                    <span className="tabular-nums">{batch.totalUnits} units</span>
                  </div>

                  {/* Rate */}
                  <div className="shrink-0 text-right">
                    <p className="font-bold tabular-nums text-sm text-primary">
                      NZ${batch.shippingPerUnit.toFixed(2)}<span className="text-xs font-normal text-muted-foreground">/unit</span>
                    </p>
                  </div>

                  {/* Notes */}
                  {batch.notes && (
                    <p className="text-xs text-muted-foreground italic max-w-[120px] truncate hidden md:block">{batch.notes}</p>
                  )}

                  {/* Actions */}
                  <div className="flex gap-1 shrink-0">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7"
                      onClick={() => { setEditingId(batch.id); setIsAdding(false); }}
                      data-testid={`btn-edit-batch-${batch.id}`}
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      onClick={() => handleDelete(batch.id)}
                      disabled={deleteBatch.isPending}
                      data-testid={`btn-delete-batch-${batch.id}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>
    </div>
  );
}
