"""AgriClimate AI — Flask + SQLite backend.

Run:  python app.py   → open http://localhost:5000
"""
from __future__ import annotations

import base64
import json
import os
import re
import sqlite3
import time
from datetime import datetime, timezone
from pathlib import Path

from flask import Flask, g, jsonify, request, send_from_directory
from flask_cors import CORS

import agri
import weather

BASE = Path(__file__).parent
DB_PATH = os.environ.get("AGRI_DB", str(BASE / "agriclimate.db"))
VAPID_PEM = BASE / "vapid_private.pem"
VAPID_SUB = os.environ.get("VAPID_SUBJECT", "mailto:alerts@agriclimate.app")
UUID_RE = re.compile(r"^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$", re.I)

app = Flask(__name__, static_folder="static", static_url_path="")
CORS(app)


# ---------------- Database ----------------
def connect() -> sqlite3.Connection:
    con = sqlite3.connect(DB_PATH)
    con.row_factory = sqlite3.Row
    return con


def db() -> sqlite3.Connection:
    if "db" not in g:
        g.db = connect()
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    con = g.pop("db", None)
    if con:
        con.close()


def init_db():
    with connect() as con:
        con.executescript((BASE / "schema.sql").read_text())


# ---------------- VAPID keys for Web Push ----------------
def vapid_public_key() -> str:
    from cryptography.hazmat.primitives import serialization
    from py_vapid import Vapid01

    if not VAPID_PEM.exists():
        v = Vapid01()
        v.generate_keys()
        v.save_key(str(VAPID_PEM))
    v = Vapid01.from_file(str(VAPID_PEM))
    raw = v.public_key.public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint)
    return base64.urlsafe_b64encode(raw).decode().rstrip("=")


def send_push(sub: sqlite3.Row, payload: dict) -> str:
    from pywebpush import WebPushException, webpush

    try:
        webpush(
            subscription_info={"endpoint": sub["endpoint"], "keys": {"p256dh": sub["p256dh"], "auth": sub["auth"]}},
            data=json.dumps(payload),
            vapid_private_key=str(VAPID_PEM),
            vapid_claims={"sub": VAPID_SUB},
            ttl=3 * 3600,
        )
        return "ok"
    except WebPushException as e:
        code = getattr(e.response, "status_code", None)
        print("Push failed", code, e)
        return "gone" if code in (404, 410) else "error"


# ---------------- Helpers ----------------
def bad(msg: str, code: int = 400):
    return jsonify({"error": msg}), code


def device_id_from(src: dict) -> str | None:
    d = str(src.get("device_id", ""))
    return d if UUID_RE.match(d) else None


def profile_json(row) -> dict | None:
    if not row:
        return None
    return {
        "name": row["name"], "phone": row["phone"], "location_name": row["location_name"],
        "latitude": row["latitude"], "longitude": row["longitude"], "crop_type": row["crop_type"],
        "soil_type": row["soil_type"], "farm_size_acres": row["farm_size_acres"], "soil_moisture": row["soil_moisture"],
    }


DEFAULT_FARM = {
    "name": "", "phone": "", "location_name": "Nagpur, Maharashtra (default)", "latitude": 21.1458, "longitude": 79.0882,
    "crop_type": "cotton", "soil_type": "loam", "farm_size_acres": 2, "soil_moisture": None,
}


def insights(farm: dict) -> dict:
    f = weather.get_forecast(farm["latitude"], farm["longitude"])
    soil = farm["soil_moisture"] if farm["soil_moisture"] is not None else f["soil_moisture"]
    rain = weather.next_48h(f)
    irrigation = agri.recommend_irrigation(
        farm["crop_type"], farm["soil_type"], soil if soil is not None else agri.FALLBACK_SOIL_MOISTURE, rain["rain_mm"], rain["max_prob"]
    )
    irrigation["litres"] = round(irrigation["amount_mm"] * agri.LITRES_PER_MM_PER_ACRE * farm["farm_size_acres"])
    drought = agri.assess_drought(**weather.drought_inputs(f, soil))
    drought["advice"] = agri.DROUGHT_ADVICE[drought["level"]]
    return {
        "farm": farm, "forecast": f, "rain_48h": rain, "soil_moisture": soil,
        "soil_moisture_source": "you entered" if farm["soil_moisture"] is not None else "weather model estimate",
        "irrigation": irrigation, "drought": drought, "alerts": agri.detect_hourly_alerts(f["hourly"]),
    }


# ---------------- API ----------------
@app.get("/api/health")
def health():
    return jsonify({"ok": True})


