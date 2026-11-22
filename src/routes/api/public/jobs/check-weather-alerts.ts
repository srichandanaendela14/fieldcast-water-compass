// Hourly job: checks the hourly forecast for every subscribed farm and sends a push
// about 2–3 hours before heavy rain, thunderstorms, strong wind or extreme temperatures.
import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";
import { alertDedupeKey, alertsDueForPush, detectHourlyAlerts } from "@/lib/agri";
import { fetchForecast, fmtTime } from "@/lib/weather";

export const Route = createFileRoute("/api/public/jobs/check-weather-alerts")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;

        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { sendPush } = await import("@/lib/push.server");
        const { data: subs, error } = await db.from("push_subscriptions").select("*").limit(1000);
        if (error) return Response.json({ ok: false }, { status: 500 });

        // Group by ~1 km grid so nearby farms share one forecast request.
        const groups = new Map<string, typeof subs>();
        for (const s of subs ?? []) {
          const key = `${s.latitude.toFixed(2)},${s.longitude.toFixed(2)}`;
          groups.set(key, [...(groups.get(key) ?? []), s]);
        }

        const now = Date.now();
        let sent = 0;
        let checked = 0;
        for (const [key, members] of groups) {
          const [lat, lon] = key.split(",").map(Number) as [number, number];
          let forecast;
          try {
            forecast = await fetchForecast(lat, lon);
          } catch (err) {
            console.error("Forecast failed for", key, err);
            continue; // never send alerts from demo data
          }
          checked++;
          const due = alertsDueForPush(detectHourlyAlerts(forecast.hourly.slice(0, 8)), now);
          for (const sub of members ?? []) {
            for (const alert of due) {
              const at = fmtTime(alert.start, forecast.timezone);
              const body = `Expected around ${at}${sub.location_name ? ` near ${sub.location_name}` : ""}. ${alert.advice}`;
              const { data: inserted } = await db
                .from("alert_log")
                .upsert(
                  {
                    device_id: sub.device_id,
                    alert_type: alert.type,
                    title: alert.title,
                    message: body,
                    event_time: new Date(alert.start).toISOString(),
                    dedupe_key: alertDedupeKey(sub.id, alert),
                  },
                  { onConflict: "dedupe_key", ignoreDuplicates: true },
                )
                .select("id");
              if (!inserted?.length) continue; // already warned about this event
              const r = await sendPush(sub, { title: `⚠️ ${alert.title}`, body, url: "/alerts", tag: alert.type });
              if (r === "ok") {
                sent++;
                await db.from("alert_log").update({ delivered: true }).eq("id", inserted[0]!.id);
              }
              if (r === "gone") await db.from("push_subscriptions").delete().eq("id", sub.id);
            }
            await db.from("push_subscriptions").update({ last_checked_at: new Date().toISOString() }).eq("id", sub.id);
          }
        }
        return Response.json({ ok: true, locations: checked, sent });
      },
    },
  },
});
