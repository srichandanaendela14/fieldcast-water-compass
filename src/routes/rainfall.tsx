import { createFileRoute } from "@tanstack/react-router";
import { useFarm } from "@/hooks/use-farm";
import { Card, LoadingBlock, LocationBar, Page, PageHeader } from "@/components/agri/ui";
import { RainBars } from "@/components/agri/RainBars";
import { fmtDay, fmtHour, weatherLabel } from "@/lib/weather";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/rainfall")({
  head: () => pageMeta("Rainfall Prediction — AgriClimate AI", "7-day rainfall forecast, rain probability and expected millimetres for your farm."),
  component: Rainfall,
});

function Rainfall() {
  const { farm, forecast, isLoading, hasProfile, refetch, isFetching } = useFarm();
  return (
    <Page>
      <PageHeader title="Rainfall Prediction" subtitle="Chance of rain and expected rainfall for the next 7 days." />
      <LocationBar locationName={farm.locationName} forecast={forecast} onRefresh={refetch} refreshing={isFetching} isDefault={!hasProfile} />
      {isLoading || !forecast ? (
        <LoadingBlock />
      ) : (
        <div className="space-y-6">
          <Card>
            <h2 className="mb-4 text-xl font-bold text-foreground">Daily rain (mm) and chance</h2>
            <RainBars days={forecast.daily} timezone={forecast.timezone} />
          </Card>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {forecast.daily.map((d) => (
              <Card key={d.time} className="p-4">
                <div className="text-sm font-semibold text-muted-foreground">{fmtDay(d.time, forecast.timezone)}</div>
                <div className="mt-1 font-display text-2xl font-bold text-rain">{d.rainSum.toFixed(1)} mm</div>
                <div className="text-sm text-foreground">{d.rainProbability}% chance of rain</div>
                <div className="mt-1 text-xs text-muted-foreground">
                  {weatherLabel(d.weatherCode)} · {Math.round(d.tempMin)}–{Math.round(d.tempMax)}°C
                </div>
              </Card>
            ))}
          </div>
          <Card>
            <h2 className="mb-4 text-xl font-bold text-foreground">Next 24 hours</h2>
            <div className="flex gap-2 overflow-x-auto pb-2">
              {forecast.hourly.slice(0, 24).map((h) => (
                <div key={h.time} className="min-w-16 rounded-xl bg-rain-soft p-2 text-center">
                  <div className="text-xs text-muted-foreground">{fmtHour(h.time, forecast.timezone)}</div>
                  <div className="text-sm font-bold text-rain">{h.precipitation.toFixed(1)}</div>
                  <div className="text-[11px] text-muted-foreground">{h.precipitationProbability}%</div>
                </div>
              ))}
            </div>
          </Card>
        </div>
      )}
    </Page>
  );
}
