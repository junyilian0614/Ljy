import { useState, useRef } from "react";
import { ShieldCheck, Download, Upload, Trash2, AlertTriangle, CheckCircle2, Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useToast } from "@/hooks/use-toast";
import { useT } from "@/lib/i18n";
import { useQueryClient } from "@tanstack/react-query";
import {
  getListProductsQueryKey,
  getListTransactionsQueryKey,
  getGetSummaryQueryKey,
} from "@workspace/api-client-react";
import { format } from "date-fns";

const LAST_BACKUP_KEY = "spoiledpaws_last_backup";

function getLastBackup(): string | null {
  return localStorage.getItem(LAST_BACKUP_KEY);
}
function setLastBackup() {
  localStorage.setItem(LAST_BACKUP_KEY, new Date().toISOString());
}

function SectionCard({
  icon,
  title,
  desc,
  accentClass,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  desc: string;
  accentClass: string;
  children: React.ReactNode;
}) {
  return (
    <div className="bg-card border border-border/50 rounded-xl overflow-hidden shadow-sm">
      <div className={`px-6 py-4 border-b border-border/40 flex items-start gap-3 ${accentClass}`}>
        <div className="mt-0.5 shrink-0">{icon}</div>
        <div>
          <h3 className="font-semibold text-foreground">{title}</h3>
          <p className="text-sm text-muted-foreground mt-0.5">{desc}</p>
        </div>
      </div>
      <div className="px-6 py-5">{children}</div>
    </div>
  );
}

