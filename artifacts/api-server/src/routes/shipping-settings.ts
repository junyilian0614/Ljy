import { Router, type IRouter } from "express";
import { eq } from "drizzle-orm";
import { db, shippingSettingsTable } from "@workspace/db";
import { UpdateShippingSettingsBody } from "@workspace/api-zod";

const router: IRouter = Router();

function r2(n: number) { return Math.round(n * 100) / 100; }

function toResponse(row: typeof shippingSettingsTable.$inferSelect) {
  const totalCostNzd = parseFloat(row.totalCostNzd);
  const totalUnits   = row.totalUnits;
  return {
    totalCostNzd,
    totalUnits,
    shippingPerUnit: totalUnits > 0 ? r2(totalCostNzd / totalUnits) : 0,
  };
}

const ROW_ID = 1;

async function ensureRow() {
  const [existing] = await db
    .select()
    .from(shippingSettingsTable)
    .where(eq(shippingSettingsTable.id, ROW_ID));
  if (existing) return existing;
  const [created] = await db
    .insert(shippingSettingsTable)
    .values({ id: ROW_ID, totalCostNzd: "0", totalUnits: 0 })
    .returning();
  return created;
}

router.get("/shipping-settings", async (_req, res): Promise<void> => {
  const row = await ensureRow();
  res.json(toResponse(row));
});

router.put("/shipping-settings", async (req, res): Promise<void> => {
  const parsed = UpdateShippingSettingsBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: String(parsed.error) });
    return;
  }
  const { totalCostNzd, totalUnits } = parsed.data;
  await ensureRow();
  const [row] = await db
    .update(shippingSettingsTable)
    .set({ totalCostNzd: String(totalCostNzd), totalUnits })
    .where(eq(shippingSettingsTable.id, ROW_ID))
    .returning();
  res.json(toResponse(row));
});

export async function getGlobalShippingPerUnit(): Promise<number> {
  const row = await ensureRow();
  const total = parseFloat(row.totalCostNzd);
  return row.totalUnits > 0 ? r2(total / row.totalUnits) : 0;
}

export default router;
