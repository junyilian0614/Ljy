import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { useEffect, useRef, useState } from "react";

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
import { CalendarIcon, Loader2, Paperclip, X, ImageIcon } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Calendar } from "@/components/ui/calendar";
import { cn } from "@/lib/utils";
import { useT } from "@/lib/i18n";

// ─── Category definitions ─────────────────────────────────────────────────────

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
  receiptPath: z.string().nullable().optional(),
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

// ─── Receipt uploader ─────────────────────────────────────────────────────────

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

interface ReceiptUploaderProps {
  value: string | null | undefined;
  onChange: (path: string | null) => void;
}

function ReceiptUploader({ value, onChange }: ReceiptUploaderProps) {
  const t = useT();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const isImage = value && !value.endsWith(".pdf");

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_TYPES.includes(file.type)) {
      setUploadError("Unsupported file type");
      return;
    }

    setUploadError(null);
    setIsUploading(true);

    try {
      // Step 1: request presigned URL from our API
      const metaRes = await fetch("/api/storage/uploads/request-url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, size: file.size, contentType: file.type }),
      });
      if (!metaRes.ok) throw new Error("Failed to get upload URL");
      const { uploadURL, objectPath } = await metaRes.json() as { uploadURL: string; objectPath: string };

      // Step 2: upload directly to GCS via presigned URL
      const uploadRes = await fetch(uploadURL, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!uploadRes.ok) throw new Error("Upload failed");

      // Store the serving path
      onChange(objectPath);

      // Show local preview for images
      if (file.type.startsWith("image/")) {
        setPreviewUrl(URL.createObjectURL(file));
      } else {
        setPreviewUrl(null);
      }
    } catch {
      setUploadError(t.receiptError);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  function handleRemove() {
    onChange(null);
    setPreviewUrl(null);
    setUploadError(null);
  }

  if (value) {
    return (
      <div className="flex items-center gap-3 p-3 rounded-lg border border-border/60 bg-muted/20">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt="receipt preview"
            className="h-14 w-14 object-cover rounded-md border border-border/40 shrink-0"
          />
        ) : (
          <div className="h-14 w-14 flex items-center justify-center rounded-md border border-border/40 bg-muted shrink-0">
            <ImageIcon className="h-6 w-6 text-muted-foreground" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <p className="text-xs font-medium text-foreground truncate">
            {value.split("/").pop() ?? "receipt"}
          </p>
          <div className="flex gap-2 mt-1.5">
            <a
              href={`/api/storage${value}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[11px] text-primary underline underline-offset-2 hover:opacity-80"
            >
              {t.receiptView}
            </a>
            <span className="text-muted-foreground text-[11px]">·</span>
            <button
              type="button"
              onClick={handleRemove}
              className="text-[11px] text-destructive hover:opacity-80"
            >
              {t.receiptRemove}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div>
      <button
        type="button"
        onClick={() => fileInputRef.current?.click()}
        disabled={isUploading}
        className={cn(
          "w-full flex items-center justify-center gap-2 px-4 py-3 rounded-lg border-2 border-dashed text-sm transition-colors",
          "border-border/50 text-muted-foreground hover:border-primary/40 hover:text-primary hover:bg-primary/5",
          isUploading && "opacity-60 cursor-not-allowed"
        )}
      >
        {isUploading ? (
          <><Loader2 className="h-4 w-4 animate-spin" />{t.receiptUploading}</>
        ) : (
          <><Paperclip className="h-4 w-4" />{t.receiptUpload}</>
        )}
      </button>
      <p className="text-[11px] text-muted-foreground mt-1.5 text-center">{t.receiptOptional}</p>
      {uploadError && (
        <p className="text-[11px] text-destructive mt-1 text-center">{uploadError}</p>
      )}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,application/pdf"
        capture="environment"
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  );
}

// ─── Main component ───────────────────────────────────────────────────────────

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
      receiptPath: null,
    },
  });

  const txType = form.watch("type");

  useEffect(() => {
    form.setValue("category", "", { shouldValidate: false });
  }, [txType, form]);

  const options   = txType === "income" ? INCOME_CATEGORIES : EXPENSE_CATEGORIES;
  const groupLabel = txType === "income" ? t.income : t.expense;

  function onSubmit(values: z.infer<typeof formSchema>) {
    createTransaction.mutate(
      {
        data: {
          type:        values.type as TransactionInputType,
          amount:      values.amount,
          description: values.description,
          category:    values.category,
          date:        values.date.toISOString(),
          receiptPath: values.receiptPath ?? null,
        },
      },
      {
        onSuccess: () => {
          form.reset({ type: "expense", amount: undefined, description: "", category: "", date: new Date(), receiptPath: null });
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
                <Select key={txType} onValueChange={field.onChange} value={field.value || ""}>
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

          {/* ── Receipt upload ────────────────────────────────────── */}
          <FormField
            control={form.control}
            name="receiptPath"
            render={({ field }) => (
              <FormItem>
                <FormLabel>{t.receiptLabel}</FormLabel>
                <FormControl>
                  <ReceiptUploader
                    value={field.value}
                    onChange={field.onChange}
                  />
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
