import { useMemo, useState } from "react";
import * as XLSX from "xlsx";
import { useListTransactions, useListProducts } from "@workspace/api-client-react";
import { Calculator, Download, FileSpreadsheet, TrendingUp, TrendingDown, DollarSign } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { formatCurrency } from "@/lib/format";
import { useT } from "@/lib/i18n";

// ─── NZ Fiscal Year helpers ───────────────────────────────────────────────────

function currentNZFY(): number {
  const d = new Date();
  // FY year = year + 1 if on/after April, else year
  // e.g. May 2026 → FY2027 (Apr 2026 – Mar 2027)
  return d.getMonth() >= 3 ? d.getFullYear() + 1 : d.getFullYear();
}

function fyBounds(fyYear: number) {
  return {
    start: `${fyYear - 1}-04-01`,
    end:   `${fyYear}-03-31`,
  };
}

function fyLabel(fyYear: number, template: string): string {
  return template
    .replace("{year}", String(fyYear))
    .replace("{y1}", String(fyYear - 1))
    .replace("{y2}", String(fyYear));
}

// ─── Export helpers ───────────────────────────────────────────────────────────

function downloadBlob(content: string, filename: string) {
  const blob = new Blob(["\uFEFF" + content], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function SummaryCard({
  label,
  value,
  icon,
  color,
}: {
  label: string;
  value: number;
  icon: React.ReactNode;
  color: "green" | "red" | "blue";
}) {
  const colors = {
    green: "bg-emerald-50 border-emerald-200 text-emerald-700",
    red:   "bg-red-50 border-red-200 text-red-700",
    blue:  "bg-blue-50 border-blue-200 text-blue-700",
  };
  const valColors = {
    green: "text-emerald-700",
    red:   "text-red-700",
    blue:  value >= 0 ? "text-emerald-700" : "text-red-700",
  };
  return (
    <div className={`rounded-xl border p-4 flex items-center gap-4 ${colors[color]}`}>
      <div className="w-10 h-10 rounded-lg bg-white/60 flex items-center justify-center shrink-0">
        {icon}
      </div>
      <div>
        <p className="text-xs font-medium opacity-70 leading-tight">{label}</p>
        <p className={`text-xl font-bold tabular-nums leading-tight mt-0.5 ${valColors[color]}`}>
          {formatCurrency(value)}
        </p>
      </div>
    </div>
  );
}

function SectionCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm">
      <div className="px-5 py-3 border-b border-border/40 bg-muted/20">
        <h3 className="font-semibold text-sm text-foreground">{title}</h3>
      </div>
      <div className="divide-y divide-border/30">{children}</div>
    </div>
  );
}

