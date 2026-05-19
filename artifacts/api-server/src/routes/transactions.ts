import { Router, type IRouter } from "express";
import { desc, eq, sql } from "drizzle-orm";
import { db, transactionsTable } from "@workspace/db";
import {
  ListTransactionsResponse,
  CreateTransactionBody,
  DeleteTransactionParams,
  GetSummaryResponse,
} from "@workspace/api-zod";

const router: IRouter = Router();

router.get("/transactions", async (req, res): Promise<void> => {
  const rows = await db
    .select()
    .from(transactionsTable)
    .orderBy(desc(transactionsTable.createdAt));

  res.json(
    ListTransactionsResponse.parse(
      rows.map((r) => ({
        ...r,
        amount: parseFloat(r.amount),
        date: r.date,
        createdAt: r.createdAt.toISOString(),
        productId: r.productId ?? null,
        quantity: r.quantity ?? null,
        receiptPath: r.receiptPath ?? null,
      }))
    )
  );
});

router.post("/transactions", async (req, res): Promise<void> => {
  const parsed = CreateTransactionBody.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.message });
    return;
  }

  const { type, amount, description, category, date, productId, quantity, receiptPath } = parsed.data;

  const [row] = await db
    .insert(transactionsTable)
    .values({
      type,
      amount: String(amount),
      description,
      category,
      date,
      productId: productId ?? null,
      quantity: quantity ?? null,
      receiptPath: receiptPath ?? null,
    })
    .returning();

  res.status(201).json({
    id: row.id,
    type: row.type,
    amount: parseFloat(row.amount),
    description: row.description,
    category: row.category,
    date: row.date,
    createdAt: row.createdAt.toISOString(),
    productId: row.productId ?? null,
    quantity: row.quantity ?? null,
    receiptPath: row.receiptPath ?? null,
  });
});

router.delete("/transactions/:id", async (req, res): Promise<void> => {
  const raw = Array.isArray(req.params.id) ? req.params.id[0] : req.params.id;
  const params = DeleteTransactionParams.safeParse({ id: parseInt(raw, 10) });
  if (!params.success) {
    res.status(400).json({ error: params.error.message });
    return;
  }

  const [deleted] = await db
    .delete(transactionsTable)
    .where(eq(transactionsTable.id, params.data.id))
    .returning();

  if (!deleted) {
    res.status(404).json({ error: "Transaction not found" });
    return;
  }

  res.sendStatus(204);
});

router.get("/summary", async (req, res): Promise<void> => {
  const [result] = await db
    .select({
      totalIncome: sql<string>`COALESCE(SUM(CASE WHEN type = 'income' THEN amount::numeric ELSE 0 END), 0)`,
      totalExpenses: sql<string>`COALESCE(SUM(CASE WHEN type = 'expense' THEN amount::numeric ELSE 0 END), 0)`,
      transactionCount: sql<number>`COUNT(*)::int`,
    })
    .from(transactionsTable);

  const totalIncome = parseFloat(result.totalIncome);
  const totalExpenses = parseFloat(result.totalExpenses);

  res.json(
    GetSummaryResponse.parse({
      totalIncome,
      totalExpenses,
      profit: totalIncome - totalExpenses,
      transactionCount: result.transactionCount,
    })
  );
});

export default router;
