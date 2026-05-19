import { Router, type IRouter } from "express";
import { db, productsTable, transactionsTable } from "@workspace/db";

const router: IRouter = Router();

router.get("/backup", async (_req, res): Promise<void> => {
  const [products, transactions] = await Promise.all([
    db.select().from(productsTable),
    db.select().from(transactionsTable),
  ]);

  res.json({
    version: 1,
    exportedAt: new Date().toISOString(),
    products: products.map((p) => ({
      id: p.id,
      name: p.name,
      sku: p.sku,
      costRmb: p.costRmb,
      exchangeRate: p.exchangeRate,
      sellingPrice: p.sellingPrice,
      stockQuantity: p.stockQuantity,
    })),
    transactions: transactions.map((t) => ({
      id: t.id,
      type: t.type,
      amount: t.amount,
      description: t.description,
      category: t.category,
      date: t.date,
      productId: t.productId,
      quantity: t.quantity,
    })),
  });
});

router.post("/restore", async (req, res): Promise<void> => {
  const { products = [], transactions = [] } = req.body as {
    products: Array<{
      id?: number;
      name: string;
      sku?: string | null;
      costRmb: string | number;
      exchangeRate: string | number;
      sellingPrice: string | number;
      stockQuantity?: number;
    }>;
    transactions: Array<{
      type: string;
      amount: string | number;
      description?: string | null;
      category?: string | null;
      date: string;
      productId?: number | null;
      quantity?: number | null;
    }>;
  };

  // Delete in FK-safe order: transactions first, then products
  await db.delete(transactionsTable);
  await db.delete(productsTable);

  // Re-insert products one by one to capture new IDs for mapping
  const idMap: Record<number, number> = {};
  for (const p of products) {
    const [row] = await db
      .insert(productsTable)
      .values({
        name: p.name,
        sku: p.sku ?? "",
        costRmb: String(p.costRmb),
        exchangeRate: String(p.exchangeRate),
        sellingPrice: String(p.sellingPrice),
        stockQuantity: p.stockQuantity ?? 0,
      })
      .returning();
    if (p.id != null) idMap[p.id] = row.id;
  }

  if (transactions.length > 0) {
    await db.insert(transactionsTable).values(
      transactions.map((t) => ({
        type: t.type as "income" | "expense",
        amount: String(t.amount),
        description: t.description ?? "",
        category: t.category ?? "",
        date: t.date,
        productId: t.productId != null ? (idMap[t.productId] ?? undefined) : undefined,
        quantity: t.quantity ?? undefined,
      }))
    );
  }

  res.json({
    restored: true,
    products: products.length,
    transactions: transactions.length,
  });
});

router.delete("/clear-all", async (_req, res): Promise<void> => {
  await db.delete(transactionsTable);
  await db.delete(productsTable);
  res.json({ cleared: true });
});

export default router;
