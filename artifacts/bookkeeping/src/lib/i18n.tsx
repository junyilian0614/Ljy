import { createContext, useContext, useState, useCallback } from "react";

export type Lang = "en" | "zh";

const translations = {
  en: {
    // Nav / Header
    appName: "Spoiled Paws Manager",
    appSubtitle: "Smart Pet Business System",
    navDashboard: "Dashboard",
    navInventory: "Inventory",

    // Summary cards
    totalIncome: "Total Income",
    totalExpenses: "Total Expenses",
    profit: "Profit",
    records: "records",

    // Transaction form
    recordEntry: "Record Entry",
    type: "Type",
    expense: "Expense",
    income: "Income",
    amount: "Amount",
    date: "Date",
    pickDate: "Pick a date",
    description: "Description",
    descriptionPlaceholder: "e.g. Client invoice, Office supplies",
    category: "Category",
    categoryPlaceholder: "e.g. Software, Utilities",
    saveRecord: "Save Record",
    saving: "Saving...",
    transactionAdded: "Transaction added",
    transactionAddedDesc: "Your transaction has been recorded successfully.",
    transactionError: "Error",
    transactionErrorDesc: "Failed to add transaction. Please try again.",

    // Transaction list
    recentRecords: "Recent Records",
    noRecords: "No records found",
    noRecordsDesc: "Add your first transaction using the form to get started.",
    deleteRecord: "Delete record?",
    deleteRecordDesc: (type: string, amount: string) =>
      `This will permanently delete this ${type} record for ${amount}. This action cannot be undone.`,
    cancel: "Cancel",
    delete: "Delete",
    transactionDeleted: "Transaction deleted",
    transactionDeletedDesc: "The record has been permanently removed.",
    deleteError: "Error",
    deleteErrorDesc: "Failed to delete transaction. Please try again.",

    // Inventory page
    inventoryTitle: "Inventory",
    inventorySubtitle: "Manage your products and stock",
    addProduct: "Add Product",

    // Product list table headers
    colName: "Name",
    colSku: "SKU",
    colCostRmb: "Cost (RMB)",
    colCostNzd: "Cost (NZD)",
    colPriceNzd: "Price (NZD)",
    colStock: "Stock",
    colProfitUnit: "Profit/Unit",
    colMargin: "Margin",
    colActions: "Actions",
    noProducts: "No products found. Add one to get started.",
    editProduct: "Edit Product",
    recordSaleTitle: (name: string) => `Record Sale: ${name}`,
    deleteProductTitle: "Are you absolutely sure?",
    deleteProductDesc: (name: string) =>
      `This will permanently delete the product "${name}". This action cannot be undone.`,
    deleting: "Deleting...",
    productDeleted: "Product deleted",
    failedDeleteProduct: "Failed to delete product",

    // Product form
    nameLabel: "Name",
    skuLabel: "SKU",
    costRmbLabel: "Cost (RMB)",
    exchangeRateLabel: "Exchange Rate",
    sellingPriceLabel: "Selling Price (NZD)",
    initialStockLabel: "Initial Stock",
    costNzdLabel: "Cost (NZD)",
    profitUnitLabel: "Profit/Unit",
    marginLabel: "Margin",
    saveProduct: "Save Product",
    productUpdated: "Product updated",
    productCreated: "Product created",
    failedUpdateProduct: "Failed to update product",
    failedCreateProduct: "Failed to create product",

    // Sale form
    quantityLabel: "Quantity",
    availableStock: (n: number) => `Available stock: ${n}`,
    totalSaleAmount: "Total Sale Amount",
    recordSale: "Record Sale",
    recording: "Recording...",
    saleRecorded: "Sale recorded successfully",
    failedSale: "Failed to record sale",
    exceedsStock: "Exceeds available stock",

    // Pricing dialog
    pricingTitle: "Smart Pricing",
    pricingTargetMargin: "Target Profit Margin",
    pricingRecommended: "Recommended Price",
    pricingCurrentPrice: "Current Price",
    pricingDifference: "Difference",
    pricingFormula: "Formula",
    priceLabelLow: "Price Too Low",
    priceLabelGood: "Good Price",
    priceLabelHigh: "High Profit",

    // Export dialog
    exportTitle: "Export Data",
    exportWhatLabel: "What to export",
    exportScopeAll: "All Data",
    exportScopeProducts: "Products",
    exportScopeTransactions: "Transactions",
    exportFormatLabel: "File format",
    exportFormatExcel: "Excel",
    exportFormatCsv: "CSV",
    exportRows: "rows",
    exportDownload: "Download",
    exportDateRange: "Date Range (Transactions)",
    exportDateFrom: "From",
    exportDateTo: "To",
    exportPresetMonth: "This Month",
    exportPresetLastMonth: "Last Month",
    exportPresetYear: "This Year",
    exportPresetAll: "All Time",

    // Import dialog
    importTitle: "Import Data",
    importTypeLabel: "What to import",
    importDropLabel: "Drop file here or click to browse",
    importDropHint: "Supports .csv, .xlsx, .xls files",
    importTemplateHint: "First row must be column headers",
    importParseError: "Could not read file. Please check the format.",
    importRows: "rows",
    importMoreRows: "more rows not shown",
    importMapLabel: "Map your columns to the expected fields",
    importMapSelectPlaceholder: "— select column —",
    importBack: "Back",
    importPreview: "Preview",
    importPreviewLabel: "Preview of data to import",
    importPreviewOf: "of",
    importConfirm: "Import",
    importingLabel: "Importing records...",
    importDoneLabel: "records imported successfully",
    importDoneErrors: "rows failed and were skipped",
    importAgain: "Import Another File",
    importClose: "Done",
    importStep1: "Upload",
    importStep2: "Map",
    importStep3: "Preview",
    importStep4: "Import",

    // Import field labels
    importField_name: "Product Name",
    importField_sku: "SKU",
    importField_costRmb: "Cost (RMB)",
    importField_exchangeRate: "Exchange Rate",
    importField_sellingPrice: "Selling Price",
    importField_stockQuantity: "Stock Qty",
    importField_type: "Type (income/expense)",
    importField_amount: "Amount",
    importField_description: "Description",
    importField_category: "Category",
    importField_date: "Date",

    // Import/Export buttons
    btnImport: "Import",
    btnExport: "Export Data",
  },

  zh: {
    // Nav / Header
    appName: "娇宠管家",
    appSubtitle: "智能宠物商业系统",
    navDashboard: "仪表盘",
    navInventory: "库存",

    // Summary cards
    totalIncome: "总收入",
    totalExpenses: "总支出",
    profit: "利润",
    records: "条记录",

    // Transaction form
    recordEntry: "记录",
    type: "类型",
    expense: "支出",
    income: "收入",
    amount: "金额",
    date: "日期",
    pickDate: "选择日期",
    description: "描述",
    descriptionPlaceholder: "例：客户发票、办公用品",
    category: "分类",
    categoryPlaceholder: "例：软件、水电",
    saveRecord: "保存",
    saving: "保存中...",
    transactionAdded: "记录已添加",
    transactionAddedDesc: "交易记录已成功保存。",
    transactionError: "出错了",
    transactionErrorDesc: "添加交易失败，请重试。",

    // Transaction list
    recentRecords: "最近记录",
    noRecords: "暂无记录",
    noRecordsDesc: "使用左侧表单添加第一笔交易。",
    deleteRecord: "删除记录？",
    deleteRecordDesc: (type: string, amount: string) =>
      `此操作将永久删除该${type === "income" ? "收入" : "支出"}记录（${amount}），无法撤销。`,
    cancel: "取消",
    delete: "删除",
    transactionDeleted: "记录已删除",
    transactionDeletedDesc: "该记录已永久删除。",
    deleteError: "出错了",
    deleteErrorDesc: "删除交易失败，请重试。",

    // Inventory page
    inventoryTitle: "库存",
    inventorySubtitle: "管理您的产品和库存",
    addProduct: "添加产品",

    // Product list table headers
    colName: "名称",
    colSku: "SKU",
    colCostRmb: "成本（元）",
    colCostNzd: "成本（纽币）",
    colPriceNzd: "售价（纽币）",
    colStock: "库存",
    colProfitUnit: "单位利润",
    colMargin: "利润率",
    colActions: "操作",
    noProducts: "暂无产品，点击右上角添加。",
    editProduct: "编辑产品",
    recordSaleTitle: (name: string) => `记录销售：${name}`,
    deleteProductTitle: "确认删除？",
    deleteProductDesc: (name: string) =>
      `此操作将永久删除产品"${name}"，无法撤销。`,
    deleting: "删除中...",
    productDeleted: "产品已删除",
    failedDeleteProduct: "删除产品失败",

    // Product form
    nameLabel: "名称",
    skuLabel: "货号",
    costRmbLabel: "成本（元）",
    exchangeRateLabel: "汇率",
    sellingPriceLabel: "售价（纽币）",
    initialStockLabel: "初始库存",
    costNzdLabel: "成本（纽币）",
    profitUnitLabel: "单位利润",
    marginLabel: "利润率",
    saveProduct: "保存产品",
    productUpdated: "产品已更新",
    productCreated: "产品已创建",
    failedUpdateProduct: "更新产品失败",
    failedCreateProduct: "创建产品失败",

    // Sale form
    quantityLabel: "数量",
    availableStock: (n: number) => `可用库存：${n}`,
    totalSaleAmount: "总销售金额",
    recordSale: "记录销售",
    recording: "记录中...",
    saleRecorded: "销售记录成功",
    failedSale: "记录销售失败",
    exceedsStock: "超出可用库存",

    // Pricing dialog
    pricingTitle: "智能定价",
    pricingTargetMargin: "目标利润率",
    pricingRecommended: "建议售价",
    pricingCurrentPrice: "当前售价",
    pricingDifference: "差额",
    pricingFormula: "计算公式",
    priceLabelLow: "价格偏低",
    priceLabelGood: "价格合适",
    priceLabelHigh: "高利润",

    // Export dialog
    exportTitle: "导出数据",
    exportWhatLabel: "导出内容",
    exportScopeAll: "全部数据",
    exportScopeProducts: "产品",
    exportScopeTransactions: "交易记录",
    exportFormatLabel: "文件格式",
    exportFormatExcel: "Excel",
    exportFormatCsv: "CSV",
    exportRows: "条",
    exportDownload: "下载",
    exportDateRange: "日期范围（交易记录）",
    exportDateFrom: "开始日期",
    exportDateTo: "结束日期",
    exportPresetMonth: "本月",
    exportPresetLastMonth: "上月",
    exportPresetYear: "今年",
    exportPresetAll: "全部",

    // Import dialog
    importTitle: "导入数据",
    importTypeLabel: "导入类型",
    importDropLabel: "拖拽文件到此处或点击选择",
    importDropHint: "支持 .csv、.xlsx、.xls 格式",
    importTemplateHint: "第一行必须为列标题",
    importParseError: "无法读取文件，请检查格式。",
    importRows: "条",
    importMoreRows: "条未显示",
    importMapLabel: "将文件列映射到对应字段",
    importMapSelectPlaceholder: "— 选择列 —",
    importBack: "返回",
    importPreview: "预览",
    importPreviewLabel: "导入数据预览",
    importPreviewOf: "/",
    importConfirm: "导入",
    importingLabel: "正在导入...",
    importDoneLabel: "条记录导入成功",
    importDoneErrors: "条失败已跳过",
    importAgain: "再次导入",
    importClose: "完成",
    importStep1: "上传",
    importStep2: "映射",
    importStep3: "预览",
    importStep4: "导入",

    // Import field labels
    importField_name: "产品名称",
    importField_sku: "货号",
    importField_costRmb: "成本（元）",
    importField_exchangeRate: "汇率",
    importField_sellingPrice: "售价",
    importField_stockQuantity: "库存",
    importField_type: "类型（income/expense）",
    importField_amount: "金额",
    importField_description: "描述",
    importField_category: "分类",
    importField_date: "日期",

    // Import/Export buttons
    btnImport: "导入",
    btnExport: "导出数据",
  },
} as const;

export type Translations = typeof translations.en;

type LanguageContextValue = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: Translations;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

function getInitialLang(): Lang {
  try {
    const saved = localStorage.getItem("lang");
    if (saved === "en" || saved === "zh") return saved;
  } catch {}
  return "en";
}

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(getInitialLang);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    try {
      localStorage.setItem("lang", l);
    } catch {}
  }, []);

  return (
    <LanguageContext.Provider value={{ lang, setLang, t: translations[lang] as unknown as Translations }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}

export function useT() {
  return useLanguage().t;
}
