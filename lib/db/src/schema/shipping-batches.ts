import { pgTable, serial, numeric, integer, text, timestamp } from "drizzle-orm/pg-core";

export const shippingBatchesTable = pgTable("shipping_batches", {
  id:           serial("id").primaryKey(),
  month:        text("month").notNull(),
  totalCostNzd: numeric("total_cost_nzd", { precision: 12, scale: 2 }).notNull(),
  totalUnits:   integer("total_quantity").notNull(),
  notes:        text("notes").default("").notNull(),
  createdAt:    timestamp("created_at").defaultNow().notNull(),
});

export type ShippingBatch = typeof shippingBatchesTable.$inferSelect;
