// Open-Meteo client (free, no API key). Works in the browser and on the server.
// Falls back to clearly-labelled demo data when live data can't be fetched.
import type { HourPoint } from "./agri";

export interface DayPoint {
  time: number;
  rainSum: number;
  rainProbability: number;
  tempMax: number;
  tempMin: number;
  et0: number;
  weatherCode: number;
}

export interface Forecast {
  source: "live" | "demo";
  timezone: string;
  latitude: number;
  longitude: number;
  fetchedAt: number;
  current: {
    temperature: number;
    humidity: number;
    precipitation: number;
    weatherCode: number;
    windSpeed: number;
  };
  /** Today + next 6 days. */
  daily: DayPoint[];
  /** The 30 days before today. */
  pastDaily: DayPoint[];
  /** From the current hour, up to 72 hours ahead. */
  hourly: HourPoint[];
  /** Model soil moisture (3–9 cm) in volumetric %, or null. */
  soilMoisture: number | null;
}

const HOURLY = "temperature_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,soil_moisture_3_to_9cm";
const DAILY = "precipitation_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min,et0_fao_evapotranspiration,weather_code";
const CURRENT = "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m";

export function forecastUrl(lat: number, lon: number, opts: { pastDays?: number; forecastDays?: number } = {}) {
  const p = new URLSearchParams({
    latitude: lat.toFixed(4),
    longitude: lon.toFixed(4),
    hourly: HOURLY,
    daily: DAILY,
    current: CURRENT,
    timezone: "auto",
    timeformat: "unixtime",
    past_days: String(opts.pastDays ?? 30),
    forecast_days: String(opts.forecastDays ?? 7),
    wind_speed_unit: "kmh",
  });
  return `https://api.open-meteo.com/v1/forecast?${p.toString()}`;
}

const num = (v: unknown, d = 0) => (typeof v === "number" && Number.isFinite(v) ? v : d);

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function parseOpenMeteo(json: any, lat: number, lon: number, now = Date.now()): Forecast {
  const d = json.daily;
  const h = json.hourly;
  const days: DayPoint[] = (d.time as number[]).map((t, i) => ({
    time: t * 1000,
    rainSum: num(d.precipitation_sum[i]),
    rainProbability: num(d.precipitation_probability_max[i]),
    tempMax: num(d.temperature_2m_max[i]),
    tempMin: num(d.temperature_2m_min[i]),
    et0: num(d.et0_fao_evapotranspiration[i]),
    weatherCode: num(d.weather_code[i]),
  }));
  let todayIdx = days.findIndex((day, i) => {
    const next = days[i + 1];
    return day.time <= now && (!next || next.time > now);
  });
  if (todayIdx < 0) todayIdx = Math.max(0, days.length - 7);

  const hours: (HourPoint & { soil: number | null })[] = (h.time as number[]).map((t, i) => ({
    time: t * 1000,
    temperature: num(h.temperature_2m[i]),
    precipitation: num(h.precipitation[i]),
    precipitationProbability: num(h.precipitation_probability?.[i]),
    weatherCode: num(h.weather_code[i]),
    windSpeed: num(h.wind_speed_10m[i]),
    windGusts: num(h.wind_gusts_10m?.[i]),
    soil: typeof h.soil_moisture_3_to_9cm?.[i] === "number" ? h.soil_moisture_3_to_9cm[i] * 100 : null,
  }));
  const startIdx = Math.max(0, hours.findIndex((x) => x.time + 3_600_000 > now));
  const upcoming = hours.slice(startIdx, startIdx + 72);
  const soil = upcoming[0]?.soil ?? null;

  const c = json.current ?? {};
  return {
    source: "live",
    timezone: json.timezone ?? "UTC",
    latitude: lat,
    longitude: lon,
    fetchedAt: now,
    current: {
      temperature: num(c.temperature_2m, upcoming[0]?.temperature ?? 0),
      humidity: num(c.relative_humidity_2m, 60),
      precipitation: num(c.precipitation),
      weatherCode: num(c.weather_code),
      windSpeed: num(c.wind_speed_10m),
    },
    daily: days.slice(todayIdx, todayIdx + 7),
    pastDaily: days.slice(0, todayIdx),
    hourly: upcoming.map(({ soil: _s, ...rest }) => rest),
    soilMoisture: soil == null ? null : Math.round(soil * 10) / 10,
  };
}

