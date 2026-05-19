import { pgTable, serial, text, numeric, integer, timestamp } from "drizzle-orm/pg-core";

export const productsTable = pgTable("products", {
  id:                   serial("id").primaryKey(),
  name:                 text("name").notNull(),
  sku:                  text("sku").notNull().unique(),
  costRmb:              numeric("cost_rmb", { precision: 12, scale: 2 }).notNull(),
  exchangeRate:         numeric("exchange_rate", { precision: 10, scale: 4 }).notNull(),
  chinaShipping:        numeric("china_shipping", { precision: 12, scale: 2 }).notNull().default("0"),
  internationalFreight: numeric("international_freight", { precision: 12, scale: 2 }).notNull().default("0"),
  packaging:            numeric("packaging", { precision: 12, scale: 2 }).notNull().default("0"),
  platformFee:          numeric("platform_fee", { precision: 12, scale: 2 }).notNull().default("0"),
  sellingPrice:         numeric("selling_price", { precision: 12, scale: 2 }).notNull(),
  stockQuantity:        integer("stock_quantity").notNull().default(0),
  batchMonth:           text("batch_month"),
  createdAt:            timestamp("created_at").defaultNow().notNull(),
});

export type Product = typeof productsTable.$inferSelect;
