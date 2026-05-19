import * as XLSX from "xlsx";
import type { Product, Transaction } from "@workspace/api-client-react";

// ─── EXPORT ──────────────────────────────────────────────────────────────────

function downloadBlob(content: string, filename: string, mime: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function productsToRows(products: Product[]) {
  return products.map((p) => ({
    Name: p.name,
    SKU: p.sku,
    "Cost (RMB)": p.costRmb,
    "Exchange Rate": p.exchangeRate,
    "Cost (NZD)": p.costNzd,
    "Selling Price (NZD)": p.sellingPrice,
    "Profit/Unit (NZD)": p.profitPerUnit,
    "Margin (%)": p.profitMargin,
    Stock: p.stockQuantity,
  }));
}

function transactionsToRows(transactions: Transaction[]) {
  return transactions.map((t) => ({
    Type: t.type,
    Amount: t.amount,
    Description: t.description,
    Category: t.category,
    Date: t.date,
  }));
}

export function exportToCSV(
  products: Product[],
  transactions: Transaction[],
  scope: "products" | "transactions" | "all"
) {
  const date = new Date().toISOString().split("T")[0];

  if (scope === "products" || scope === "all") {
    const ws = XLSX.utils.json_to_sheet(productsToRows(products));
    const csv = XLSX.utils.sheet_to_csv(ws);
    downloadBlob(csv, `products-${date}.csv`, "text/csv;charset=utf-8;");
  }

  if (scope === "transactions" || scope === "all") {
    const ws = XLSX.utils.json_to_sheet(transactionsToRows(transactions));
    const csv = XLSX.utils.sheet_to_csv(ws);
    downloadBlob(csv, `transactions-${date}.csv`, "text/csv;charset=utf-8;");
  }
}

export function exportToExcel(
  products: Product[],
  transactions: Transaction[],
  scope: "products" | "transactions" | "all"
) {
  const date = new Date().toISOString().split("T")[0];
  const wb = XLSX.utils.book_new();

  if (scope === "products" || scope === "all") {
    const ws = XLSX.utils.json_to_sheet(productsToRows(products));
    XLSX.utils.book_append_sheet(wb, ws, "Products");
  }

  if (scope === "transactions" || scope === "all") {
    const ws = XLSX.utils.json_to_sheet(transactionsToRows(transactions));
    XLSX.utils.book_append_sheet(wb, ws, "Transactions");
  }

  XLSX.writeFile(wb, `spoiledpaws-export-${date}.xlsx`);
}

// ─── IMPORT / PARSE ──────────────────────────────────────────────────────────

export interface ParsedFile {
  headers: string[];
  rows: Record<string, string>[];
}

export async function parseFile(file: File): Promise<ParsedFile> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: "array" });
  const sheetName = wb.SheetNames[0];
  const ws = wb.Sheets[sheetName];

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, {
    defval: "",
    raw: false,
  });

  if (rawRows.length === 0) return { headers: [], rows: [] };

  const headers = Object.keys(rawRows[0]);
  const rows = rawRows.map((r) =>
    Object.fromEntries(headers.map((h) => [h, String(r[h] ?? "")]))
  );

  return { headers, rows };
}

// ─── AUTO-DETECT COLUMN MAPPINGS ─────────────────────────────────────────────

const PRODUCT_ALIASES: Record<string, string[]> = {
  name: ["name", "product name", "product", "item", "名称", "产品名称", "商品名"],
  sku: ["sku", "code", "item code", "货号", "sku编号", "编号"],
  costRmb: ["cost rmb", "cost (rmb)", "rmb cost", "cost_rmb", "rmb", "成本", "成本(元)", "人民币成本"],
  exchangeRate: ["exchange rate", "rate", "exchange_rate", "汇率", "fx rate", "fx"],
  sellingPrice: ["selling price", "price", "price (nzd)", "sell price", "selling_price", "售价", "销售价格", "nzd price"],
  stockQuantity: ["stock", "quantity", "stock quantity", "qty", "stock_quantity", "库存", "数量", "库存数量"],
};

const TRANSACTION_ALIASES: Record<string, string[]> = {
  type: ["type", "income/expense", "transaction type", "类型", "交易类型"],
  amount: ["amount", "value", "金额", "数量", "price"],
  description: ["description", "desc", "note", "描述", "备注", "说明"],
  category: ["category", "cat", "分类", "类别"],
  date: ["date", "日期", "时间", "transaction date"],
};

function autoDetect(headers: string[], aliases: Record<string, string[]>): Record<string, string> {
  const mapping: Record<string, string> = {};
  for (const [field, aliasList] of Object.entries(aliases)) {
    const match = headers.find((h) =>
      aliasList.some((a) => h.toLowerCase().trim().includes(a.toLowerCase()))
    );
    mapping[field] = match ?? "";
  }
  return mapping;
}

export function autoDetectProductMapping(headers: string[]) {
  return autoDetect(headers, PRODUCT_ALIASES);
}

export function autoDetectTransactionMapping(headers: string[]) {
  return autoDetect(headers, TRANSACTION_ALIASES);
}

// ─── MAPPED ROW → DOMAIN OBJECT ──────────────────────────────────────────────

export interface MappedProduct {
  name: string;
  sku: string;
  costRmb: number;
  exchangeRate: number;
  sellingPrice: number;
  stockQuantity: number;
}

export interface MappedTransaction {
  type: "income" | "expense";
  amount: number;
  description: string;
  category: string;
  date: string;
}

export function mapRowToProduct(
  row: Record<string, string>,
  mapping: Record<string, string>
): MappedProduct {
  return {
    name: row[mapping.name] ?? "",
    sku: row[mapping.sku] ?? "",
    costRmb: parseFloat(row[mapping.costRmb]) || 0,
    exchangeRate: parseFloat(row[mapping.exchangeRate]) || 4.85,
    sellingPrice: parseFloat(row[mapping.sellingPrice]) || 0,
    stockQuantity: parseInt(row[mapping.stockQuantity], 10) || 0,
  };
}

export function mapRowToTransaction(
  row: Record<string, string>,
  mapping: Record<string, string>
): MappedTransaction {
  const rawType = (row[mapping.type] ?? "").toLowerCase().trim();
  const type: "income" | "expense" =
    rawType === "income" || rawType === "收入" ? "income" : "expense";
  const rawDate = row[mapping.date] ?? "";
  let date = rawDate;
  if (!date || date === "") date = new Date().toISOString().split("T")[0];
  return {
    type,
    amount: parseFloat(row[mapping.amount]) || 0,
    description: row[mapping.description] ?? "",
    category: row[mapping.category] ?? "Import",
    date,
  };
}
