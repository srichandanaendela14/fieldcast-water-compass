// App server functions. There is no login: each phone/browser gets a random device id
// (an unguessable UUID) and its data is looked up by that id on the server only.
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { CROP_TYPES, SOIL_TYPES } from "./agri";

const deviceSchema = z.object({ deviceId: z.string().uuid() });

const profileSchema = z.object({
  deviceId: z.string().uuid(),
  name: z.string().trim().max(80),
  phone: z.string().trim().max(20),
  locationName: z.string().trim().max(120),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  cropType: z.enum(CROP_TYPES as [string, ...string[]]),
  soilType: z.enum(SOIL_TYPES as [string, ...string[]]),
  farmSizeAcres: z.number().min(0.1).max(10000),
  soilMoisture: z.number().min(0).max(60).nullable(),
});

export type FarmProfileInput = z.infer<typeof profileSchema>;

export interface FarmProfile {
  name: string;
  phone: string;
  locationName: string;
  latitude: number;
  longitude: number;
  cropType: string;
  soilType: string;
  farmSizeAcres: number;
  soilMoisture: number | null;
}

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function toProfile(row: any): FarmProfile {
  return {
    name: row.name,
    phone: row.phone,
    locationName: row.location_name,
    latitude: row.latitude,
    longitude: row.longitude,
    cropType: row.crop_type,
    soilType: row.soil_type,
    farmSizeAcres: Number(row.farm_size_acres),
    soilMoisture: row.soil_moisture == null ? null : Number(row.soil_moisture),
  };
}

export const getFarmProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => deviceSchema.parse(d))
  .handler(async ({ data }): Promise<FarmProfile | null> => {
    const db = await admin();
    const { data: row, error } = await db.from("farmer_profiles").select("*").eq("device_id", data.deviceId).maybeSingle();
    if (error) throw new Error("Could not load profile");
    return row ? toProfile(row) : null;
  });

export const saveFarmProfile = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => profileSchema.parse(d))
  .handler(async ({ data }): Promise<FarmProfile> => {
    const db = await admin();
    const { data: row, error } = await db
      .from("farmer_profiles")
      .upsert(
        {
          device_id: data.deviceId,
          name: data.name,
          phone: data.phone,
          location_name: data.locationName,
          latitude: data.latitude,
          longitude: data.longitude,
          crop_type: data.cropType,
          soil_type: data.soilType,
          farm_size_acres: data.farmSizeAcres,
          soil_moisture: data.soilMoisture,
        },
        { onConflict: "device_id" },
      )
      .select("*")
      .single();
    if (error) throw new Error("Could not save profile");
    // Keep alert location in sync with the farm location.
    await db
      .from("push_subscriptions")
      .update({ latitude: data.latitude, longitude: data.longitude, location_name: data.locationName })
      .eq("device_id", data.deviceId);
    return toProfile(row);
  });

export const getPushPublicKey = createServerFn({ method: "GET" }).handler(async () => {
  const { getVapidKeys } = await import("./push.server");
  return { publicKey: (await getVapidKeys()).publicKey };
});

const subscribeSchema = z.object({
  deviceId: z.string().uuid(),
  endpoint: z.string().url().max(1000).startsWith("https://"),
  p256dh: z.string().min(10).max(200),
  auth: z.string().min(5).max(100),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  locationName: z.string().max(120),
});

export const savePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => subscribeSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { error } = await db.from("push_subscriptions").upsert(
      {
        device_id: data.deviceId,
        endpoint: data.endpoint,
        p256dh: data.p256dh,
        auth: data.auth,
        latitude: data.latitude,
        longitude: data.longitude,
        location_name: data.locationName,
      },
      { onConflict: "endpoint" },
    );
    if (error) throw new Error("Could not save notification settings");
    return { ok: true };
  });

export const removePushSubscription = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ deviceId: z.string().uuid(), endpoint: z.string().max(1000) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    await db.from("push_subscriptions").delete().eq("device_id", data.deviceId).eq("endpoint", data.endpoint);
    return { ok: true };
  });

export const sendTestPush = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => deviceSchema.parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { sendPush } = await import("./push.server");
    const { data: subs } = await db.from("push_subscriptions").select("*").eq("device_id", data.deviceId);
    let sent = 0;
    for (const s of subs ?? []) {
      const r = await sendPush(s, {
        title: "✅ AgriClimate AI test alert",
        body: "Notifications work! You'll get warnings about 2–3 hours before heavy rain, storms, strong wind or extreme heat.",
        url: "/alerts",
        tag: "test",
      });
      if (r === "ok") sent++;
      if (r === "gone") await db.from("push_subscriptions").delete().eq("id", s.id);
    }
    if (sent > 0) {
      await db.from("alert_log").insert({
        device_id: data.deviceId,
        alert_type: "test",
        title: "Test notification",
        message: "Notifications are working on this device.",
        event_time: new Date().toISOString(),
        dedupe_key: `test:${data.deviceId}:${Date.now()}`,
        delivered: true,
      });
    }
    return { sent, subscriptions: subs?.length ?? 0 };
  });

export interface AlertHistoryItem {
  id: string;
  type: string;
  title: string;
  message: string;
  eventTime: string;
  createdAt: string;
  delivered: boolean;
}

export const getAlertHistory = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => deviceSchema.parse(d))
  .handler(async ({ data }): Promise<AlertHistoryItem[]> => {
    const db = await admin();
    const { data: rows } = await db
      .from("alert_log")
      .select("id, alert_type, title, message, event_time, created_at, delivered")
      .eq("device_id", data.deviceId)
      .order("created_at", { ascending: false })
      .limit(20);
    return (rows ?? []).map((r) => ({
      id: r.id,
      type: r.alert_type,
      title: r.title,
      message: r.message,
      eventTime: r.event_time,
      createdAt: r.created_at,
      delivered: r.delivered,
    }));
  });
