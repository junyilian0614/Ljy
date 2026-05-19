import { pgTable, serial, text, numeric, integer, timestamp } from "drizzle-orm/pg-core";

export const transactionsTable = pgTable("transactions", {
  id: serial("id").primaryKey(),
  type: text("type").notNull(), // "income" | "expense"
  amount: numeric("amount", { precision: 12, scale: 2 }).notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  date: text("date").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  productId: integer("product_id"),
  quantity: integer("quantity"),
  receiptPath: text("receipt_path"), // object storage path, e.g. /objects/uploads/uuid
});

export type Transaction = typeof transactionsTable.$inferSelect;
