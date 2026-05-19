import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useEffect } from "react";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useToast } from "@/hooks/use-toast";
import {
  useCreateTransaction,
  getListTransactionsQueryKey,
  getGetSummaryQueryKey,
  TransactionInputType,
} from "@workspace/api-client-react";
import { CalendarIcon, Loader2 } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

// ─── Category definitions ─────────────────────────────────────────────────────

// The stored value is always the English label so it reads cleanly in reports
// regardless of the UI language.
const INCOME_CATEGORIES = [
  "Product Sales",
  "Refund Received",
  "Other Income",
] as const;

const EXPENSE_CATEGORIES = [
  "Inventory Purchase",
  "Shipping / Freight",
  "Packaging",
  "Customs / Import Fees",
  "Advertising / Marketing",
  "Shopify Fees",
  "Payment Processing Fees",
  "Website / Software",
  "Domain / Hosting",
  "Utilities",
  "Storage / Warehouse",
  "Office Supplies",
  "Fuel / Transport",
  "Miscellaneous",
] as const;

type IncomeCategory  = typeof INCOME_CATEGORIES[number];
type ExpenseCategory = typeof EXPENSE_CATEGORIES[number];
type AnyCategory     = IncomeCategory | ExpenseCategory;

// ─── Schema ───────────────────────────────────────────────────────────────────

const formSchema = z.object({
  type:        z.enum(["income", "expense"] as const),
  amount:      z.coerce.number().positive("Amount must be greater than 0"),
  description: z.string().min(2).max(100),
  category:    z.string().min(1, "Please select a category"),
  date:        z.date({ required_error: "A date is required" }),
});

// ─── Category label map ───────────────────────────────────────────────────────

type CatKey =
  | "catProductSales" | "catRefundReceived" | "catOtherIncome"
  | "catInventoryPurchase" | "catShippingFreight" | "catPackaging"
  | "catCustomsImportFees" | "catAdvertisingMarketing" | "catShopifyFees"
  | "catPaymentProcessingFees" | "catWebsiteSoftware" | "catDomainHosting"
  | "catUtilities" | "catStorageWarehouse" | "catOfficeSupplies"
  | "catFuelTransport" | "catMiscellaneous";

const CATEGORY_KEY: Record<AnyCategory, CatKey> = {
  "Product Sales":            "catProductSales",
  "Refund Received":          "catRefundReceived",
  "Other Income":             "catOtherIncome",
  "Inventory Purchase":       "catInventoryPurchase",
  "Shipping / Freight":       "catShippingFreight",
  "Packaging":                "catPackaging",
  "Customs / Import Fees":    "catCustomsImportFees",
  "Advertising / Marketing":  "catAdvertisingMarketing",
  "Shopify Fees":             "catShopifyFees",
  "Payment Processing Fees":  "catPaymentProcessingFees",
  "Website / Software":       "catWebsiteSoftware",
  "Domain / Hosting":         "catDomainHosting",
  "Utilities":                "catUtilities",
  "Storage / Warehouse":      "catStorageWarehouse",
  "Office Supplies":          "catOfficeSupplies",
  "Fuel / Transport":         "catFuelTransport",
  "Miscellaneous":            "catMiscellaneous",
};

// ─── Component ────────────────────────────────────────────────────────────────

