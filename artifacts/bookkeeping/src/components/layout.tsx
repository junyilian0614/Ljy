import { Link, useLocation } from "wouter";
import { Package, LayoutDashboard, BookOpen, TrendingUp } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { lang, setLang, t } = useLanguage();

  return (
    <div className="min-h-[100dvh] bg-background text-foreground pb-12">
      <header className="border-b border-border/40 bg-card/70 backdrop-blur-sm sticky top-0 z-10 shadow-sm">
        <div className="container mx-auto px-4 h-16 flex items-center justify-between max-w-5xl">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center text-primary-foreground text-lg shadow-sm">
                🐾
              </div>
              <div className="hidden sm:block">
                <h1 className="font-serif text-lg font-semibold leading-tight">{t.appName}</h1>
                <p className="text-xs text-muted-foreground leading-tight">{t.appSubtitle}</p>
              </div>
            </div>

            <nav className="flex items-center gap-1">
              <Link
                href="/"
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  location === "/"
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                data-testid="nav-dashboard"
              >
                <LayoutDashboard className="w-4 h-4" />
                {t.navDashboard}
              </Link>
              <Link
                href="/transactions"
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  location === "/transactions"
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                data-testid="nav-transactions"
              >
                <BookOpen className="w-4 h-4" />
                {t.navTransactions}
              </Link>
              <Link
                href="/profit-analysis"
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  location === "/profit-analysis"
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                data-testid="nav-profit-analysis"
              >
                <TrendingUp className="w-4 h-4" />
                {t.navProfitAnalysis}
              </Link>
              <Link
                href="/inventory"
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-medium transition-colors ${
                  location === "/inventory"
                    ? "bg-primary/15 text-primary"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
                data-testid="nav-inventory"
              >
                <Package className="w-4 h-4" />
                {t.navInventory}
              </Link>
            </nav>
          </div>

          <div className="flex items-center gap-3">
            <div className="text-xs text-muted-foreground hidden md:flex items-center gap-1.5">
              <span className="text-base">🐾</span>
              {t.appSubtitle}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLang(lang === "en" ? "zh" : "en")}
              className="text-xs font-medium h-8 px-3 rounded-lg border-border/60"
              data-testid="button-lang-toggle"
            >
              {lang === "en" ? "中文" : "EN"}
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-5xl">
        {children}
      </main>
    </div>
  );
}
