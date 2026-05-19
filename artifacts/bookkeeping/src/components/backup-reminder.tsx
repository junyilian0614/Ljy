import { useState } from "react";
import { Link } from "wouter";
import { ShieldAlert, ShieldCheck, Bell, X } from "lucide-react";
import { useT } from "@/lib/i18n";
import { format, differenceInDays } from "date-fns";

const LAST_BACKUP_KEY = "spoiledpaws_last_backup";
const DISMISSED_KEY = "spoiledpaws_reminder_dismissed_date";

function getDaysSince(isoDate: string): number {
  return differenceInDays(new Date(), new Date(isoDate));
}

type Status = "never" | "warn" | "reminder" | "ok";

function getStatus(lastBackup: string | null): { status: Status; days: number } {
  if (!lastBackup) return { status: "never", days: 0 };
  const days = getDaysSince(lastBackup);
  if (days >= 7) return { status: "warn", days };
  if (days >= 3) return { status: "reminder", days };
  return { status: "ok", days };
}

const STYLES: Record<
  Exclude<Status, "ok">,
  { banner: string; icon: React.ReactNode; titleKey: "brNeverTitle" | "brWarnTitle" | "brReminderTitle"; descKey: "brNeverDesc" | "brWarnDesc" | "brReminderDesc" }
> = {
  never: {
    banner: "bg-red-50 border border-red-200 text-red-900",
    icon: <ShieldAlert className="h-4 w-4 text-red-600 shrink-0 mt-0.5" />,
    titleKey: "brNeverTitle",
    descKey: "brNeverDesc",
  },
  warn: {
    banner: "bg-amber-50 border border-amber-200 text-amber-900",
    icon: <ShieldAlert className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />,
    titleKey: "brWarnTitle",
    descKey: "brWarnDesc",
  },
  reminder: {
    banner: "bg-blue-50 border border-blue-200 text-blue-900",
    icon: <Bell className="h-4 w-4 text-blue-500 shrink-0 mt-0.5" />,
    titleKey: "brReminderTitle",
    descKey: "brReminderDesc",
  },
};

export function BackupReminder() {
  const t = useT();
  const lastBackup = localStorage.getItem(LAST_BACKUP_KEY);
  const { status, days } = getStatus(lastBackup);

  // Only remind once per day if dismissed
  const [dismissed, setDismissed] = useState(() => {
    const d = localStorage.getItem(DISMISSED_KEY);
    if (!d) return false;
    return differenceInDays(new Date(), new Date(d)) < 1;
  });

  if (status === "ok" || dismissed) return null;

  const style = STYLES[status];

  function handleDismiss() {
    localStorage.setItem(DISMISSED_KEY, new Date().toISOString());
    setDismissed(true);
  }

  const desc = style.descKey === "brNeverDesc"
    ? t.brNeverDesc
    : t[style.descKey].replace("{days}", String(days));

  return (
    <div className={`rounded-xl px-4 py-3 flex items-start gap-3 ${style.banner}`}>
      {style.icon}
      <div className="flex-1 min-w-0">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-sm font-semibold leading-snug">{t[style.titleKey]}</p>
            <p className="text-xs mt-0.5 opacity-80 leading-snug">{desc}</p>
            {lastBackup && (
              <p className="text-xs mt-1 opacity-60">
                {t.brLastBackup}: {format(new Date(lastBackup), "dd MMM yyyy")}
              </p>
            )}
          </div>
          <button
            onClick={handleDismiss}
            aria-label={t.brDismiss}
            className="opacity-50 hover:opacity-80 transition-opacity shrink-0 -mt-0.5 -mr-0.5 p-0.5 rounded"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
        <div className="mt-2">
          <Link
            href="/data"
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-lg bg-white/60 hover:bg-white/90 transition-colors border border-current/20"
          >
            <ShieldCheck className="h-3 w-3" />
            {t.brBackupNow}
          </Link>
        </div>
      </div>
    </div>
  );
}
