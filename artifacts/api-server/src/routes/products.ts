import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, productsTable, transactionsTable, shippingBatchesTable } from "@workspace/db";
import {
  CreateProductBody,
  UpdateProductParams,
  UpdateProductBody,
  DeleteProductParams,
  RecordSaleParams,
  RecordSaleBody,
} from "@workspace/api-zod";

const router: IRouter = Router();

function r2(n: number) { return Math.round(n * 100) / 100; }

// ─── Batch lookup ─────────────────────────────────────────────────────────────

async function buildBatchMap(): Promise<Map<string, number>> {
  const batches = await db.select().from(shippingBatchesTable);
  const map = new Map<string, number>();
  for (const b of batches) {
    const cost  = parseFloat(b.totalCostNzd);
    const units = b.totalUnits;
    map.set(b.month, units > 0 ? r2(cost / units) : 0);
  }
  return map;
}

// ─── Response builder ─────────────────────────────────────────────────────────

function toProductResponse(
  row: typeof productsTable.$inferSelect,
  batchMap: Map<string, number>,
) {
  const costRmb      = parseFloat(row.costRmb);
  const exchangeRate = parseFloat(row.exchangeRate);
  const sellingPrice = parseFloat(row.sellingPrice);

  const costNzd         = exchangeRate > 0 ? r2(costRmb / exchangeRate) : 0;
  const shippingPerUnit = row.batchMonth ? (batchMap.get(row.batchMonth) ?? 0) : 0;
  const totalLandedCost = r2(costNzd + shippingPerUnit);
  const profitPerUnit   = r2(sellingPrice - totalLandedCost);
  const profitMargin    = sellingPrice > 0 ? r2((profitPerUnit / sellingPrice) * 100) : 0;

  return {
    id:             row.id,
    name:           row.name,
    sku:            row.sku,
    costRmb,
    exchangeRate,
    costNzd,
    shippingPerUnit,
    totalLandedCost,
    sellingPrice,
    stockQuantity:  row.stockQuantity,
    profitPerUnit,
    profitMargin,
    batchMonth:     row.batchMonth ?? null,
    createdAt:      row.createdAt.toISOString(),
  };
}

// ─── Routes ───────────────────────────────────────────────────────────────────

router.get("/products", async (_req, res): Promise<void> => {
  const [rows, batchMap] = await Promise.all([
    db.select().from(productsTable).orderBy(productsTable.name),
    buildBatchMap(),
  ]);
  res.json(rows.map((r) => toProductResponse(r, batchMap)));
});

router.post("/products", async (req, res): Promise<void> => {
  const parsed = CreateProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: String(parsed.error) });
    return;
  }

  const { name, sku, costRmb, exchangeRate, sellingPrice, stockQuantity, batchMonth } = parsed.data;

  const [row] = await db
    .insert(productsTable)
    .values({
      name,
      sku,
      costRmb:              String(costRmb),
      exchangeRate:         String(exchangeRate),
      chinaShipping:        "0",
      internationalFreight: "0",
      packaging:            "0",
      platformFee:          "0",
      sellingPrice:         String(sellingPrice),
      stockQuantity,
      batchMonth:           batchMonth ?? null,
    })
    .returning();

  const batchMap = await buildBatchMap();
  res.status(201).json(toProductResponse(row, batchMap));
});

router.put("/products/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateProductParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: String(params.error) });
    return;
  }

  const parsed = UpdateProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: String(parsed.error) });
    return;
  }

  const { name, sku, costRmb, exchangeRate, sellingPrice, stockQuantity, batchMonth } = parsed.data;

  const [row] = await db
    .update(productsTable)
    .set({
      name,
      sku,
      costRmb:      String(costRmb),
      exchangeRate: String(exchangeRate),
      sellingPrice: String(sellingPrice),
      stockQuantity,
      batchMonth:   batchMonth ?? null,
    })
    .where(eq(productsTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  const batchMap = await buildBatchMap();
  res.json(toProductResponse(row, batchMap));
});

router.delete("/products/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteProductParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: String(params.error) });
    return;
  }

  const [deleted] = await db
    .delete(productsTable)
    .where(eq(productsTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.sendStatus(204);
});

router.post("/products/:id/sell", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = RecordSaleParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: String(params.error) });
    return;
  }

  const body = RecordSaleBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: String(body.error) });
    return;
  }

  const { quantity, date } = body.data;

  const [product] = await db
    .select()
    .from(productsTable)
    .where(eq(productsTable.id, params.data.id));

  if (!product) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  if (product.stockQuantity < quantity) {
    res.status(400).json({ error: `Insufficient stock. Available: ${product.stockQuantity}` });
    return;
  }

  const sellingPrice = parseFloat(product.sellingPrice);
  const saleAmount   = sellingPrice * quantity;

  const [updatedProduct] = await db
    .update(productsTable)
    .set({ stockQuantity: sql`${productsTable.stockQuantity} - ${quantity}` })
    .where(eq(productsTable.id, product.id))
    .returning();

  const [transaction] = await db
    .insert(transactionsTable)
    .values({
      type:        "income",
      amount:      String(saleAmount),
      description: `Sale: ${product.name} x${quantity}`,
      category:    "Sales",
      date,
      productId:   product.id,
      quantity,
    })
    .returning();

  const batchMap = await buildBatchMap();
  res.status(201).json({
    product: toProductResponse(updatedProduct, batchMap),
    transaction: {
      id:          transaction.id,
      type:        transaction.type,
      amount:      parseFloat(transaction.amount),
      description: transaction.description,
      category:    transaction.category,
      date:        transaction.date,
      createdAt:   transaction.createdAt.toISOString(),
      productId:   transaction.productId,
      quantity:    transaction.quantity,
    },
  });
});

export default router;