export async function fetchForecast(lat: number, lon: number): Promise<Forecast> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 12_000);
  try {
    const res = await fetch(forecastUrl(lat, lon), { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Open-Meteo ${res.status}`);
    const json = await res.json();
    return parseOpenMeteo(json, lat, lon);
  } finally {
    clearTimeout(timer);
  }
}

/** Live forecast, or demo data (source: "demo") when the live service is unreachable. */
export async function getForecast(lat: number, lon: number): Promise<Forecast> {
  try {
    return await fetchForecast(lat, lon);
  } catch (err) {
    console.warn("Live weather unavailable, using demo data", err);
    return demoForecast(lat, lon);
  }
}

// ---------- Demo data (only used when live data is unavailable) ----------

function seeded(seed: number) {
  let s = Math.abs(Math.floor(seed * 1000)) % 2147483647 || 1;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

export function demoForecast(lat: number, lon: number, now = Date.now()): Forecast {
  const rnd = seeded(lat * 31 + lon * 17);
  const startOfDay = new Date(now);
  startOfDay.setHours(0, 0, 0, 0);
  const day0 = startOfDay.getTime();
  const DAY = 86_400_000;
  const mk = (i: number): DayPoint => {
    const rain = rnd() < 0.45 ? Math.round(rnd() * 25 * 10) / 10 : 0;
    return {
      time: day0 + i * DAY,
      rainSum: rain,
      rainProbability: rain > 0 ? Math.round(50 + rnd() * 45) : Math.round(rnd() * 30),
      tempMax: Math.round((30 + rnd() * 8) * 10) / 10,
      tempMin: Math.round((20 + rnd() * 5) * 10) / 10,
      et0: Math.round((3.5 + rnd() * 2.5) * 10) / 10,
      weatherCode: rain > 10 ? 63 : rain > 0 ? 61 : 2,
    };
  };
  const pastDaily = Array.from({ length: 30 }, (_, i) => mk(i - 30));
  const daily = Array.from({ length: 7 }, (_, i) => mk(i));
  const hourStart = Math.floor(now / 3_600_000) * 3_600_000;
  const hourly: HourPoint[] = Array.from({ length: 72 }, (_, i) => {
    const t = hourStart + i * 3_600_000;
    const hourOfDay = new Date(t).getHours();
    const storm = i >= 3 && i <= 4; // demo storm ~3 hours ahead, to show alerts
    return {
      time: t,
      temperature: Math.round((24 + 8 * Math.sin(((hourOfDay - 9) / 24) * 2 * Math.PI)) * 10) / 10,
      precipitation: storm ? 12 : rnd() < 0.08 ? Math.round(rnd() * 3 * 10) / 10 : 0,
      precipitationProbability: storm ? 85 : Math.round(rnd() * 40),
      weatherCode: storm ? 95 : 2,
      windSpeed: storm ? 32 : Math.round(8 + rnd() * 10),
      windGusts: storm ? 58 : Math.round(15 + rnd() * 15),
    };
  });
  return {
    source: "demo",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
    latitude: lat,
    longitude: lon,
    fetchedAt: now,
    current: { temperature: hourly[0]?.temperature ?? 28, humidity: 68, precipitation: 0, weatherCode: 2, windSpeed: 12 },
    daily,
    pastDaily,
    hourly,
    soilMoisture: 21,
  };
}

// ---------- Summaries used by the pages ----------

export function next48h(f: Forecast) {
  const hours = f.hourly.slice(0, 48);
  return {
    rainMm: Math.round(hours.reduce((s, h) => s + h.precipitation, 0) * 10) / 10,
    maxProb: hours.reduce((m, h) => Math.max(m, h.precipitationProbability), 0),
  };
}

export function droughtInputs(f: Forecast, soilMoisture: number | null) {
  const sum = (arr: DayPoint[], k: "rainSum" | "et0") => arr.reduce((s, d) => s + d[k], 0);
  let dry = 0;
  for (let i = f.pastDaily.length - 1; i >= 0; i--) {
    if ((f.pastDaily[i]?.rainSum ?? 0) < 1) dry++;
    else break;
  }
  const avgMax = f.daily.length ? f.daily.reduce((s, d) => s + d.tempMax, 0) / f.daily.length : 30;
  return {
    past30RainMm: Math.round(sum(f.pastDaily, "rainSum") * 10) / 10,
    past30Et0Mm: Math.round(sum(f.pastDaily, "et0") * 10) / 10,
    next7RainMm: Math.round(sum(f.daily, "rainSum") * 10) / 10,
    next7Et0Mm: Math.round(sum(f.daily, "et0") * 10) / 10,
    soilMoisture,
    avgMaxTempNext7: Math.round(avgMax * 10) / 10,
    dryDaysStreak: dry,
  };
}

// ---------- Display helpers ----------

export const WEATHER_CODES: Record<number, string> = {
  0: "Clear sky", 1: "Mostly clear", 2: "Partly cloudy", 3: "Cloudy",
  45: "Fog", 48: "Fog", 51: "Light drizzle", 53: "Drizzle", 55: "Heavy drizzle",
  61: "Light rain", 63: "Rain", 65: "Heavy rain", 66: "Freezing rain", 67: "Freezing rain",
  71: "Light snow", 73: "Snow", 75: "Heavy snow", 80: "Rain showers", 81: "Rain showers",
  82: "Violent showers", 95: "Thunderstorm", 96: "Thunderstorm with hail", 99: "Thunderstorm with hail",
};
export const weatherLabel = (code: number) => WEATHER_CODES[code] ?? "Mixed weather";

export function fmtDay(ms: number, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: tz }).format(ms);
}
export function fmtTime(ms: number, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: tz }).format(ms);
}
export function fmtHour(ms: number, tz: string) {
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", timeZone: tz }).format(ms);
}
