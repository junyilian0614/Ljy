import { useState } from "react";
import { Link } from "wouter";
import { X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { format, differenceInDays } from "date-fns";

const LAST_BACKUP_KEY = "spoiledpaws_last_backup";
const DISMISSED_KEY  = "spoiledpaws_reminder_dismissed_date";

type Level = "never" | "warn" | "reminder";

function getLevel(lastBackup: string | null): { level: Level; days: number } {
  if (!lastBackup) return { level: "never", days: 0 };
  const days = differenceInDays(new Date(), new Date(lastBackup));
  if (days >= 7) return { level: "warn", days };
  if (days >= 3) return { level: "reminder", days };
  return { level: "reminder", days: -1 }; // hidden by caller
}

const THEMES: Record<Level, { bar: string; btn: string }> = {
  never:    { bar: "bg-red-50 border-red-200 text-red-900",    btn: "bg-red-100 hover:bg-red-200 text-red-800" },
  warn:     { bar: "bg-orange-50 border-orange-200 text-orange-900", btn: "bg-orange-100 hover:bg-orange-200 text-orange-800" },
  reminder: { bar: "bg-blue-50 border-blue-200 text-blue-900", btn: "bg-blue-100 hover:bg-blue-200 text-blue-800" },
};

export function BackupReminder() {
  const t = useT();
  const lastBackup = localStorage.getItem(LAST_BACKUP_KEY);
  const { level, days } = getLevel(lastBackup);

  const [dismissed, setDismissed] = useState(() => {
    const d = localStorage.getItem(DISMISSED_KEY);
    return !!d && differenceInDays(new Date(), new Date(d)) < 1;
  });

  // Hide if recently backed up or dismissed
  if (dismissed || (level === "reminder" && days < 3)) return null;

  const theme = THEMES[level];

  const title =
    level === "never"
      ? t.brNeverTitle
      : level === "warn"
      ? t.brWarnTitle.replace("{days}", String(days))
      : t.brReminderTitle;

  function dismiss() {
    localStorage.setItem(DISMISSED_KEY, new Date().toISOString());
    setDismissed(true);
  }

  return (
    <div className={`flex items-center gap-3 px-4 py-2.5 rounded-xl border mb-5 ${theme.bar}`}>
      {/* Label */}
      <span className="text-sm font-semibold flex-1 leading-tight">
        {title}
        {lastBackup && (
          <span className="ml-2 font-normal opacity-60 text-xs">
            {t.brLastBackup} {format(new Date(lastBackup), "d MMM yyyy")}
          </span>
        )}
      </span>

      {/* Back up now */}
      <Link
        href="/data"
        className={`shrink-0 text-xs font-semibold px-3 py-1.5 rounded-lg transition-colors ${theme.btn}`}
      >
        {t.brBackupNow}
      </Link>

      {/* Dismiss */}
      <button
        onClick={dismiss}
        aria-label={t.brDismiss}
        className="shrink-0 opacity-40 hover:opacity-70 transition-opacity"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </div>
  );
}