@app.get("/api/profile")
def get_profile():
    dev = device_id_from(request.args)
    if not dev:
        return bad("device_id must be a UUID")
    row = db().execute("SELECT * FROM farmer_profiles WHERE device_id = ?", (dev,)).fetchone()
    return jsonify({"profile": profile_json(row)})


@app.post("/api/profile")
def save_profile():
    b = request.get_json(silent=True) or {}
    dev = device_id_from(b)
    if not dev:
        return bad("device_id must be a UUID")
    try:
        lat, lon = float(b["latitude"]), float(b["longitude"])
        size = float(b["farm_size_acres"])
        moist = None if b.get("soil_moisture") in (None, "") else float(b["soil_moisture"])
    except (KeyError, TypeError, ValueError):
        return bad("latitude, longitude and farm_size_acres must be numbers")
    if not (-90 <= lat <= 90 and -180 <= lon <= 180):
        return bad("Invalid location")
    if not (0.1 <= size <= 10000):
        return bad("Farm size must be between 0.1 and 10,000 acres")
    if moist is not None and not (0 <= moist <= 60):
        return bad("Soil moisture must be between 0 and 60%")
    if b.get("crop_type") not in agri.CROPS or b.get("soil_type") not in agri.SOILS:
        return bad("Unknown crop or soil type")
    vals = (
        dev, str(b.get("name", ""))[:80], str(b.get("phone", ""))[:20], str(b.get("location_name", "My farm"))[:120],
        lat, lon, b["crop_type"], b["soil_type"], size, moist,
    )
    con = db()
    con.execute(
        """INSERT INTO farmer_profiles (device_id,name,phone,location_name,latitude,longitude,crop_type,soil_type,farm_size_acres,soil_moisture)
           VALUES (?,?,?,?,?,?,?,?,?,?)
           ON CONFLICT(device_id) DO UPDATE SET name=excluded.name, phone=excluded.phone, location_name=excluded.location_name,
             latitude=excluded.latitude, longitude=excluded.longitude, crop_type=excluded.crop_type, soil_type=excluded.soil_type,
             farm_size_acres=excluded.farm_size_acres, soil_moisture=excluded.soil_moisture, updated_at=CURRENT_TIMESTAMP""",
        vals,
    )
    con.execute(
        "UPDATE push_subscriptions SET latitude=?, longitude=?, location_name=? WHERE device_id=?", (lat, lon, vals[3], dev)
    )
    con.commit()
    row = con.execute("SELECT * FROM farmer_profiles WHERE device_id = ?", (dev,)).fetchone()
    return jsonify({"profile": profile_json(row)})


@app.get("/api/insights")
def get_insights():
    """Everything the pages need: forecast, irrigation advice, drought level and upcoming alerts."""
    dev = device_id_from(request.args)
    row = db().execute("SELECT * FROM farmer_profiles WHERE device_id = ?", (dev,)).fetchone() if dev else None
    farm = profile_json(row) or DEFAULT_FARM
    out = insights(farm)
    out["has_profile"] = row is not None
    out["crops"] = agri.CROPS
    out["soils"] = agri.SOILS
    return jsonify(out)


@app.get("/api/push/public-key")
def push_key():
    return jsonify({"public_key": vapid_public_key()})


@app.post("/api/push/subscribe")
def push_subscribe():
    b = request.get_json(silent=True) or {}
    dev = device_id_from(b)
    ep = str(b.get("endpoint", ""))
    if not dev or not ep.startswith("https://") or len(ep) > 1000 or not b.get("p256dh") or not b.get("auth"):
        return bad("Invalid subscription")
    prof = db().execute("SELECT * FROM farmer_profiles WHERE device_id = ?", (dev,)).fetchone()
    farm = profile_json(prof) or DEFAULT_FARM
    con = db()
    con.execute(
        """INSERT INTO push_subscriptions (device_id, endpoint, p256dh, auth, latitude, longitude, location_name)
           VALUES (?,?,?,?,?,?,?)
           ON CONFLICT(endpoint) DO UPDATE SET device_id=excluded.device_id, p256dh=excluded.p256dh, auth=excluded.auth,
             latitude=excluded.latitude, longitude=excluded.longitude, location_name=excluded.location_name""",
        (dev, ep, str(b["p256dh"])[:200], str(b["auth"])[:100], farm["latitude"], farm["longitude"], farm["location_name"]),
    )
    con.commit()
    return jsonify({"ok": True})


@app.post("/api/push/unsubscribe")
def push_unsubscribe():
    b = request.get_json(silent=True) or {}
    dev = device_id_from(b)
    if not dev:
        return bad("device_id must be a UUID")
    db().execute("DELETE FROM push_subscriptions WHERE device_id=? AND endpoint=?", (dev, str(b.get("endpoint", ""))))
    db().commit()
    return jsonify({"ok": True})


