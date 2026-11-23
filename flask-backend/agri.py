"""Farm decision rules (same rules as the React app's src/lib/agri.ts)."""
from __future__ import annotations

import math

CROPS = {
    "rice": {"label": "Rice / Paddy", "min_moisture": 35, "water_need_mm": 7},
    "sugarcane": {"label": "Sugarcane", "min_moisture": 30, "water_need_mm": 6},
    "vegetables": {"label": "Vegetables", "min_moisture": 28, "water_need_mm": 5},
    "maize": {"label": "Maize", "min_moisture": 25, "water_need_mm": 5},
    "cotton": {"label": "Cotton", "min_moisture": 20, "water_need_mm": 5},
    "wheat": {"label": "Wheat", "min_moisture": 22, "water_need_mm": 4},
    "pulses": {"label": "Pulses", "min_moisture": 18, "water_need_mm": 3.5},
}
SOILS = {
    "sandy": {"label": "Sandy (drains fast)", "moisture_adjust": -3},
    "loam": {"label": "Loam (balanced)", "moisture_adjust": 0},
    "clay": {"label": "Clay (holds water)", "moisture_adjust": 5},
}
LITRES_PER_MM_PER_ACRE = 4047
RELIABLE_RAIN_PROBABILITY = 60
FALLBACK_SOIL_MOISTURE = 25


# ---------------- Smart irrigation ----------------
def recommend_irrigation(crop: str, soil: str, soil_moisture: float, rain_48h_mm: float, rain_prob_48h: float) -> dict:
    c = CROPS[crop]
    threshold = c["min_moisture"] + SOILS[soil]["moisture_adjust"]
    need2d = c["water_need_mm"] * 2
    reliable = rain_prob_48h >= RELIABLE_RAIN_PROBABILITY
    rain = max(0.0, rain_48h_mm)
    m = soil_moisture
    reasons = [
        f"Soil moisture is {m:.0f}% (your crop needs at least {threshold}%).",
        f"Expected rain in the next 2 days: {rain:.1f} mm ({rain_prob_48h:.0f}% chance).",
        f"{c['label']} uses about {c['water_need_mm']} mm of water per day.",
    ]

    def out(status, title, amount=0):
        return {"status": status, "title": title, "amount_mm": amount, "threshold": threshold, "reasons": reasons}

    if m >= threshold + 10:
        return out("not_needed", "No irrigation needed")
    if reliable and rain >= need2d:
        return out("skip_rain", "Skip irrigation — rain is coming")
    if m < threshold:
        return out("irrigate_now", "Irrigate today", round(max(c["water_need_mm"], need2d - (rain if reliable else 0))))
    if reliable and rain >= c["water_need_mm"]:
        return out("skip_rain", "Wait — rain should cover it")
    return out("irrigate_soon", "Plan light irrigation in 1–2 days", round(max(c["water_need_mm"], need2d - rain)))


# ---------------- Drought warning ----------------
def drought_level_from_score(score: float) -> str:
    if score < 30:
        return "Low"
    if score < 50:
        return "Moderate"
    if score < 70:
        return "High"
    return "Severe"


def _clamp01(v: float) -> float:
    return min(1.0, max(0.0, v))


def assess_drought(past30_rain, past30_et0, next7_rain, next7_et0, soil_moisture, avg_max_temp_next7, dry_days_streak) -> dict:
    rain = past30_rain + next7_rain
    evap = max(1.0, past30_et0 + next7_et0)
    ratio = rain / evap
    deficit = _clamp01(1 - ratio) * 60
    dry = (min(dry_days_streak, 20) / 20) * 15
    heat = _clamp01((avg_max_temp_next7 - 32) / 8) * 10
    soil = 0 if soil_moisture is None else _clamp01((25 - soil_moisture) / 20) * 15
    score = round(deficit + dry + heat + soil)
    reasons = [
        f"Rain over 37 days (30 past + 7 ahead) is {round(ratio * 100)}% of what the land loses to evaporation.",
        f"{dry_days_streak} dry day{'' if dry_days_streak == 1 else 's'} in a row.",
        f"Average high temperature next week: {avg_max_temp_next7:.0f}°C.",
    ]
    if soil_moisture is not None:
        reasons.append(f"Soil moisture: {soil_moisture:.0f}%.")
    return {"level": drought_level_from_score(score), "score": score, "water_ratio": ratio, "reasons": reasons}


