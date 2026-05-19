import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/not-found";
import Dashboard from "@/pages/dashboard";
import Inventory from "@/pages/inventory";
import Transactions from "@/pages/transactions";
import ProfitAnalysis from "@/pages/profit-analysis";
import MonthlySummary from "@/pages/monthly-summary";
import DataSafety from "@/pages/data-safety";
import TaxReport from "@/pages/tax-report";
import { Layout } from "@/components/layout";
import { LanguageProvider } from "@/lib/i18n-provider";

const queryClient = new QueryClient();

function Router() {
  return (
    <Layout>
      <Switch>
        <Route path="/" component={Dashboard} />
        <Route path="/inventory" component={Inventory} />
        <Route path="/transactions" component={Transactions} />
        <Route path="/profit-analysis" component={ProfitAnalysis} />
        <Route path="/monthly-summary" component={MonthlySummary} />
        <Route path="/data" component={DataSafety} />
        <Route path="/tax-report" component={TaxReport} />
        <Route component={NotFound} />
      </Switch>
    </Layout>
  );
}

function App() {
  return (
    <LanguageProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />
        </TooltipProvider>
      </QueryClientProvider>
    </LanguageProvider>
  );
}

export default App;
