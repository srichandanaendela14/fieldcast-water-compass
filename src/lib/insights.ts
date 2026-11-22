import { assessDrought, detectHourlyAlerts, recommendIrrigation, type CropType, type SoilType } from "./agri";
import { droughtInputs, next48h, type Forecast } from "./weather";

/** Soil moisture used when neither the farmer nor the weather model gives a value. */
export const FALLBACK_SOIL_MOISTURE = 25;

export function computeInsights(f: Forecast, crop: CropType, soil: SoilType, soilMoisture: number | null) {
  const rain = next48h(f);
  const moisture = soilMoisture ?? FALLBACK_SOIL_MOISTURE;
  const irrigation = recommendIrrigation({
    crop,
    soil,
    soilMoisture: moisture,
    rainNext48hMm: rain.rainMm,
    rainProbNext48h: rain.maxProb,
  });
  const drought = assessDrought(droughtInputs(f, soilMoisture));
  const alerts = detectHourlyAlerts(f.hourly.slice(0, 48));
  return { rain, moisture, irrigation, drought, alerts };
}
