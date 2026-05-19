import { SummaryCards } from "@/components/summary-cards";
import { TransactionForm } from "@/components/transaction-form";
import { TransactionList } from "@/components/transaction-list";

export default function Dashboard() {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground pb-12">
      <header className="border-b border-border/40 bg-card/50 backdrop-blur-sm sticky top-0 z-10">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between max-w-5xl">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded bg-primary flex items-center justify-center text-primary-foreground font-serif font-bold text-lg shadow-sm">
              B
            </div>
            <h1 className="font-serif text-xl font-medium">Bookkeeper NZ</h1>
          </div>
          <div className="text-sm text-muted-foreground">
            Simple, clear accounting
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-5xl">
        <SummaryCards />
        
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-5 xl:col-span-4 sticky top-24">
            <TransactionForm />
          </div>
          <div className="lg:col-span-7 xl:col-span-8 h-full min-h-[500px]">
            <TransactionList />
          </div>
        </div>
      </main>
    </div>
  );
}
