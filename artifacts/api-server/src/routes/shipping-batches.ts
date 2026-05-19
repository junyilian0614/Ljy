import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, shippingBatchesTable } from "@workspace/db";
import {
  CreateShippingBatchBody,
  UpdateShippingBatchBody,
  UpdateShippingBatchParams,
  DeleteShippingBatchParams,
} from "@workspace/api-zod";

const router: IRouter = Router();

function r2(n: number) { return Math.round(n * 100) / 100; }

function toBatchResponse(row: typeof shippingBatchesTable.$inferSelect) {
  const totalCostNzd = parseFloat(row.totalCostNzd);
  const totalUnits   = row.totalUnits;
  return {
    id:              row.id,
    month:           row.month,
    totalCostNzd,
    totalUnits,
    notes:           row.notes ?? "",
    shippingPerUnit: totalUnits > 0 ? r2(totalCostNzd / totalUnits) : 0,
    createdAt:       row.createdAt.toISOString(),
  };
}

router.get("/shipping-batches", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(shippingBatchesTable)
    .orderBy(shippingBatchesTable.month);
  res.json(rows.map(toBatchResponse));
});

router.post("/shipping-batches", async (req, res): Promise<void> => {
  const parsed = CreateShippingBatchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: String(parsed.error) });
    return;
  }
  const { month, totalCostNzd, totalUnits, notes } = parsed.data;
  const [row] = await db
    .insert(shippingBatchesTable)
    .values({ month, totalCostNzd: String(totalCostNzd), totalUnits, notes: notes ?? "" })
    .returning();
  res.status(201).json(toBatchResponse(row));
});

router.put("/shipping-batches/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateShippingBatchParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: String(params.error) });
    return;
  }
  const parsed = UpdateShippingBatchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: String(parsed.error) });
    return;
  }
  const { month, totalCostNzd, totalUnits, notes } = parsed.data;
  const [row] = await db
    .update(shippingBatchesTable)
    .set({ month, totalCostNzd: String(totalCostNzd), totalUnits, notes: notes ?? "" })
    .where(eq(shippingBatchesTable.id, params.data.id))
    .returning();
  if (!row) {
    res.status(404).json({ error: "Batch not found" });
    return;
  }
  res.json(toBatchResponse(row));
});

router.delete("/shipping-batches/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteShippingBatchParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: String(params.error) });
    return;
  }
  const [deleted] = await db
    .delete(shippingBatchesTable)
    .where(eq(shippingBatchesTable.id, params.data.id))
    .returning();
  if (!deleted) {
    res.status(404).json({ error: "Batch not found" });
    return;
  }
  res.sendStatus(204);
});

export default router;
