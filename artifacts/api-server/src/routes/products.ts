import { Router, type IRouter } from "express";
import { eq, sql } from "drizzle-orm";
import { db, productsTable, transactionsTable } from "@workspace/db";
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

function toProductResponse(row: typeof productsTable.$inferSelect) {
  const costRmb            = parseFloat(row.costRmb);
  const exchangeRate       = parseFloat(row.exchangeRate);
  const sellingPrice       = parseFloat(row.sellingPrice);
  const chinaShipping      = parseFloat(row.chinaShipping ?? "0");
  const internationalFreight = parseFloat(row.internationalFreight ?? "0");
  const packaging          = parseFloat(row.packaging ?? "0");
  const platformFee        = parseFloat(row.platformFee ?? "0");

  const costNzd        = exchangeRate > 0 ? costRmb / exchangeRate : 0;
  const totalLandedCost = costNzd + chinaShipping + internationalFreight + packaging + platformFee;
  const profitPerUnit  = sellingPrice - totalLandedCost;
  const profitMargin   = sellingPrice > 0 ? (profitPerUnit / sellingPrice) * 100 : 0;

  return {
    id: row.id,
    name: row.name,
    sku: row.sku,
    costRmb,
    exchangeRate,
    costNzd:              r2(costNzd),
    chinaShipping:        r2(chinaShipping),
    internationalFreight: r2(internationalFreight),
    packaging:            r2(packaging),
    platformFee:          r2(platformFee),
    totalLandedCost:      r2(totalLandedCost),
    sellingPrice,
    stockQuantity: row.stockQuantity,
    profitPerUnit:  r2(profitPerUnit),
    profitMargin:   r2(profitMargin),
    createdAt: row.createdAt.toISOString(),
  };
}

router.get("/products", async (_req, res): Promise<void> => {
  const rows = await db.select().from(productsTable).orderBy(productsTable.name);
  res.json(rows.map(toProductResponse));
});

router.post("/products", async (req, res): Promise<void> => {
  const parsed = CreateProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { name, sku, costRmb, exchangeRate, chinaShipping, internationalFreight, packaging, platformFee, sellingPrice, stockQuantity } = parsed.data;

  const [row] = await db
    .insert(productsTable)
    .values({
      name,
      sku,
      costRmb:              String(costRmb),
      exchangeRate:         String(exchangeRate),
      chinaShipping:        String(chinaShipping ?? 0),
      internationalFreight: String(internationalFreight ?? 0),
      packaging:            String(packaging ?? 0),
      platformFee:          String(platformFee ?? 0),
      sellingPrice:         String(sellingPrice),
      stockQuantity,
    })
    .returning();

  res.status(201).json(toProductResponse(row));
});

router.put("/products/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = UpdateProductParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const parsed = UpdateProductBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { name, sku, costRmb, exchangeRate, chinaShipping, internationalFreight, packaging, platformFee, sellingPrice, stockQuantity } = parsed.data;

  const [row] = await db
    .update(productsTable)
    .set({
      name,
      sku,
      costRmb:              String(costRmb),
      exchangeRate:         String(exchangeRate),
      chinaShipping:        String(chinaShipping ?? 0),
      internationalFreight: String(internationalFreight ?? 0),
      packaging:            String(packaging ?? 0),
      platformFee:          String(platformFee ?? 0),
      sellingPrice:         String(sellingPrice),
      stockQuantity,
    })
    .where(eq(productsTable.id, params.data.id))
    .returning();

  if (!row) {
    res.status(404).json({ error: "Product not found" });
    return;
  }

  res.json(toProductResponse(row));
});

router.delete("/products/:id", async (req, res): Promise<void> => {
  const rawId = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteProductParams.safeParse({ id: parseInt(rawId, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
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
    res.status(400).json({ error: params.error.message });
    return;
  }

  const body = RecordSaleBody.safeParse(req.body);
  if (!body.success) {
    res.status(400).json({ error: body.error.message });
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
  const saleAmount = sellingPrice * quantity;

  const [updatedProduct] = await db
    .update(productsTable)
    .set({ stockQuantity: sql`${productsTable.stockQuantity} - ${quantity}` })
    .where(eq(productsTable.id, product.id))
    .returning();

  const [transaction] = await db
    .insert(transactionsTable)
    .values({
      type: "income",
      amount: String(saleAmount),
      description: `Sale: ${product.name} x${quantity}`,
      category: "Sales",
      date,
      productId: product.id,
      quantity,
    })
    .returning();

  res.status(201).json({
    product: toProductResponse(updatedProduct),
    transaction: {
      id: transaction.id,
      type: transaction.type,
      amount: parseFloat(transaction.amount),
      description: transaction.description,
      category: transaction.category,
      date: transaction.date,
      createdAt: transaction.createdAt.toISOString(),
      productId: transaction.productId,
      quantity: transaction.quantity,
    },
  });
});

export default router;
