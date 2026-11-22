import { Link, useRouterState } from "@tanstack/react-router";
import { BellRing, CloudRain, Droplets, LayoutDashboard, Sprout, Sun, UserRound } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const NAV = [
  { to: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
  { to: "/rainfall", label: "Rainfall", short: "Rain", icon: CloudRain },
  { to: "/irrigation", label: "Irrigation", short: "Water", icon: Droplets },
  { to: "/drought", label: "Drought", short: "Drought", icon: Sun },
  { to: "/alerts", label: "Alerts", short: "Alerts", icon: BellRing },
] as const;

export function AppShell({ children }: { children: ReactNode }) {
  const path = useRouterState({ select: (s) => s.location.pathname });
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border/70 bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-4 px-4">
          <Link to="/" className="flex items-center gap-2">
            <img src="/icon-192.png" alt="" className="h-9 w-9 rounded-xl" />
            <span className="font-display text-lg font-bold tracking-tight text-foreground">
              AgriClimate <span className="text-primary">AI</span>
            </span>
          </Link>
          <nav className="ml-6 hidden items-center gap-1 md:flex">
            {NAV.map((n) => (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "rounded-full px-3.5 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-secondary hover:text-secondary-foreground",
                  path === n.to && "bg-secondary text-secondary-foreground",
                )}
              >
                {n.label}
              </Link>
            ))}
          </nav>
          <Link
            to="/profile"
            className={cn(
              "ml-auto flex items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm font-medium text-foreground transition-colors hover:bg-secondary",
              path === "/profile" && "border-primary bg-secondary",
            )}
          >
            <UserRound className="h-4 w-4 text-primary" />
            <span className="hidden sm:inline">Farmer Profile</span>
            <span className="sm:hidden">Profile</span>
          </Link>
        </div>
      </header>

      <main className="pb-24 md:pb-10">{children}</main>

      <footer className="hidden border-t border-border py-6 md:block">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5">
            <Sprout className="h-3.5 w-3.5 text-primary" /> AgriClimate AI — weather help for farmers
          </span>
          <a href="https://open-meteo.com" target="_blank" rel="noreferrer" className="hover:text-foreground">
            Weather data by Open-Meteo.com
          </a>
        </div>
      </footer>

      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-card/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
        <div className="grid grid-cols-5">
          {NAV.map((n) => {
            const active = path === n.to;
            return (
              <Link
                key={n.to}
                to={n.to}
                className={cn(
                  "flex flex-col items-center gap-1 py-2.5 text-[11px] font-medium text-muted-foreground",
                  active && "text-primary",
                )}
              >
                <span className={cn("rounded-full px-4 py-1 transition-colors", active && "bg-secondary")}>
                  <n.icon className="h-5 w-5" />
                </span>
                {n.short}
              </Link>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
