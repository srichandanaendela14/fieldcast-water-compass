import { Link } from "@tanstack/react-router";
import { AlertTriangle, MapPin, RefreshCw, Wifi } from "lucide-react";
import type { ReactNode } from "react";
import type { DroughtLevel } from "@/lib/agri";
import type { Forecast } from "@/lib/weather";
import { cn } from "@/lib/utils";
import { Skeleton } from "@/components/ui/skeleton";

export function PageHeader({ title, subtitle, children }: { title: string; subtitle?: string; children?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 className="text-3xl font-bold text-foreground sm:text-4xl">{title}</h1>
        {subtitle && <p className="mt-1.5 max-w-2xl text-muted-foreground">{subtitle}</p>}
      </div>
      {children}
    </div>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return <div className="mx-auto max-w-6xl px-4 py-6 sm:py-10 animate-rise">{children}</div>;
}

export function DataSourceBadge({ forecast }: { forecast: Forecast | null }) {
  if (!forecast) return null;
  if (forecast.source === "demo") {
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-demo px-3 py-1 text-xs font-semibold text-demo-foreground">
        <AlertTriangle className="h-3.5 w-3.5" /> DEMO DATA — live weather unavailable
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-leaf-soft px-3 py-1 text-xs font-semibold text-primary">
      <Wifi className="h-3.5 w-3.5" /> Live data · Open-Meteo
    </span>
  );
}

export function LocationBar({
  locationName,
  forecast,
  onRefresh,
  refreshing,
  isDefault,
}: {
  locationName: string;
  forecast: Forecast | null;
  onRefresh?: () => void;
  refreshing?: boolean;
  isDefault?: boolean;
}) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-2">
      <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-card px-3 py-1 text-sm font-medium text-foreground">
        <MapPin className="h-4 w-4 text-primary" /> {locationName}
      </span>
      <DataSourceBadge forecast={forecast} />
      {onRefresh && (
        <button
          onClick={onRefresh}
          className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-muted-foreground hover:bg-secondary hover:text-foreground"
        >
          <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} /> Refresh
        </button>
      )}
      {isDefault && (
        <Link to="/profile" className="text-xs font-semibold text-primary underline-offset-4 hover:underline">
          Set your farm location →
        </Link>
      )}
    </div>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn("card-surface p-5", className)}>{children}</div>;
}

export function Stat({ label, value, hint, icon }: { label: string; value: ReactNode; hint?: string; icon?: ReactNode }) {
  return (
    <div className="card-surface p-4">
      <div className="flex items-center gap-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
        {icon}
        {label}
      </div>
      <div className="mt-1.5 font-display text-2xl font-bold text-foreground">{value}</div>
      {hint && <div className="mt-0.5 text-xs text-muted-foreground">{hint}</div>}
    </div>
  );
}

export const LEVEL_STYLES: Record<DroughtLevel, { bg: string; text: string; ring: string }> = {
  Low: { bg: "bg-level-low", text: "text-level-low", ring: "ring-level-low" },
  Moderate: { bg: "bg-level-moderate", text: "text-level-moderate", ring: "ring-level-moderate" },
  High: { bg: "bg-level-high", text: "text-level-high", ring: "ring-level-high" },
  Severe: { bg: "bg-level-severe", text: "text-level-severe", ring: "ring-level-severe" },
};

export function LevelPill({ level }: { level: DroughtLevel }) {
  return (
    <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-sm font-bold text-primary-foreground", LEVEL_STYLES[level].bg)}>
      {level}
    </span>
  );
}

export function LoadingBlock() {
  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: 6 }).map((_, i) => (
        <Skeleton key={i} className="h-32 rounded-2xl" />
      ))}
    </div>
  );
}
