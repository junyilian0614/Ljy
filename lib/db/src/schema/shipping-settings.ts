import { pgTable, integer, numeric, timestamp } from "drizzle-orm/pg-core";

export const shippingSettingsTable = pgTable("shipping_settings", {
  id:            integer("id").primaryKey().default(1),
  totalCostNzd:  numeric("total_cost_nzd", { precision: 12, scale: 2 }).notNull().default("0"),
  totalUnits:    integer("total_units").notNull().default(0),
  updatedAt:     timestamp("updated_at").defaultNow().notNull(),
});

export type ShippingSettings = typeof shippingSettingsTable.$inferSelect;
