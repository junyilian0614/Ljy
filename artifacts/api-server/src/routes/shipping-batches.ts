import { Router, type IRouter } from "express";
import { eq, desc } from "drizzle-orm";
import { db, shippingBatchesTable } from "@workspace/db";
import { CreateShippingBatchBody, DeleteShippingBatchParams } from "@workspace/api-zod";

const router: IRouter = Router();

function r2(n: number) { return Math.round(n * 100) / 100; }

function toBatchResponse(row: typeof shippingBatchesTable.$inferSelect) {
  const totalCostNzd = parseFloat(row.totalCostNzd);
  const totalQuantity = row.totalQuantity;
  return {
    id: row.id,
    totalCostNzd,
    totalQuantity,
    shippingPerUnit: totalQuantity > 0 ? r2(totalCostNzd / totalQuantity) : 0,
    notes: row.notes ?? "",
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/shipping-batches", async (_req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(shippingBatchesTable)
    .orderBy(desc(shippingBatchesTable.createdAt));
  res.json(rows.map(toBatchResponse));
});

router.post("/shipping-batches", async (req, res): Promise<void> => {
  const parsed = CreateShippingBatchBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: String(parsed.error) });
    return;
  }
  const { totalCostNzd, totalQuantity, notes } = parsed.data;
  const [row] = await db
    .insert(shippingBatchesTable)
    .values({ totalCostNzd: String(totalCostNzd), totalQuantity, notes: notes ?? "" })
    .returning();
  res.status(201).json(toBatchResponse(row));
});

router.delete("/shipping-batches/:id", async (req, res): Promise<void> => {
  const parsed = DeleteShippingBatchParams.safeParse({ id: Number(req.params.id) });
  if (!parsed.success) { res.status(400).json({ error: "Invalid id" }); return; }
  const [deleted] = await db
    .delete(shippingBatchesTable)
    .where(eq(shippingBatchesTable.id, parsed.data.id))
    .returning();
  if (!deleted) { res.status(404).json({ error: "Batch not found" }); return; }
  res.sendStatus(204);
});

export async function getLatestShippingPerUnit(): Promise<number> {
  const [latest] = await db
    .select()
    .from(shippingBatchesTable)
    .orderBy(desc(shippingBatchesTable.createdAt))
    .limit(1);
  if (!latest) return 0;
  const total = parseFloat(latest.totalCostNzd);
  return latest.totalQuantity > 0 ? Math.round((total / latest.totalQuantity) * 100) / 100 : 0;
}

export default router;
