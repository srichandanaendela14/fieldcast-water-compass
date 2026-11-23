"""Open-Meteo client (free, no key) with clearly-labelled demo fallback."""
from __future__ import annotations

import math
import time

import requests

HOURLY = "temperature_2m,precipitation,precipitation_probability,weather_code,wind_speed_10m,wind_gusts_10m,soil_moisture_3_to_9cm"
DAILY = "precipitation_sum,precipitation_probability_max,temperature_2m_max,temperature_2m_min,et0_fao_evapotranspiration,weather_code"
CURRENT = "temperature_2m,relative_humidity_2m,precipitation,weather_code,wind_speed_10m"


def _n(v, d=0.0):
    return v if isinstance(v, (int, float)) and not (isinstance(v, float) and math.isnan(v)) else d


def fetch_forecast(lat: float, lon: float) -> dict:
    params = {
        "latitude": f"{lat:.4f}", "longitude": f"{lon:.4f}", "hourly": HOURLY, "daily": DAILY, "current": CURRENT,
        "timezone": "auto", "timeformat": "unixtime", "past_days": 30, "forecast_days": 7, "wind_speed_unit": "kmh",
    }
    r = requests.get("https://api.open-meteo.com/v1/forecast", params=params, timeout=12)
    r.raise_for_status()
    return parse_open_meteo(r.json(), lat, lon)


def parse_open_meteo(j: dict, lat: float, lon: float, now_ms: float | None = None) -> dict:
    now = now_ms or time.time() * 1000
    d, h = j["daily"], j["hourly"]
    days = [
        {
            "time": t * 1000, "rain_sum": _n(d["precipitation_sum"][i]), "rain_probability": _n(d["precipitation_probability_max"][i]),
            "temp_max": _n(d["temperature_2m_max"][i]), "temp_min": _n(d["temperature_2m_min"][i]),
            "et0": _n(d["et0_fao_evapotranspiration"][i]), "weather_code": _n(d["weather_code"][i]),
        }
        for i, t in enumerate(d["time"])
    ]
    today = next((i for i, x in enumerate(days) if x["time"] <= now and (i + 1 == len(days) or days[i + 1]["time"] > now)), max(0, len(days) - 7))
    hours = []
    for i, t in enumerate(h["time"]):
        soil = (h.get("soil_moisture_3_to_9cm") or [None] * len(h["time"]))[i]
        hours.append({
            "time": t * 1000, "temperature": _n(h["temperature_2m"][i]), "precipitation": _n(h["precipitation"][i]),
            "precipitation_probability": _n((h.get("precipitation_probability") or [0] * len(h["time"]))[i]),
            "weather_code": _n(h["weather_code"][i]), "wind_speed": _n(h["wind_speed_10m"][i]),
            "wind_gusts": _n((h.get("wind_gusts_10m") or [0] * len(h["time"]))[i]),
            "soil": soil * 100 if isinstance(soil, (int, float)) else None,
        })
    start = next((i for i, x in enumerate(hours) if x["time"] + 3_600_000 > now), 0)
    upcoming = hours[start:start + 72]
    soil = upcoming[0]["soil"] if upcoming else None
    c = j.get("current") or {}
    return {
        "source": "live", "timezone": j.get("timezone", "UTC"), "latitude": lat, "longitude": lon, "fetched_at": now,
        "current": {
            "temperature": _n(c.get("temperature_2m"), upcoming[0]["temperature"] if upcoming else 0),
            "humidity": _n(c.get("relative_humidity_2m"), 60), "precipitation": _n(c.get("precipitation")),
            "weather_code": _n(c.get("weather_code")), "wind_speed": _n(c.get("wind_speed_10m")),
        },
        "daily": days[today:today + 7],
        "past_daily": days[:today],
        "hourly": [{k: v for k, v in x.items() if k != "soil"} for x in upcoming],
        "soil_moisture": None if soil is None else round(soil, 1),
    }


def demo_forecast(lat: float, lon: float) -> dict:
    """Used ONLY when live data is unavailable. Marked with source='demo'."""
    now = time.time() * 1000
    day0 = now - now % 86_400_000
    rain = [0, 2.4, 11.8, 6.2, 0, 0, 1.1]
    days = [{"time": day0 + i * 86_400_000, "rain_sum": r, "rain_probability": min(95, 15 + r * 6), "temp_max": 33 - r / 4,
             "temp_min": 23, "et0": 4.8, "weather_code": 63 if r > 5 else 2} for i, r in enumerate(rain)]
    past = [{"time": day0 - (30 - i) * 86_400_000, "rain_sum": 3 if i % 6 == 0 else 0, "rain_probability": 20, "temp_max": 34,
             "temp_min": 24, "et0": 5, "weather_code": 1} for i in range(30)]
    hourly = []
    for i in range(72):
        t = now - now % 3_600_000 + i * 3_600_000
        storm = 40 <= i <= 42
        hourly.append({"time": t, "temperature": 27 + 5 * math.sin((i - 9) / 24 * 2 * math.pi), "precipitation": 9.0 if storm else 0.0,
                       "precipitation_probability": 85 if storm else 15, "weather_code": 95 if storm else 2,
                       "wind_speed": 12, "wind_gusts": 55 if storm else 20})
    return {"source": "demo", "timezone": "Asia/Kolkata", "latitude": lat, "longitude": lon, "fetched_at": now,
            "current": {"temperature": 29, "humidity": 64, "precipitation": 0, "weather_code": 2, "wind_speed": 11},
            "daily": days, "past_daily": past, "hourly": hourly, "soil_moisture": 22.0}


def get_forecast(lat: float, lon: float) -> dict:
    try:
        return fetch_forecast(lat, lon)
    except Exception as err:  # noqa: BLE001
        print("Live weather unavailable, using DEMO data:", err)
        return demo_forecast(lat, lon)


def next_48h(f: dict) -> dict:
    hrs = f["hourly"][:48]
    return {"rain_mm": round(sum(x["precipitation"] for x in hrs), 1),
            "max_prob": max((x["precipitation_probability"] for x in hrs), default=0)}


def drought_inputs(f: dict, soil_moisture):
    dry = 0
    for d in reversed(f["past_daily"]):
        if d["rain_sum"] < 1:
            dry += 1
        else:
            break
    avg_max = sum(d["temp_max"] for d in f["daily"]) / len(f["daily"]) if f["daily"] else 30
    return dict(
        past30_rain=sum(d["rain_sum"] for d in f["past_daily"]), past30_et0=sum(d["et0"] for d in f["past_daily"]),
        next7_rain=sum(d["rain_sum"] for d in f["daily"]), next7_et0=sum(d["et0"] for d in f["daily"]),
        soil_moisture=soil_moisture, avg_max_temp_next7=avg_max, dry_days_streak=dry,
    )