@app.post("/api/push/test")
def push_test():
    b = request.get_json(silent=True) or {}
    dev = device_id_from(b)
    if not dev:
        return bad("device_id must be a UUID")
    con = db()
    subs = con.execute("SELECT * FROM push_subscriptions WHERE device_id=?", (dev,)).fetchall()
    sent = 0
    for s in subs:
        r = send_push(s, {"title": "✅ AgriClimate AI test alert",
                          "body": "Notifications work! You'll get warnings 2–3 hours before heavy rain, storms, strong wind or extreme heat.",
                          "url": "/", "tag": "test"})
        if r == "ok":
            sent += 1
        if r == "gone":
            con.execute("DELETE FROM push_subscriptions WHERE id=?", (s["id"],))
    if sent:
        con.execute(
            "INSERT INTO alert_log (device_id, alert_type, title, message, event_time, dedupe_key, delivered) VALUES (?,?,?,?,?,?,1)",
            (dev, "test", "Test notification", "Notifications are working on this device.",
             datetime.now(timezone.utc).isoformat(), f"test:{dev}:{time.time()}"),
        )
    con.commit()
    return jsonify({"sent": sent, "subscriptions": len(subs)})


@app.get("/api/alerts/history")
def alert_history():
    dev = device_id_from(request.args)
    if not dev:
        return bad("device_id must be a UUID")
    rows = db().execute(
        "SELECT * FROM alert_log WHERE device_id=? ORDER BY created_at DESC, id DESC LIMIT 20", (dev,)
    ).fetchall()
    return jsonify({"history": [dict(r) for r in rows]})


# ---------------- Hourly alert job ----------------
def check_weather_alerts() -> dict:
    """Checks every subscribed farm and pushes alerts ~2–3 h before dangerous weather."""
    con = connect()
    subs = con.execute("SELECT * FROM push_subscriptions LIMIT 1000").fetchall()
    groups: dict[str, list] = {}
    for s in subs:
        groups.setdefault(f"{s['latitude']:.2f},{s['longitude']:.2f}", []).append(s)
    now = time.time() * 1000
    sent = 0
    for key, members in groups.items():
        lat, lon = map(float, key.split(","))
        try:
            f = weather.fetch_forecast(lat, lon)  # never alert from demo data
        except Exception as err:  # noqa: BLE001
            print("Forecast failed for", key, err)
            continue
        due = agri.alerts_due_for_push(agri.detect_hourly_alerts(f["hourly"][:8]), now)
        for s in members:
            for a in due:
                at = datetime.fromtimestamp(a["start"] / 1000).strftime("%I:%M %p")
                body = f"Expected around {at}" + (f" near {s['location_name']}" if s["location_name"] else "") + f". {a['advice']}"
                cur = con.execute(
                    "INSERT OR IGNORE INTO alert_log (device_id, alert_type, title, message, event_time, dedupe_key) VALUES (?,?,?,?,?,?)",
                    (s["device_id"], a["type"], a["title"], body,
                     datetime.fromtimestamp(a["start"] / 1000, timezone.utc).isoformat(), agri.alert_dedupe_key(s["id"], a)),
                )
                if cur.rowcount == 0:
                    continue  # already warned
                r = send_push(s, {"title": f"⚠️ {a['title']}", "body": body, "url": "/", "tag": a["type"]})
                if r == "ok":
                    sent += 1
                    con.execute("UPDATE alert_log SET delivered=1 WHERE id=?", (cur.lastrowid,))
                if r == "gone":
                    con.execute("DELETE FROM push_subscriptions WHERE id=?", (s["id"],))
            con.execute("UPDATE push_subscriptions SET last_checked_at=CURRENT_TIMESTAMP WHERE id=?", (s["id"],))
        con.commit()
    con.close()
    return {"ok": True, "locations": len(groups), "sent": sent}


@app.post("/api/jobs/check-weather-alerts")
def run_job():
    token = os.environ.get("CRON_TOKEN")
    if token and request.headers.get("Authorization") != f"Bearer {token}":
        return bad("Unauthorized", 401)
    return jsonify(check_weather_alerts())


# ---------------- Frontend ----------------
@app.get("/")
def index():
    return send_from_directory(app.static_folder, "index.html")


def start_scheduler():
    from apscheduler.schedulers.background import BackgroundScheduler

    sched = BackgroundScheduler(daemon=True)
    sched.add_job(check_weather_alerts, "cron", minute=5, id="weather-alerts")
    sched.start()
    print("Hourly weather alert check scheduled (minute 5 of every hour).")


init_db()

if __name__ == "__main__":
    vapid_public_key()  # create keys on first run
    start_scheduler()
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False)