function TableRow({
  label,
  sub,
  count,
  amount,
  isTotal = false,
}: {
  label: string;
  sub?: string;
  count?: number;
  amount: number;
  isTotal?: boolean;
}) {
  return (
    <div className={`flex items-center px-5 py-3 gap-3 ${isTotal ? "bg-muted/30 font-semibold" : ""}`}>
      <div className="flex-1 min-w-0">
        <p className={`text-sm truncate ${isTotal ? "font-bold" : "font-medium"}`}>{label}</p>
        {sub && <p className="text-xs text-muted-foreground truncate">{sub}</p>}
      </div>
      {count !== undefined && (
        <span className="text-xs text-muted-foreground tabular-nums shrink-0">{count}</span>
      )}
      <span className="text-sm font-semibold tabular-nums shrink-0">{formatCurrency(amount)}</span>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function TaxReport() {
  const t = useT();
  const { data: transactions = [], isLoading: loadingTx } = useListTransactions();
  const { data: products = [], isLoading: loadingProducts } = useListProducts();
  const isLoading = loadingTx || loadingProducts;

  // Available FY years: from 3 years back to current
  const currentFY = currentNZFY();
  const availableYears = useMemo(() => {
    const years: number[] = [];
    for (let y = currentFY; y >= currentFY - 4; y--) years.push(y);
    return years;
  }, [currentFY]);

  const [selectedFY, setSelectedFY] = useState<number>(currentFY);

  // Filter transactions to chosen FY
  const { start, end } = fyBounds(selectedFY);
  const fyTransactions = useMemo(
    () => transactions.filter((tx) => tx.date >= start && tx.date <= end),
    [transactions, start, end]
  );

  const incomeRows    = fyTransactions.filter((tx) => tx.type === "income");
  const expenseRows   = fyTransactions.filter((tx) => tx.type === "expense");

  const totalIncome   = incomeRows.reduce((s, tx) => s + tx.amount, 0);
  const totalExpenses = expenseRows.reduce((s, tx) => s + tx.amount, 0);
  const netProfit     = totalIncome - totalExpenses;

  // Group by category
  function groupByCategory(rows: typeof fyTransactions) {
    const map: Record<string, { count: number; total: number }> = {};
    for (const tx of rows) {
      const cat = tx.category?.trim() || "—";
      if (!map[cat]) map[cat] = { count: 0, total: 0 };
      map[cat].count++;
      map[cat].total += tx.amount;
    }
    return Object.entries(map).sort((a, b) => b[1].total - a[1].total);
  }

  const expensesByCategory = useMemo(() => groupByCategory(expenseRows), [expenseRows]);
  const incomeByCategory   = useMemo(() => groupByCategory(incomeRows),  [incomeRows]);

  // Product inventory cost
  const productCostRows = useMemo(
    () =>
      products
        .filter((p) => p.stockQuantity > 0)
        .map((p) => ({ ...p, totalCost: p.costNzd * p.stockQuantity }))
        .sort((a, b) => b.totalCost - a.totalCost),
    [products]
  );
  const totalInventoryCost = productCostRows.reduce((s, p) => s + p.totalCost, 0);

  const fyLabelStr = fyLabel(selectedFY, t.taxFYLabel);

  // ── Export ──────────────────────────────────────────────────────────────────

  function buildSummaryRows() {
    return [
      { Item: t.totalIncome,   "Amount (NZD)": totalIncome.toFixed(2) },
      { Item: t.totalExpenses, "Amount (NZD)": totalExpenses.toFixed(2) },
      { Item: t.taxNetProfit,  "Amount (NZD)": netProfit.toFixed(2) },
    ];
  }
  function buildExpCatRows() {
    return expensesByCategory.map(([cat, { count, total }]) => ({
      [t.taxCategory]:  cat,
      [t.taxCount]:     count,
      [t.taxAmount]:    total.toFixed(2),
    }));
  }
  function buildIncCatRows() {
    return incomeByCategory.map(([cat, { count, total }]) => ({
      [t.taxCategory]:  cat,
      [t.taxCount]:     count,
      [t.taxAmount]:    total.toFixed(2),
    }));
  }
  function buildProductRows() {
    return productCostRows.map((p) => ({
      [t.taxProduct]:   p.name,
      [t.taxCostNzd]:  p.costNzd.toFixed(2),
      [t.taxStock]:     p.stockQuantity,
      [t.taxStockValue]: p.totalCost.toFixed(2),
    }));
  }

  function exportCSV() {
    const slug = `FY${selectedFY}`;
    const date = new Date().toISOString().split("T")[0];

    // Summary
    const sumWs  = XLSX.utils.json_to_sheet(buildSummaryRows());
    downloadBlob(XLSX.utils.sheet_to_csv(sumWs), `${slug}-summary-${date}.csv`);
    // Expenses by category
    if (expensesByCategory.length) {
      const expWs = XLSX.utils.json_to_sheet(buildExpCatRows());
      downloadBlob(XLSX.utils.sheet_to_csv(expWs), `${slug}-expenses-by-category-${date}.csv`);
    }
    // Income by category
    if (incomeByCategory.length) {
      const incWs = XLSX.utils.json_to_sheet(buildIncCatRows());
      downloadBlob(XLSX.utils.sheet_to_csv(incWs), `${slug}-income-by-category-${date}.csv`);
    }
    // Product costs
    if (productCostRows.length) {
      const prdWs = XLSX.utils.json_to_sheet(buildProductRows());
      downloadBlob(XLSX.utils.sheet_to_csv(prdWs), `${slug}-inventory-cost-${date}.csv`);
    }
  }

  function exportExcel() {
    const slug = `FY${selectedFY}`;
    const date = new Date().toISOString().split("T")[0];
    const wb   = XLSX.utils.book_new();

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildSummaryRows()), "Summary");

    if (expensesByCategory.length)
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildExpCatRows()), "Expenses by Category");

    if (incomeByCategory.length)
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildIncCatRows()), "Income by Category");

    if (productCostRows.length)
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(buildProductRows()), "Inventory Cost");

    // All FY transactions
    const allRows = fyTransactions.map((tx) => ({
      Date: tx.date,
      Type: tx.type,
      Category: tx.category,
      Description: tx.description,
      "Amount (NZD)": tx.amount.toFixed(2),
    }));
    if (allRows.length)
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(allRows), "All Transactions");

    XLSX.writeFile(wb, `${slug}-tax-report-${date}.xlsx`);
  }

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <div className="space-y-6 max-w-3xl">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0 mt-0.5">
            <Calculator className="h-5 w-5 text-primary" />
          </div>
          <div>
            <h2 className="text-2xl font-serif font-medium tracking-tight">{t.taxTitle}</h2>
            <p className="text-sm text-muted-foreground mt-0.5">{t.taxSubtitle}</p>
          </div>
        </div>

        {/* Year selector + export */}
        <div className="flex items-center gap-2 flex-wrap">
          <select
            value={selectedFY}
            onChange={(e) => setSelectedFY(Number(e.target.value))}
            className="h-9 px-3 rounded-xl border border-border/60 bg-card text-sm font-medium focus:outline-none focus:ring-2 focus:ring-primary/30"
          >
            {availableYears.map((y) => (
              <option key={y} value={y}>{fyLabel(y, t.taxFYLabel)}</option>
            ))}
          </select>

          <Button
            variant="outline"
            size="sm"
            onClick={exportCSV}
            disabled={isLoading}
            className="gap-1.5 text-xs"
          >
            <Download className="h-3.5 w-3.5" />
            {t.taxExportCSV}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={exportExcel}
            disabled={isLoading}
            className="gap-1.5 text-xs"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            {t.taxExportExcel}
          </Button>
        </div>
      </div>

      {/* FY label */}
      <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">
        {fyLabelStr}
      </p>

      {/* Summary cards */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {[1, 2, 3].map((i) => <Skeleton key={i} className="h-20 rounded-xl" />)}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <SummaryCard
            label={t.totalIncome}
            value={totalIncome}
            icon={<TrendingUp className="h-5 w-5 text-emerald-600" />}
            color="green"
          />
          <SummaryCard
            label={t.totalExpenses}
            value={totalExpenses}
            icon={<TrendingDown className="h-5 w-5 text-red-500" />}
            color="red"
          />
          <SummaryCard
            label={t.taxNetProfit}
            value={netProfit}
            icon={<DollarSign className="h-5 w-5 text-blue-600" />}
            color="blue"
          />
        </div>
      )}

      {fyTransactions.length === 0 && !isLoading && (
        <p className="text-sm text-muted-foreground italic text-center py-6">{t.taxNoData}</p>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Expenses by category */}
        {expensesByCategory.length > 0 && (
          <SectionCard title={t.taxExpByCategory}>
            {expensesByCategory.map(([cat, { count, total }]) => (
              <TableRow key={cat} label={cat} count={count} amount={total} />
            ))}
            <TableRow label="Total" amount={totalExpenses} isTotal />
          </SectionCard>
        )}

        {/* Income by category */}
        {incomeByCategory.length > 0 && (
          <SectionCard title={t.taxIncByCategory}>
            {incomeByCategory.map(([cat, { count, total }]) => (
              <TableRow key={cat} label={cat} count={count} amount={total} />
            ))}
            <TableRow label="Total" amount={totalIncome} isTotal />
          </SectionCard>
        )}
      </div>

      {/* Product inventory cost */}
      {productCostRows.length > 0 && (
        <SectionCard title={`${t.taxProductCosts} — ${t.taxProductCostsDesc}`}>
          {productCostRows.map((p) => (
            <TableRow
              key={p.id}
              label={p.name}
              sub={`${formatCurrency(p.costNzd)} × ${p.stockQuantity} ${t.taxStock}`}
              amount={p.totalCost}
            />
          ))}
          <TableRow label={t.taxTotalStockValue} amount={totalInventoryCost} isTotal />
        </SectionCard>
      )}
    </div>
  );
}
