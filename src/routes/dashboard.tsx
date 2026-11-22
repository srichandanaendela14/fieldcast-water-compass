import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, BellRing, CloudRain, Droplets, Thermometer, Wind } from "lucide-react";
import { useFarm } from "@/hooks/use-farm";
import { Card, LEVEL_STYLES, LevelPill, LoadingBlock, LocationBar, Page, PageHeader, Stat } from "@/components/agri/ui";
import { RainBars } from "@/components/agri/RainBars";
import { computeInsights } from "@/lib/insights";
import { CROPS } from "@/lib/agri";
import { fmtTime, weatherLabel } from "@/lib/weather";
import { IRRIGATION_STYLE } from "@/components/agri/irrigation-style";
import { cn } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/dashboard")({
  head: () => pageMeta("Dashboard — AgriClimate AI", "Today's weather, irrigation advice, drought level and upcoming alerts for your farm."),
  component: Dashboard,
});

function Dashboard() {
  const { farm, forecast, soilMoisture, isLoading, hasProfile, refetch, isFetching } = useFarm();
  const greeting = farm.name ? `Namaste, ${farm.name.split(" ")[0]}` : "Your farm today";

  return (
    <Page>
      <PageHeader title={greeting} subtitle={`${CROPS[farm.cropType].label} · ${farm.farmSizeAcres} acres`} />
      <LocationBar
        locationName={farm.locationName}
        forecast={forecast}
        onRefresh={refetch}
        refreshing={isFetching}
        isDefault={!hasProfile}
      />
      {isLoading || !forecast ? (
        <LoadingBlock />
      ) : (
        <DashboardBody />
      )}
    </Page>
  );

  function DashboardBody() {
    const f = forecast!;
    const { rain, irrigation, drought, alerts } = computeInsights(f, farm.cropType, farm.soilType, soilMoisture);
    const style = IRRIGATION_STYLE[irrigation.status];
    const nextAlert = alerts[0];
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Now" icon={<Thermometer className="h-3.5 w-3.5" />} value={`${Math.round(f.current.temperature)}°C`} hint={weatherLabel(f.current.weatherCode)} />
          <Stat label="Rain today" icon={<CloudRain className="h-3.5 w-3.5" />} value={`${f.daily[0]?.rainSum.toFixed(1) ?? 0} mm`} hint={`${f.daily[0]?.rainProbability ?? 0}% chance`} />
          <Stat label="Next 48 h" icon={<CloudRain className="h-3.5 w-3.5" />} value={`${rain.rainMm} mm`} hint={`up to ${rain.maxProb}% chance`} />
          <Stat label="Wind" icon={<Wind className="h-3.5 w-3.5" />} value={`${Math.round(f.current.windSpeed)} km/h`} hint={`Humidity ${Math.round(f.current.humidity)}%`} />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <Link to="/irrigation" className={cn("card-surface group p-5 transition-shadow hover:shadow-lift", style.surface)}>
            <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <Droplets className="h-4 w-4 text-primary" /> Irrigation advice
            </div>
            <div className="mt-3 flex items-center gap-3">
              <style.icon className={cn("h-8 w-8", style.text)} />
              <div className="font-display text-xl font-bold text-foreground">{irrigation.title}</div>
            </div>
            {irrigation.amountMm > 0 && (
              <p className="mt-2 text-sm text-muted-foreground">Give about {irrigation.amountMm} mm of water.</p>
            )}
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
              Details <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link to="/drought" className="card-surface group p-5 transition-shadow hover:shadow-lift">
            <div className="text-sm font-semibold text-muted-foreground">Drought risk</div>
            <div className="mt-3 flex items-center gap-3">
              <LevelPill level={drought.level} />
              <span className={cn("font-display text-xl font-bold", LEVEL_STYLES[drought.level].text)}>score {drought.score}/100</span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{drought.reasons[0]}</p>
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
              Details <ArrowRight className="h-4 w-4" />
            </span>
          </Link>

          <Link to="/alerts" className="card-surface group p-5 transition-shadow hover:shadow-lift">
            <div className="flex items-center gap-2 text-sm font-semibold text-muted-foreground">
              <BellRing className="h-4 w-4 text-primary" /> Weather alerts (48 h)
            </div>
            {nextAlert ? (
              <>
                <div className="mt-3 font-display text-xl font-bold text-destructive">{nextAlert.title}</div>
                <p className="mt-1 text-sm text-muted-foreground">
                  From {fmtTime(nextAlert.start, f.timezone)}
                  {alerts.length > 1 ? ` · +${alerts.length - 1} more` : ""}
                </p>
              </>
            ) : (
              <div className="mt-3 font-display text-xl font-bold text-primary">No severe weather expected</div>
            )}
            <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-primary">
              Alerts & notifications <ArrowRight className="h-4 w-4" />
            </span>
          </Link>
        </div>

        <Card>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-bold text-foreground">7-day rainfall</h2>
            <Link to="/rainfall" className="text-sm font-semibold text-primary">Full forecast →</Link>
          </div>
          <RainBars days={f.daily} timezone={f.timezone} />
        </Card>
      </div>
    );
  }
}
