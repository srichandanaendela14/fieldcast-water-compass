-- AgriClimate AI — SQLite schema (created automatically on first run)
CREATE TABLE IF NOT EXISTS farmer_profiles (
  device_id       TEXT PRIMARY KEY,
  name            TEXT NOT NULL DEFAULT '',
  phone           TEXT NOT NULL DEFAULT '',
  location_name   TEXT NOT NULL DEFAULT '',
  latitude        REAL NOT NULL,
  longitude       REAL NOT NULL,
  crop_type       TEXT NOT NULL,
  soil_type       TEXT NOT NULL,
  farm_size_acres REAL NOT NULL,
  soil_moisture   REAL,
  updated_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS push_subscriptions (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id       TEXT NOT NULL,
  endpoint        TEXT NOT NULL UNIQUE,
  p256dh          TEXT NOT NULL,
  auth            TEXT NOT NULL,
  latitude        REAL NOT NULL,
  longitude       REAL NOT NULL,
  location_name   TEXT NOT NULL DEFAULT '',
  last_checked_at TEXT,
  created_at      TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS alert_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  device_id   TEXT NOT NULL,
  alert_type  TEXT NOT NULL,
  title       TEXT NOT NULL,
  message     TEXT NOT NULL,
  event_time  TEXT NOT NULL,
  dedupe_key  TEXT NOT NULL UNIQUE,
  delivered   INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS idx_alert_device ON alert_log(device_id, created_at);
