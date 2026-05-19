import { pgTable, serial, numeric, integer, text, timestamp } from "drizzle-orm/pg-core";

export const shippingBatchesTable = pgTable("shipping_batches", {
  id: serial("id").primaryKey(),
  totalCostNzd: numeric("total_cost_nzd", { precision: 12, scale: 2 }).notNull(),
  totalQuantity: integer("total_quantity").notNull(),
  notes: text("notes").default(""),
  createdAt: timestamp("created_at").defaultNow().notNull(),
});

export type ShippingBatch = typeof shippingBatchesTable.$inferSelect;
