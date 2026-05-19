import { SummaryCards } from "@/components/summary-cards";
import { TransactionForm } from "@/components/transaction-form";

export default function Dashboard() {
  return (
    <>
      <SummaryCards />

      <div className="mt-8 max-w-lg">
        <TransactionForm />
      </div>
    </>
  );
}
