import { Link, useLocation } from "wouter";
import { Package, LayoutDashboard, BookOpen, TrendingUp, ShieldCheck, Calculator, CalendarDays } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { Button } from "@/components/ui/button";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();
  const { lang, setLang, t } = useLanguage();

  return (
    <div className="min-h-[100dvh] bg-background text-foreground flex flex-col">
      {/* Header — sticks to top, respects iOS notch via safe-top */}
      <header
        className="border-b border-border/40 bg-card/80 backdrop-blur-md sticky top-0 z-10 shadow-sm safe-top"
      >
        <div className="px-4 h-14 flex items-center justify-between max-w-5xl mx-auto">
          <div className="flex items-center gap-4 min-w-0">
            {/* Logo */}
            <Link href="/" className="flex items-center gap-2 shrink-0 hover:opacity-90 transition-opacity">
              <img
                src="/logo.jpg"
                alt="Spoiled Paws"
                className="w-9 h-9 rounded-xl object-cover shadow-sm"
              />
              <div className="hidden sm:block leading-tight">
                <p className="font-serif text-base font-semibold leading-tight">{t.appName}</p>
                <p className="text-[11px] text-muted-foreground leading-tight">{t.appSubtitle}</p>
              </div>
            </Link>

            {/* Nav */}
            <nav className="flex items-center gap-0.5 overflow-x-auto scrollbar-none">
              {[
                { href: "/",               label: t.navDashboard,      icon: <LayoutDashboard className="w-4 h-4 shrink-0" />, testId: "nav-dashboard" },
                { href: "/transactions",   label: t.navTransactions,   icon: <BookOpen className="w-4 h-4 shrink-0" />,       testId: "nav-transactions" },
                { href: "/inventory",      label: t.navInventory,      icon: <Package className="w-4 h-4 shrink-0" />,        testId: "nav-inventory" },
                { href: "/profit-analysis",   label: t.navProfitAnalysis,   icon: <TrendingUp className="w-4 h-4 shrink-0" />,    testId: "nav-profit-analysis" },
                { href: "/monthly-summary",  label: t.navMonthlySummary,   icon: <CalendarDays className="w-4 h-4 shrink-0" />, testId: "nav-monthly-summary" },
                { href: "/tax-report",     label: t.navTax,            icon: <Calculator className="w-4 h-4 shrink-0" />,     testId: "nav-tax" },
                { href: "/data",           label: t.navData,           icon: <ShieldCheck className="w-4 h-4 shrink-0" />,    testId: "nav-data" },
              ].map(({ href, label, icon, testId }) => (
                <Link
                  key={href}
                  href={href}
                  className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap min-h-[40px] ${
                    location === href
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-muted hover:text-foreground"
                  }`}
                  data-testid={testId}
                >
                  {icon}
                  <span className="hidden sm:inline">{label}</span>
                </Link>
              ))}
            </nav>
          </div>

          <div className="flex items-center gap-2 shrink-0 ml-2">
            <span className="text-xs text-muted-foreground hidden lg:block">{t.appSubtitle}</span>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setLang(lang === "en" ? "zh" : "en")}
              className="text-xs font-medium h-9 px-3 rounded-xl border-border/60 min-w-[48px]"
              data-testid="button-lang-toggle"
            >
              {lang === "en" ? "中文" : "EN"}
            </Button>
          </div>
        </div>
      </header>

      {/* Main content — bottom padding covers iOS home indicator */}
      <main className="flex-1 px-4 py-6 max-w-5xl mx-auto w-full safe-bottom">
        {children}
      </main>
    </div>
  );
}
