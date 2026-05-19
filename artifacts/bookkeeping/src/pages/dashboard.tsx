import { SummaryCards } from "@/components/summary-cards";
import { TransactionForm } from "@/components/transaction-form";
import { BackupReminder } from "@/components/backup-reminder";

export default function Dashboard() {
  return (
    <>
      <BackupReminder />

      <div className={undefined}>
        <SummaryCards />
      </div>

      <div className="mt-8 max-w-lg">
        <TransactionForm />
      </div>
    </>
  );
}
