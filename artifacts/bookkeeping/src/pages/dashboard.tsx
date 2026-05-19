import { SummaryCards } from "@/components/summary-cards";
import { TransactionForm } from "@/components/transaction-form";
import { TransactionList } from "@/components/transaction-list";

export default function Dashboard() {
  return (
    <>
      <SummaryCards />
      
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start mt-8">
        <div className="lg:col-span-5 xl:col-span-4 sticky top-24">
          <TransactionForm />
        </div>
        <div className="lg:col-span-7 xl:col-span-8 h-full min-h-[500px]">
          <TransactionList />
        </div>
      </div>
    </>
  );
}