DROUGHT_ADVICE = {
    "Low": ["Conditions are normal.", "Keep your usual irrigation schedule."],
    "Moderate": ["Water early morning or evening to reduce evaporation.", "Add mulch (straw, crop residue) to keep soil moist."],
    "High": [
        "Prioritise water for crops at flowering or fruiting stage.",
        "Use drip or furrow irrigation instead of flooding.",
        "Delay new sowing until rain returns.",
    ],
    "Severe": [
        "Save stored water for drinking, livestock and critical crops.",
        "Consider short-duration, drought-tolerant crops (millets, pulses).",
        "Contact your local agriculture office about drought relief.",
    ],
}

# ---------------- Weather alerts ----------------
THRESHOLDS = {"heavy_rain_mm_per_hour": 7.5, "wind_gust_kmh": 50, "wind_speed_kmh": 40, "heat_c": 40, "cold_c": 2}
THUNDERSTORM_CODES = {95, 96, 99}
HEAVY_RAIN_CODES = {65, 82}
HOUR_MS = 3_600_000
PUSH_LEAD_MIN_HOURS = 1.5
PUSH_LEAD_MAX_HOURS = 3.5

ALERT_ADVICE = {
    "heavy_rain": "Clear field drains, delay spraying and fertiliser, cover harvested produce.",
    "thunderstorm": "Stay away from open fields and tall trees. Keep animals sheltered.",
    "strong_wind": "Support tall crops, secure sheds and polyhouse covers. Do not spray.",
    "extreme_heat": "Irrigate in the evening, give shade and water to animals, avoid field work at noon.",
    "extreme_cold": "Light irrigation at night protects from frost. Cover nurseries and young plants.",
}


def _hour_types(h: dict) -> list[tuple[str, float]]:
    out = []
    if h["precipitation"] >= THRESHOLDS["heavy_rain_mm_per_hour"] or (h["weather_code"] in HEAVY_RAIN_CODES and h["precipitation"] >= 4):
        out.append(("heavy_rain", h["precipitation"]))
    if h["weather_code"] in THUNDERSTORM_CODES:
        out.append(("thunderstorm", h["weather_code"]))
    if h["wind_gusts"] >= THRESHOLDS["wind_gust_kmh"] or h["wind_speed"] >= THRESHOLDS["wind_speed_kmh"]:
        out.append(("strong_wind", max(h["wind_gusts"], h["wind_speed"])))
    if h["temperature"] >= THRESHOLDS["heat_c"]:
        out.append(("extreme_heat", h["temperature"]))
    if h["temperature"] <= THRESHOLDS["cold_c"]:
        out.append(("extreme_cold", h["temperature"]))
    return out


def _title(t: str, peak: float) -> str:
    return {
        "heavy_rain": f"Heavy rain (up to {peak:.1f} mm/hour)",
        "thunderstorm": "Thunderstorm expected",
        "strong_wind": f"Strong wind (gusts up to {round(peak)} km/h)",
        "extreme_heat": f"Extreme heat (up to {round(peak)}°C)",
        "extreme_cold": f"Extreme cold (down to {round(peak)}°C)",
    }[t]


def detect_hourly_alerts(hours: list[dict]) -> list[dict]:
    """Groups consecutive risky hours of the same type into one alert. `time` is unix ms."""
    open_: dict[str, dict] = {}
    done: list[dict] = []
    for h in hours:
        seen = set()
        for t, value in _hour_types(h):
            seen.add(t)
            cur = open_.get(t)
            if cur and h["time"] - cur["end"] <= HOUR_MS:
                cur["end"] = h["time"]
                cur["peak"] = min(cur["peak"], value) if t == "extreme_cold" else max(cur["peak"], value)
            else:
                if cur:
                    done.append(cur)
                open_[t] = {"type": t, "start": h["time"], "end": h["time"], "peak": value, "advice": ALERT_ADVICE[t]}
        for t in [k for k in open_ if k not in seen]:
            done.append(open_.pop(t))
    done.extend(open_.values())
    for a in done:
        a["title"] = _title(a["type"], a["peak"])
    return sorted(done, key=lambda a: a["start"])


def alerts_due_for_push(alerts: list[dict], now_ms: float) -> list[dict]:
    return [a for a in alerts if PUSH_LEAD_MIN_HOURS <= (a["start"] - now_ms) / HOUR_MS <= PUSH_LEAD_MAX_HOURS]


def alert_dedupe_key(subscription_id, alert: dict) -> str:
    return f"{subscription_id}:{alert['type']}:{math.floor(alert['start'] / (6 * HOUR_MS))}"