export default function DataSafety() {
  const t = useT();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [lastBackup, setLastBackupState] = useState<string | null>(getLastBackup);
  const [exportLoading, setExportLoading] = useState(false);
  const [importLoading, setImportLoading] = useState(false);
  const [clearLoading, setClearLoading] = useState(false);

  const [pendingRestoreData, setPendingRestoreData] = useState<unknown>(null);
  const [pendingFileName, setPendingFileName] = useState<string>("");
  const [showRestoreConfirm, setShowRestoreConfirm] = useState(false);
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [clearConfirmText, setClearConfirmText] = useState("");

  function invalidateAll() {
    queryClient.invalidateQueries({ queryKey: getListProductsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getListTransactionsQueryKey() });
    queryClient.invalidateQueries({ queryKey: getGetSummaryQueryKey() });
  }

  // ── Export ────────────────────────────────────────────────────────────────
  async function handleExport() {
    setExportLoading(true);
    try {
      const res = await fetch("/api/backup");
      if (!res.ok) throw new Error("Export failed");
      const data = await res.json();

      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const dateStr = format(new Date(), "yyyy-MM-dd");
      a.href = url;
      a.download = `spoiledpaws-backup-${dateStr}.json`;
      a.click();
      URL.revokeObjectURL(url);

      setLastBackup();
      setLastBackupState(new Date().toISOString());
      toast({ title: t.dsExportBtn, description: `${data.products.length} ${t.dsProducts}, ${data.transactions.length} ${t.dsTransactions}` });
    } catch {
      toast({ title: "Export failed", variant: "destructive" });
    } finally {
      setExportLoading(false);
    }
  }

  // ── File picked → parse and show confirm ─────────────────────────────────
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (!Array.isArray(parsed.products) || !Array.isArray(parsed.transactions)) {
          throw new Error("Invalid format");
        }
        setPendingRestoreData(parsed);
        setPendingFileName(file.name);
        setShowRestoreConfirm(true);
      } catch {
        toast({ title: t.dsImportError, variant: "destructive" });
      }
    };
    reader.readAsText(file);
    // Reset input so the same file can be picked again
    e.target.value = "";
  }

  // ── Restore ───────────────────────────────────────────────────────────────
  async function handleRestore() {
    if (!pendingRestoreData) return;
    setImportLoading(true);
    setShowRestoreConfirm(false);
    try {
      const res = await fetch("/api/restore", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(pendingRestoreData),
      });
      if (!res.ok) throw new Error("Restore failed");
      const result = await res.json() as { products: number; transactions: number };
      invalidateAll();
      toast({
        title: t.dsImportSuccess,
        description: `${result.products} ${t.dsProducts}, ${result.transactions} ${t.dsTransactions}`,
      });
    } catch {
      toast({ title: t.dsImportError, variant: "destructive" });
    } finally {
      setImportLoading(false);
      setPendingRestoreData(null);
      setPendingFileName("");
    }
  }

  // ── Clear all ─────────────────────────────────────────────────────────────
  async function handleClearAll() {
    setClearLoading(true);
    setShowClearConfirm(false);
    setClearConfirmText("");
    try {
      const res = await fetch("/api/clear-all", { method: "DELETE" });
      if (!res.ok) throw new Error("Clear failed");
      invalidateAll();
      toast({ title: t.dsClearSuccess });
    } catch {
      toast({ title: t.dsClearError, variant: "destructive" });
    } finally {
      setClearLoading(false);
    }
  }

  return (
    <div className="space-y-8 max-w-2xl">
      {/* Page header */}
      <div className="flex items-start gap-3">
        <div className="w-10 h-10 rounded-xl bg-primary/15 flex items-center justify-center shrink-0 mt-0.5">
          <ShieldCheck className="h-5 w-5 text-primary" />
        </div>
        <div>
          <h2 className="text-2xl font-serif font-medium tracking-tight">{t.dsTitle}</h2>
          <p className="text-sm text-muted-foreground mt-0.5">{t.dsSubtitle}</p>
        </div>
      </div>

      {/* ── Export ── */}
      <SectionCard
        icon={<Download className="h-5 w-5 text-emerald-600" />}
        title={t.dsExportTitle}
        desc={t.dsExportDesc}
        accentClass="bg-emerald-50/60"
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="h-4 w-4 shrink-0" />
            {lastBackup ? (
              <span>
                {t.dsLastBackup}: <span className="font-medium text-foreground">{format(new Date(lastBackup), "dd MMM yyyy, h:mm a")}</span>
              </span>
            ) : (
              <span className="italic">{t.dsNeverBacked}</span>
            )}
          </div>
          <Button
            onClick={handleExport}
            disabled={exportLoading}
            className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
          >
            <Download className="h-4 w-4" />
            {exportLoading ? "…" : t.dsExportBtn}
          </Button>
        </div>
      </SectionCard>

      {/* ── Import / Restore ── */}
      <SectionCard
        icon={<Upload className="h-5 w-5 text-blue-600" />}
        title={t.dsImportTitle}
        desc={t.dsImportDesc}
        accentClass="bg-blue-50/60"
      >
        <div className="flex items-center justify-between gap-4 flex-wrap">
          {pendingFileName ? (
            <div className="flex items-center gap-2 text-sm text-blue-700">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span className="font-medium">{t.dsFileReady}: {pendingFileName}</span>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground italic">{t.dsImportChoose}</p>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
          />
          <Button
            variant="outline"
            onClick={() => fileInputRef.current?.click()}
            disabled={importLoading}
            className="border-blue-300 text-blue-700 hover:bg-blue-50 gap-2"
          >
            <Upload className="h-4 w-4" />
            {importLoading ? "…" : t.dsImportBtn}
          </Button>
        </div>
      </SectionCard>

      {/* ── Clear All ── */}
      <SectionCard
        icon={<AlertTriangle className="h-5 w-5 text-red-600" />}
        title={t.dsClearTitle}
        desc={t.dsClearDesc}
        accentClass="bg-red-50/60"
      >
        <div className="flex justify-end">
          <Button
            variant="outline"
            onClick={() => { setClearConfirmText(""); setShowClearConfirm(true); }}
            disabled={clearLoading}
            className="border-red-300 text-red-700 hover:bg-red-50 gap-2"
          >
            <Trash2 className="h-4 w-4" />
            {clearLoading ? "…" : t.dsClearBtn}
          </Button>
        </div>
      </SectionCard>

      {/* ── Restore Confirm Dialog ── */}
      <AlertDialog open={showRestoreConfirm} onOpenChange={setShowRestoreConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <Upload className="h-5 w-5 text-blue-600" />
              {t.dsImportConfirmTitle}
            </AlertDialogTitle>
            <AlertDialogDescription className="space-y-2">
              {pendingFileName && (
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground text-sm bg-blue-50 border border-blue-200 rounded px-2 py-1">
                  <CheckCircle2 className="h-3.5 w-3.5 text-blue-600" />
                  {pendingFileName}
                </span>
              )}
              <span className="block mt-2">{t.dsImportConfirmDesc}</span>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRestore}
              className="bg-blue-600 hover:bg-blue-700 text-white"
            >
              {t.dsImportConfirmAction}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* ── Clear All Confirm Dialog ── */}
      <AlertDialog open={showClearConfirm} onOpenChange={setShowClearConfirm}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2 text-red-700">
              <AlertTriangle className="h-5 w-5" />
              {t.dsClearConfirmTitle}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t.dsClearConfirmDesc}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="px-6 pb-2">
            <input
              type="text"
              value={clearConfirmText}
              onChange={(e) => setClearConfirmText(e.target.value)}
              placeholder={t.dsClearTypePlaceholder}
              className="w-full border border-red-300 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-red-400 bg-background"
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setClearConfirmText("")}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleClearAll}
              disabled={clearConfirmText !== "DELETE"}
              className="bg-red-600 hover:bg-red-700 text-white disabled:opacity-40"
            >
              {t.dsClearConfirmAction}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
