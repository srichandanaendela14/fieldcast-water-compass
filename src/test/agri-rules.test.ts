import { describe, expect, it } from "vitest";
import {
  alertsDueForPush,
  assessDrought,
  detectHourlyAlerts,
  droughtLevelFromScore,
  recommendIrrigation,
  type HourPoint,
} from "@/lib/agri";

const HOUR = 3_600_000;
const calm = (i: number, over: Partial<HourPoint> = {}): HourPoint => ({
  time: i * HOUR,
  temperature: 28,
  precipitation: 0,
  precipitationProbability: 10,
  weatherCode: 1,
  windSpeed: 10,
  windGusts: 15,
  ...over,
});

describe("Smart irrigation", () => {
  it("says irrigate today when soil is below the crop's need and no rain is coming", () => {
    const a = recommendIrrigation({ crop: "cotton", soil: "loam", soilMoisture: 12, rainNext48hMm: 0, rainProbNext48h: 10 });
    expect(a.status).toBe("irrigate_now");
    expect(a.amountMm).toBe(10); // cotton 5 mm/day x 2 days
  });

  it("says skip irrigation when likely rain covers two days of water", () => {
    const a = recommendIrrigation({ crop: "cotton", soil: "loam", soilMoisture: 12, rainNext48hMm: 15, rainProbNext48h: 80 });
    expect(a.status).toBe("skip_rain");
  });

  it("ignores rain that is unlikely (below 60% chance)", () => {
    const a = recommendIrrigation({ crop: "cotton", soil: "loam", soilMoisture: 12, rainNext48hMm: 15, rainProbNext48h: 40 });
    expect(a.status).toBe("irrigate_now");
  });

  it("says no irrigation needed when soil is very moist", () => {
    const a = recommendIrrigation({ crop: "wheat", soil: "loam", soilMoisture: 40, rainNext48hMm: 0, rainProbNext48h: 0 });
    expect(a.status).toBe("not_needed");
  });

  it("clay soil lowers the moisture a crop needs less than sandy soil", () => {
    const sandy = recommendIrrigation({ crop: "rice", soil: "sandy", soilMoisture: 34, rainNext48hMm: 0, rainProbNext48h: 0 });
    const clay = recommendIrrigation({ crop: "rice", soil: "clay", soilMoisture: 34, rainNext48hMm: 0, rainProbNext48h: 0 });
    expect(sandy.threshold).toBe(32);
    expect(clay.threshold).toBe(40);
    expect(clay.status).toBe("irrigate_now");
  });
});

describe("Drought warning levels", () => {
  it("maps scores to Low, Moderate, High and Severe", () => {
    expect(droughtLevelFromScore(29)).toBe("Low");
    expect(droughtLevelFromScore(30)).toBe("Moderate");
    expect(droughtLevelFromScore(50)).toBe("High");
    expect(droughtLevelFromScore(70)).toBe("Severe");
  });

  it("gives Low risk when rain is more than evaporation", () => {
    const d = assessDrought({ past30RainMm: 200, past30Et0Mm: 120, next7RainMm: 40, next7Et0Mm: 30, soilMoisture: 35, avgMaxTempNext7: 30, dryDaysStreak: 0 });
    expect(d.level).toBe("Low");
  });

  it("gives Severe risk with no rain, heat, long dry spell and dry soil", () => {
    const d = assessDrought({ past30RainMm: 0, past30Et0Mm: 180, next7RainMm: 0, next7Et0Mm: 45, soilMoisture: 8, avgMaxTempNext7: 42, dryDaysStreak: 30 });
    expect(d.level).toBe("Severe");
  });
});

describe("Weather alerts", () => {
  it("detects heavy rain at 7.5 mm or more per hour and groups the hours", () => {
    const hours = [calm(0), calm(1, { precipitation: 8 }), calm(2, { precipitation: 12 }), calm(3)];
    const alerts = detectHourlyAlerts(hours);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]?.type).toBe("heavy_rain");
    expect(alerts[0]?.peak).toBe(12);
  });

  it("detects thunderstorms, gusts of 50 km/h, 40°C heat and 2°C cold", () => {
    const types = detectHourlyAlerts([
      calm(0, { weatherCode: 95 }),
      calm(2, { windGusts: 50 }),
      calm(4, { temperature: 40 }),
      calm(6, { temperature: 2 }),
    ]).map((a) => a.type);
    expect(types).toEqual(["thunderstorm", "strong_wind", "extreme_heat", "extreme_cold"]);
  });

  it("does not alert in calm weather", () => {
    expect(detectHourlyAlerts([calm(0), calm(1), calm(2)])).toEqual([]);
  });

  it("sends the phone push only when the event starts about 2–3 hours from now", () => {
    const now = 0;
    const alerts = detectHourlyAlerts([calm(1, { weatherCode: 95 }), calm(5, { temperature: 41 })]);
    expect(alertsDueForPush(alerts, now)).toEqual([]);
    const at2h = detectHourlyAlerts([calm(2, { weatherCode: 95 })]);
    expect(alertsDueForPush(at2h, now)).toHaveLength(1);
    const at3h = detectHourlyAlerts([calm(3, { weatherCode: 95 })]);
    expect(alertsDueForPush(at3h, now)).toHaveLength(1);
  });
});
