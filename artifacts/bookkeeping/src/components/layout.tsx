import { Link, useLocation } from "wouter";
import { Package, LayoutDashboard } from "lucide-react";

export function Layout({ children }: { children: React.ReactNode }) {
  const [location] = useLocation();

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
                <h1 className="font-serif text-lg font-semibold leading-tight">Spoiled Paws Manager</h1>
                <p className="text-xs text-muted-foreground leading-tight">Smart Pet Business System</p>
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
                Dashboard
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
                Inventory
              </Link>
            </nav>
          </div>
          <div className="text-xs text-muted-foreground hidden md:flex items-center gap-1.5">
            <span className="text-base">🐾</span>
            Smart Pet Business System
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 max-w-5xl">
        {children}
      </main>
    </div>
  );
}