export function TransactionForm() {
  const { toast }         = useToast();
  const queryClient       = useQueryClient();
  const createTransaction = useCreateTransaction();
  const t                 = useT();

  const form = useForm<z.infer<typeof formSchema>>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      type:        "expense",
      amount:      undefined,
      description: "",
      category:    "",
      date:        new Date(),
    },
  });

  const txType = form.watch("type");

  // Reset category when type changes so an income category is never saved as expense
  useEffect(() => {
    form.setValue("category", "", { shouldValidate: false });
  }, [txType, form]);

  const incomeLabel  = t.income;
  const expenseLabel = t.expense;
  const groupLabel   = txType === "income" ? incomeLabel : expenseLabel;
  const options      = txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;

  function onSubmit(values: z.infer<typeof formSchema>) {
    createTransaction.mutate(
      {
        data: {
          type:        values.type as TransactionInputType,
          amount:      values.amount,
          description: values.description,
          category:    values.category,
          date:        values.date.toISOString(),
        },
      },
      {
        onSuccess: () => {
          form.reset({ type: "expense", amount: undefined, description: "", category: "", date: new Date() });
          toast({ title: t.transactionAdded, description: t.transactionAddedDesc });
          queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
          queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
        },
        onError: () => {
          toast({ title: t.transactionError, description: t.transactionErrorDesc, variant: "destructive" });
        },
      }
    );
  }

  return (
    <div className="bg-card border border-border/50 shadow-sm rounded-xl p-6">
      <h2 className="text-xl font-serif text-foreground mb-6">{t.recordEntry}</h2>

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">

          {/* ── Type ──────────────────────────────────────────────── */}
          <FormField
            control={form.control}
            name="type"
            render={({ field }) => (
              <FormItem className="space-y-3">
                <FormLabel>{t.type}</FormLabel>
                <FormControl>
                  <RadioGroup
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    className="flex flex-col space-y-1 sm:flex-row sm:space-y-0 sm:space-x-4"
                  >
                    <FormItem className="flex items-center space-x-3 space-y-0 border rounded-lg p-3 cursor-pointer hover:bg-muted/50 transition-colors w-full">
                      <FormControl><RadioGroupItem value="expense" /></FormControl>
                      <FormLabel className="font-normal cursor-pointer w-full text-sm">{t.expense}</FormLabel>
                    </FormItem>
                    <FormItem className="flex items-center space-x-3 space-y-0 border rounded-lg p-3 cursor-pointer hover:bg-muted/50 transition-colors w-full">
                      <FormControl><RadioGroupItem value="income" /></FormControl>
                      <FormLabel className="font-normal cursor-pointer w-full text-sm">{t.income}</FormLabel>
                    </FormItem>
                  </RadioGroup>
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* ── Amount + Date ─────────────────────────────────────── */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t.amount}</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <span className="absolute left-3 top-2.5 text-muted-foreground">$</span>
                      <Input
                        type="number" step="0.01" className="pl-7" placeholder="0.00"
                        {...field} value={field.value === 0 ? "" : field.value}
                      />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem className="flex flex-col justify-end">
                  <FormLabel className="mb-2">{t.date}</FormLabel>
                  <Popover>
                    <PopoverTrigger asChild>
                      <FormControl>
                        <Button
                          variant="outline"
                          className={cn("w-full pl-3 text-left font-normal bg-transparent", !field.value && "text-muted-foreground")}
                        >
                          {field.value ? format(field.value, "PPP") : <span>{t.pickDate}</span>}
                          <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                        </Button>
                      </FormControl>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value}
                        onSelect={field.onChange}
                        disabled={(date) => date > new Date() || date < new Date("1900-01-01")}
                        initialFocus
                      />
                    </PopoverContent>
                  </Popover>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>

          {/* ── Category dropdown ─────────────────────────────────── */}
          <FormField
            control={form.control}
            name="category"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.category}</FormLabel>
                <Select
                  key={txType}
                  onValueChange={field.onChange}
                  value={field.value || ""}
                >
                  <FormControl>
                    <SelectTrigger data-testid="select-category">
                      <SelectValue placeholder={t.categoryPlaceholder} />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel className="text-xs text-muted-foreground uppercase tracking-wider">
                        {groupLabel}
                      </SelectLabel>
                      {options.map((cat) => (
                        <SelectItem key={cat} value={cat}>
                          {t[CATEGORY_KEY[cat as AnyCategory]]}
                        </SelectItem>
                      ))}
                    </SelectGroup>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* ── Description ───────────────────────────────────────── */}
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.description}</FormLabel>
                <FormControl>
                  <Input placeholder={t.descriptionPlaceholder} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />

          {/* ── Submit ────────────────────────────────────────────── */}
          <Button type="submit" className="w-full h-11" disabled={createTransaction.isPending}>
            {createTransaction.isPending ? (
              <><Loader2 className="mr-2 h-4 w-4 animate-spin" />{t.saving}</>
            ) : (
              t.saveRecord
            )}
          </Button>
        </form>
      </Form>
    </div>
  );
}
