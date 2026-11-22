// Farm decision rules shared by the app, the hourly alert job and the tests.
// All rules are simple, explainable thresholds so farmers (and judges) can follow them.

export type CropType = "rice" | "wheat" | "maize" | "cotton" | "sugarcane" | "vegetables" | "pulses";
export type SoilType = "sandy" | "loam" | "clay";

export const CROPS: Record<CropType, { label: string; minMoisture: number; waterNeedMm: number }> = {
  rice: { label: "Rice / Paddy", minMoisture: 35, waterNeedMm: 7 },
  sugarcane: { label: "Sugarcane", minMoisture: 30, waterNeedMm: 6 },
  vegetables: { label: "Vegetables", minMoisture: 28, waterNeedMm: 5 },
  maize: { label: "Maize", minMoisture: 25, waterNeedMm: 5 },
  cotton: { label: "Cotton", minMoisture: 20, waterNeedMm: 5 },
  wheat: { label: "Wheat", minMoisture: 22, waterNeedMm: 4 },
  pulses: { label: "Pulses", minMoisture: 18, waterNeedMm: 3.5 },
};

export const SOILS: Record<SoilType, { label: string; moistureAdjust: number }> = {
  sandy: { label: "Sandy (drains fast)", moistureAdjust: -3 },
  loam: { label: "Loam (balanced)", moistureAdjust: 0 },
  clay: { label: "Clay (holds water)", moistureAdjust: 5 },
};

export const CROP_TYPES = Object.keys(CROPS) as CropType[];
export const SOIL_TYPES = Object.keys(SOILS) as SoilType[];

/** 1 mm of water over 1 acre is about 4,047 litres. */
export const LITRES_PER_MM_PER_ACRE = 4047;

// ---------------- Smart irrigation ----------------

export type IrrigationStatus = "irrigate_now" | "irrigate_soon" | "skip_rain" | "not_needed";

export interface IrrigationInput {
  crop: CropType;
  soil: SoilType;
  /** Volumetric soil moisture in % (0-60). */
  soilMoisture: number;
  /** Total expected rain over the next 48 hours, mm. */
  rainNext48hMm: number;
  /** Highest rain probability over the next 48 hours, %. */
  rainProbNext48h: number;
}

export interface IrrigationAdvice {
  status: IrrigationStatus;
  title: string;
  amountMm: number;
  threshold: number;
  reasons: string[];
}

/** Rain counts as "reliable" when the forecast probability is at least this. */
export const RELIABLE_RAIN_PROBABILITY = 60;

export function recommendIrrigation(input: IrrigationInput): IrrigationAdvice {
  const crop = CROPS[input.crop];
  const threshold = crop.minMoisture + SOILS[input.soil].moistureAdjust;
  const need2d = crop.waterNeedMm * 2;
  const reliableRain = input.rainProbNext48h >= RELIABLE_RAIN_PROBABILITY;
  const rain = Math.max(0, input.rainNext48hMm);
  const m = input.soilMoisture;
  const reasons = [
    `Soil moisture is ${m.toFixed(0)}% (your crop needs at least ${threshold}%).`,
    `Expected rain in the next 2 days: ${rain.toFixed(1)} mm (${input.rainProbNext48h.toFixed(0)}% chance).`,
    `${crop.label} uses about ${crop.waterNeedMm} mm of water per day.`,
  ];

  if (m >= threshold + 10) {
    return { status: "not_needed", title: "No irrigation needed", amountMm: 0, threshold, reasons };
  }
  if (reliableRain && rain >= need2d) {
    return { status: "skip_rain", title: "Skip irrigation — rain is coming", amountMm: 0, threshold, reasons };
  }
  if (m < threshold) {
    const amountMm = Math.round(Math.max(crop.waterNeedMm, need2d - (reliableRain ? rain : 0)));
    return { status: "irrigate_now", title: "Irrigate today", amountMm, threshold, reasons };
  }
  if (reliableRain && rain >= crop.waterNeedMm) {
    return { status: "skip_rain", title: "Wait — rain should cover it", amountMm: 0, threshold, reasons };
  }
  const amountMm = Math.round(Math.max(crop.waterNeedMm, need2d - rain));
  return { status: "irrigate_soon", title: "Plan light irrigation in 1–2 days", amountMm, threshold, reasons };
}

