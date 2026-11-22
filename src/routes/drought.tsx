import { createFileRoute } from "@tanstack/react-router";
import { useFarm } from "@/hooks/use-farm";
import { Card, LEVEL_STYLES, LevelPill, LoadingBlock, LocationBar, Page, PageHeader, Stat } from "@/components/agri/ui";
import { DROUGHT_ADVICE, DROUGHT_LEVELS, assessDrought } from "@/lib/agri";
import { droughtInputs } from "@/lib/weather";
import { cn } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/drought")({
  head: () => pageMeta("Drought Monitor — AgriClimate AI", "Drought warning levels (Low, Moderate, High, Severe) for your farm from rain, evaporation, heat and soil moisture."),
  component: Drought,
});

function Drought() {
  const { farm, forecast, soilMoisture, isLoading, hasProfile } = useFarm();
  return (
    <Page>
      <PageHeader title="Drought Monitor" subtitle="Compares rain with water lost to evaporation over the last 30 days and next 7 days." />
      <LocationBar locationName={farm.locationName} forecast={forecast} isDefault={!hasProfile} />
      {isLoading || !forecast ? <LoadingBlock /> : <Body />}
    </Page>
  );

  function Body() {
    const inp = droughtInputs(forecast!, soilMoisture);
    const d = assessDrought(inp);
    return (
      <div className="space-y-6">
        <Card>
          <div className="flex flex-wrap items-center gap-3">
            <LevelPill level={d.level} />
            <span className={cn("font-display text-2xl font-bold", LEVEL_STYLES[d.level].text)}>Risk score {d.score}/100</span>
          </div>
          <div className="mt-4 grid grid-cols-4 gap-1.5">
            {DROUGHT_LEVELS.map((l) => (
              <div key={l} className={cn("rounded-lg py-2 text-center text-xs font-bold text-primary-foreground", LEVEL_STYLES[l].bg, l !== d.level && "opacity-30")}>{l}</div>
            ))}
          </div>
          <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {d.reasons.map((r) => <li key={r}>{r}</li>)}
          </ul>
        </Card>
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Rain, last 30 days" value={`${inp.past30RainMm} mm`} hint={`Evaporation ${inp.past30Et0Mm} mm`} />
          <Stat label="Rain, next 7 days" value={`${inp.next7RainMm} mm`} hint={`Evaporation ${inp.next7Et0Mm} mm`} />
          <Stat label="Dry days in a row" value={inp.dryDaysStreak} />
          <Stat label="Avg high next week" value={`${inp.avgMaxTempNext7}°C`} />
        </div>
        <Card>
          <h2 className="mb-2 text-xl font-bold text-foreground">What to do</h2>
          <ul className="list-disc space-y-1 pl-5 text-foreground">
            {DROUGHT_ADVICE[d.level].map((a) => <li key={a}>{a}</li>)}
          </ul>
        </Card>
      </div>
    );
  }
}
