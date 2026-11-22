import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useFarm } from "@/hooks/use-farm";
import { Card, LoadingBlock, LocationBar, Page, PageHeader } from "@/components/agri/ui";
import { IRRIGATION_STYLE } from "@/components/agri/irrigation-style";
import { CROPS, CROP_TYPES, LITRES_PER_MM_PER_ACRE, SOILS, SOIL_TYPES, recommendIrrigation, type CropType, type SoilType } from "@/lib/agri";
import { next48h } from "@/lib/weather";
import { FALLBACK_SOIL_MOISTURE } from "@/lib/insights";
import { cn } from "@/lib/utils";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/irrigation")({
  head: () => pageMeta("Irrigation Advisor — AgriClimate AI", "Find out if your crop needs water today, based on rain forecast, crop type and soil moisture."),
  component: Irrigation,
});

function Irrigation() {
  const { farm, forecast, soilMoisture, soilMoistureSource, isLoading, hasProfile } = useFarm();
  const [crop, setCrop] = useState<CropType | null>(null);
  const [soil, setSoil] = useState<SoilType | null>(null);
  const [moisture, setMoisture] = useState<number | null>(null);
  const c = crop ?? farm.cropType;
  const s = soil ?? farm.soilType;
  const m = moisture ?? soilMoisture ?? FALLBACK_SOIL_MOISTURE;

  return (
    <Page>
      <PageHeader title="Irrigation Advisor" subtitle="Should you water your field today? Change the values to test." />
      <LocationBar locationName={farm.locationName} forecast={forecast} isDefault={!hasProfile} />
      {isLoading || !forecast ? (
        <LoadingBlock />
      ) : (
        <div className="grid gap-6 lg:grid-cols-[1fr_1.3fr]">
          <Card className="space-y-4">
            <label className="block text-sm font-semibold text-foreground">
              Crop
              <select className="mt-1 w-full rounded-xl border border-input bg-card p-2.5" value={c} onChange={(e) => setCrop(e.target.value as CropType)}>
                {CROP_TYPES.map((k) => <option key={k} value={k}>{CROPS[k].label}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold text-foreground">
              Soil type
              <select className="mt-1 w-full rounded-xl border border-input bg-card p-2.5" value={s} onChange={(e) => setSoil(e.target.value as SoilType)}>
                {SOIL_TYPES.map((k) => <option key={k} value={k}>{SOILS[k].label}</option>)}
              </select>
            </label>
            <label className="block text-sm font-semibold text-foreground">
              Soil moisture: {m.toFixed(0)}%
              <input type="range" min={0} max={60} value={m} onChange={(e) => setMoisture(Number(e.target.value))} className="mt-2 w-full accent-primary" />
              <span className="text-xs font-normal text-muted-foreground">
                {moisture != null ? "Your test value" : soilMoisture != null ? `From ${soilMoistureSource}` : "Typical value (no data)"}
              </span>
            </label>
          </Card>
          <Result />
        </div>
      )}
    </Page>
  );

  function Result() {
    const rain = next48h(forecast!);
    const advice = recommendIrrigation({ crop: c, soil: s, soilMoisture: m, rainNext48hMm: rain.rainMm, rainProbNext48h: rain.maxProb });
    const st = IRRIGATION_STYLE[advice.status];
    return (
      <Card className={cn("space-y-3", st.surface)}>
        <div className="flex items-center gap-3">
          <st.icon className={cn("h-10 w-10", st.text)} />
          <h2 className="text-2xl font-bold text-foreground">{advice.title}</h2>
        </div>
        {advice.amountMm > 0 && (
          <p className="text-lg text-foreground">
            Give about <b>{advice.amountMm} mm</b> of water (≈ {Math.round(advice.amountMm * LITRES_PER_MM_PER_ACRE * farm.farmSizeAcres).toLocaleString("en-IN")} litres for {farm.farmSizeAcres} acres).
          </p>
        )}
        <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
          {advice.reasons.map((r) => <li key={r}>{r}</li>)}
        </ul>
      </Card>
    );
  }
}