// ---------------- Drought warning ----------------

export type DroughtLevel = "Low" | "Moderate" | "High" | "Severe";
export const DROUGHT_LEVELS: DroughtLevel[] = ["Low", "Moderate", "High", "Severe"];

export interface DroughtInput {
  past30RainMm: number;
  past30Et0Mm: number;
  next7RainMm: number;
  next7Et0Mm: number;
  /** Volumetric soil moisture in %, or null when unknown. */
  soilMoisture: number | null;
  avgMaxTempNext7: number;
  /** Consecutive recent days with less than 1 mm of rain. */
  dryDaysStreak: number;
}

export interface DroughtAssessment {
  level: DroughtLevel;
  score: number;
  waterRatio: number;
  reasons: string[];
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

export function droughtLevelFromScore(score: number): DroughtLevel {
  if (score < 30) return "Low";
  if (score < 50) return "Moderate";
  if (score < 70) return "High";
  return "Severe";
}

export function assessDrought(input: DroughtInput): DroughtAssessment {
  const rain = input.past30RainMm + input.next7RainMm;
  const evap = Math.max(1, input.past30Et0Mm + input.next7Et0Mm);
  const waterRatio = rain / evap;

  const deficit = clamp01(1 - waterRatio) * 60;
  const dry = (Math.min(input.dryDaysStreak, 20) / 20) * 15;
  const heat = clamp01((input.avgMaxTempNext7 - 32) / 8) * 10;
  const soil = input.soilMoisture == null ? 0 : clamp01((25 - input.soilMoisture) / 20) * 15;
  const score = Math.round(deficit + dry + heat + soil);

  const reasons = [
    `Rain over 37 days (30 past + 7 ahead) is ${Math.round(waterRatio * 100)}% of what the land loses to evaporation.`,
    `${input.dryDaysStreak} dry day${input.dryDaysStreak === 1 ? "" : "s"} in a row.`,
    `Average high temperature next week: ${input.avgMaxTempNext7.toFixed(0)}°C.`,
  ];
  if (input.soilMoisture != null) reasons.push(`Soil moisture: ${input.soilMoisture.toFixed(0)}%.`);

  return { level: droughtLevelFromScore(score), score, waterRatio, reasons };
}

export const DROUGHT_ADVICE: Record<DroughtLevel, string[]> = {
  Low: ["Conditions are normal.", "Keep your usual irrigation schedule."],
  Moderate: [
    "Water early morning or evening to reduce evaporation.",
    "Add mulch (straw, crop residue) to keep soil moist.",
  ],
  High: [
    "Prioritise water for crops at flowering or fruiting stage.",
    "Use drip or furrow irrigation instead of flooding.",
    "Delay new sowing until rain returns.",
  ],
  Severe: [
    "Save stored water for drinking, livestock and critical crops.",
    "Consider short-duration, drought-tolerant crops (millets, pulses).",
    "Contact your local agriculture office about drought relief.",
  ],
};

// ---------------- Weather alerts ----------------

export type AlertType = "heavy_rain" | "thunderstorm" | "strong_wind" | "extreme_heat" | "extreme_cold";

export const ALERT_THRESHOLDS = {
  heavyRainMmPerHour: 7.5,
  windGustKmh: 50,
  windSpeedKmh: 40,
  heatC: 40,
  coldC: 2,
} as const;

export const THUNDERSTORM_CODES = [95, 96, 99];
export const HEAVY_RAIN_CODES = [65, 82];

export interface HourPoint {
  /** Unix time in ms. */
  time: number;
  temperature: number;
  precipitation: number;
  precipitationProbability: number;
  weatherCode: number;
  windSpeed: number;
  windGusts: number;
}

export interface WeatherAlert {
  type: AlertType;
  start: number;
  end: number;
  peak: number;
  title: string;
  advice: string;
}

export const ALERT_LABELS: Record<AlertType, string> = {
  heavy_rain: "Heavy rain",
  thunderstorm: "Thunderstorm",
  strong_wind: "Strong wind",
  extreme_heat: "Extreme heat",
  extreme_cold: "Extreme cold",
};

const ALERT_ADVICE: Record<AlertType, string> = {
  heavy_rain: "Clear field drains, delay spraying and fertiliser, cover harvested produce.",
  thunderstorm: "Stay away from open fields and tall trees. Keep animals sheltered.",
  strong_wind: "Support tall crops, secure sheds and polyhouse covers. Do not spray.",
  extreme_heat: "Irrigate in the evening, give shade and water to animals, avoid field work at noon.",
  extreme_cold: "Light irrigation at night protects from frost. Cover nurseries and young plants.",
};

function hourTypes(h: HourPoint): { type: AlertType; value: number }[] {
  const out: { type: AlertType; value: number }[] = [];
  if (h.precipitation >= ALERT_THRESHOLDS.heavyRainMmPerHour || (HEAVY_RAIN_CODES.includes(h.weatherCode) && h.precipitation >= 4)) {
    out.push({ type: "heavy_rain", value: h.precipitation });
  }
  if (THUNDERSTORM_CODES.includes(h.weatherCode)) out.push({ type: "thunderstorm", value: h.weatherCode });
  if (h.windGusts >= ALERT_THRESHOLDS.windGustKmh || h.windSpeed >= ALERT_THRESHOLDS.windSpeedKmh) {
    out.push({ type: "strong_wind", value: Math.max(h.windGusts, h.windSpeed) });
  }
  if (h.temperature >= ALERT_THRESHOLDS.heatC) out.push({ type: "extreme_heat", value: h.temperature });
  if (h.temperature <= ALERT_THRESHOLDS.coldC) out.push({ type: "extreme_cold", value: h.temperature });
  return out;
}

function alertTitle(type: AlertType, peak: number): string {
  switch (type) {
    case "heavy_rain":
      return `Heavy rain (up to ${peak.toFixed(1)} mm/hour)`;
    case "thunderstorm":
      return "Thunderstorm expected";
    case "strong_wind":
      return `Strong wind (gusts up to ${Math.round(peak)} km/h)`;
    case "extreme_heat":
      return `Extreme heat (up to ${Math.round(peak)}°C)`;
    case "extreme_cold":
      return `Extreme cold (down to ${Math.round(peak)}°C)`;
  }
}

const HOUR = 3_600_000;

/** Groups consecutive risky hours of the same type into one alert. Hours must be sorted. */
export function detectHourlyAlerts(hours: HourPoint[]): WeatherAlert[] {
  const open = new Map<AlertType, WeatherAlert>();
  const done: WeatherAlert[] = [];
  for (const h of hours) {
    const types = hourTypes(h);
    const seen = new Set<AlertType>();
    for (const { type, value } of types) {
      seen.add(type);
      const cur = open.get(type);
      const isLow = type === "extreme_cold";
      if (cur && h.time - cur.end <= HOUR) {
        cur.end = h.time;
        cur.peak = isLow ? Math.min(cur.peak, value) : Math.max(cur.peak, value);
      } else {
        if (cur) done.push(cur);
        open.set(type, { type, start: h.time, end: h.time, peak: value, title: "", advice: ALERT_ADVICE[type] });
      }
    }
    for (const [type, cur] of open) {
      if (!seen.has(type)) {
        done.push(cur);
        open.delete(type);
      }
    }
  }
  done.push(...open.values());
  return done
    .map((a) => ({ ...a, title: alertTitle(a.type, a.peak) }))
    .sort((a, b) => a.start - b.start);
}

/** Push window: alerts that start roughly 2–3 hours from now. */
export const PUSH_LEAD_MIN_HOURS = 1.5;
export const PUSH_LEAD_MAX_HOURS = 3.5;

export function alertsDueForPush(alerts: WeatherAlert[], now: number): WeatherAlert[] {
  return alerts.filter((a) => {
    const lead = (a.start - now) / HOUR;
    return lead >= PUSH_LEAD_MIN_HOURS && lead <= PUSH_LEAD_MAX_HOURS;
  });
}

/** One push per subscription, alert type and 6-hour block. */
export function alertDedupeKey(subscriptionId: string, alert: WeatherAlert): string {
  return `${subscriptionId}:${alert.type}:${Math.floor(alert.start / (6 * HOUR))}`;
}
