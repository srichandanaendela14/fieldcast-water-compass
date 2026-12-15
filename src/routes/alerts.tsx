import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { BellOff, BellRing, CheckCircle2, CloudLightning, CloudRain, ExternalLink, Loader2, Send, Snowflake, Sun, Wind } from "lucide-react";
import { toast } from "sonner";
import { useFarm } from "@/hooks/use-farm";
import { Card, LoadingBlock, LocationBar, Page, PageHeader } from "@/components/agri/ui";
import { Button } from "@/components/ui/button";
import { ALERT_THRESHOLDS, detectHourlyAlerts, type AlertType } from "@/lib/agri";
import { fmtDay, fmtTime } from "@/lib/weather";
import { getAlertHistory, getPushPublicKey, removePushSubscription, savePushSubscription, sendTestPush } from "@/lib/farm.functions";
import { getExistingSubscription, inIframe, pushSupport, subscribeDevice, subscriptionKeys } from "@/lib/push-client";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/alerts")({
  head: () =>
    pageMeta(
      "Weather Alerts — AgriClimate AI",
      "Get a phone notification 2–3 hours before heavy rain, thunderstorms, strong wind or extreme temperatures on your farm.",
    ),
  component: Alerts,
});

const ICONS: Record<string, typeof CloudRain> = {
  heavy_rain: CloudRain,
  thunderstorm: CloudLightning,
  strong_wind: Wind,
  extreme_heat: Sun,
  extreme_cold: Snowflake,
  test: CheckCircle2,
};

function Alerts() {
  const { deviceId, farm, forecast, isLoading, hasProfile } = useFarm();
  const qc = useQueryClient();
  const [support, setSupport] = useState<{ ok: boolean; reason?: string } | null>(null);
  const [framed, setFramed] = useState(false);
  const [endpoint, setEndpoint] = useState<string | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    setSupport(pushSupport());
    setFramed(inIframe());
    getExistingSubscription()
      .then((s) => setEndpoint(s?.endpoint ?? null))
      .catch(() => setEndpoint(null))
      .finally(() => setChecking(false));
  }, []);

  const history = useQuery({
    queryKey: ["alert-history", deviceId],
    queryFn: () => {
      if (!deviceId) return Promise.resolve([]);
      return getAlertHistory({ data: { deviceId } });
    },
    enabled: !!deviceId,
    refetchInterval: 60_000,
  });

  const enable = useMutation({
    mutationFn: async () => {
      if (!deviceId) throw new Error("Your device is still loading. Please try again.");
      const { publicKey } = await getPushPublicKey();
      const sub = await subscribeDevice(publicKey);
      await savePushSubscription({
        data: {
          deviceId,
          ...subscriptionKeys(sub),
          latitude: farm.latitude,
          longitude: farm.longitude,
          locationName: farm.locationName,
        },
      });
      return sub.endpoint;
    },
    onSuccess: (ep) => {
      setEndpoint(ep);
      toast.success("Alerts are on for this phone");
    },
    onError: (e) => {
      const msg = e instanceof Error ? e.message : "";
      toast.error(
        /permission|denied|not given/i.test(msg)
          ? "Notifications are blocked. Allow notifications for this site in your browser settings, then try again."
          : "Could not turn on alerts on this browser. Try Chrome on Android or the installed app.",
      );
    },
  });

  const disable = useMutation({
    mutationFn: async () => {
      if (!deviceId) throw new Error("Your device is still loading. Please try again.");
      const sub = await getExistingSubscription();
      if (sub) {
        await removePushSubscription({ data: { deviceId, endpoint: sub.endpoint } });
        await sub.unsubscribe();
      }
    },
    onSuccess: () => {
      setEndpoint(null);
      toast.success("Alerts turned off");
    },
    onError: () => toast.error("Could not turn off alerts. Please try again."),
  });

  const test = useMutation({
    mutationFn: () => {
      if (!deviceId) throw new Error("Your device is still loading. Please try again.");
      return sendTestPush({ data: { deviceId } });
    },
    onSuccess: (r) => {
      if (r.sent > 0) toast.success("Test notification sent — check your phone");
      else toast.error("No notification could be sent. Turn alerts off and on again.");
      qc.invalidateQueries({ queryKey: ["alert-history", deviceId] });
    },
    onError: () => toast.error("Could not send a test notification"),
  });

  const upcoming = forecast ? detectHourlyAlerts(forecast.hourly) : [];
  const on = !!endpoint;

  return (
    <Page>
      <PageHeader
        title="Weather Alerts"
        subtitle="We check the forecast every hour and warn your phone about 2–3 hours before dangerous weather."
      />
      <LocationBar locationName={farm.locationName} forecast={forecast} isDefault={!hasProfile} />

      <div className="grid gap-6 lg:grid-cols-[1fr_1.2fr]">
        <Card className="space-y-4">
          <div className="flex items-center gap-3">
            <span className={on ? "rounded-2xl bg-leaf-soft p-3 text-primary" : "rounded-2xl bg-secondary p-3 text-muted-foreground"}>
              {on ? <BellRing className="h-7 w-7" /> : <BellOff className="h-7 w-7" />}
            </span>
            <div>
              <h2 className="text-xl font-bold text-foreground">Phone notifications</h2>
              <p className="text-sm text-muted-foreground">
                {checking ? "Checking…" : on ? "On for this device" : "Off for this device"}
              </p>
            </div>
          </div>

          {framed ? (
            <div className="rounded-xl bg-sun-soft p-3 text-sm text-foreground">
              Notifications can't be turned on inside the editor preview.{" "}
              <a href={typeof window !== "undefined" ? window.location.href : "/alerts"} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-semibold text-primary underline">
                Open the app in a new tab <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          ) : support && !support.ok ? (
            <div className="rounded-xl bg-sun-soft p-3 text-sm text-foreground">{support.reason}</div>
          ) : null}

          {!on ? (
            <Button
              size="lg"
              className="h-12 w-full rounded-full text-base"
              onClick={() => enable.mutate()}
              disabled={!deviceId || checking || framed || !support?.ok || enable.isPending}
            >
              {enable.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <BellRing className="h-4 w-4" />}
              Turn on weather alerts
            </Button>
          ) : (
            <div className="grid gap-2 sm:grid-cols-2">
              <Button size="lg" className="h-12 rounded-full" onClick={() => test.mutate()} disabled={test.isPending}>
                {test.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                Send test alert
              </Button>
              <Button size="lg" variant="outline" className="h-12 rounded-full" onClick={() => disable.mutate()} disabled={disable.isPending}>
                <BellOff className="h-4 w-4" /> Turn off
              </Button>
            </div>
          )}

          <div className="rounded-xl border border-border p-3 text-sm">
            <p className="font-semibold text-foreground">You'll be warned about:</p>
            <ul className="mt-1.5 space-y-1 text-muted-foreground">
              <li>🌧️ Heavy rain — {ALERT_THRESHOLDS.heavyRainMmPerHour} mm or more in an hour</li>
              <li>⛈️ Thunderstorms</li>
              <li>💨 Strong wind — gusts of {ALERT_THRESHOLDS.windGustKmh} km/h or more</li>
              <li>🔥 Extreme heat — {ALERT_THRESHOLDS.heatC}°C or hotter</li>
              <li>❄️ Extreme cold — {ALERT_THRESHOLDS.coldC}°C or colder</li>
            </ul>
            <p className="mt-2 text-xs text-muted-foreground">
              Tip: on Android, install the app from the browser menu ("Add to Home screen"). On iPhone, use Share → Add to Home Screen first.
            </p>
          </div>
        </Card>

        <div className="space-y-6">
          <Card>
            <h2 className="text-xl font-bold text-foreground">Next 3 days</h2>
            {isLoading || !forecast ? (
              <div className="mt-3">
                <LoadingBlock />
              </div>
            ) : upcoming.length === 0 ? (
              <p className="mt-2 flex items-center gap-2 text-muted-foreground">
                <CheckCircle2 className="h-5 w-5 text-primary" /> No dangerous weather expected. Good time for field work.
              </p>
            ) : (
              <ul className="mt-3 space-y-3">
                {upcoming.map((a) => {
                  const Icon = ICONS[a.type as AlertType] ?? CloudRain;
                  return (
                    <li key={`${a.type}-${a.start}`} className="flex gap-3 rounded-xl bg-sun-soft p-3">
                      <Icon className="mt-0.5 h-6 w-6 shrink-0 text-sun" />
                      <div>
                        <p className="font-bold text-foreground">{a.title}</p>
                        <p className="text-sm text-foreground">
                          {fmtDay(a.start, forecast.timezone)}, {fmtTime(a.start, forecast.timezone)}
                          {a.end > a.start && ` – ${fmtTime(a.end + 3_600_000, forecast.timezone)}`}
                        </p>
                        <p className="mt-1 text-sm text-muted-foreground">{a.advice}</p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card>
            <h2 className="text-xl font-bold text-foreground">Sent to this device</h2>
            {history.isLoading ? (
              <p className="mt-2 text-sm text-muted-foreground">Loading…</p>
            ) : history.isError ? (
              <p className="mt-2 text-sm text-destructive">Could not load alert history. Please refresh and try again.</p>
            ) : !history.data?.length ? (
              <p className="mt-2 text-sm text-muted-foreground">No alerts sent yet.</p>
            ) : (
              <ul className="mt-3 divide-y divide-border">
                {history.data.map((h) => {
                  const Icon = ICONS[h.type] ?? BellRing;
                  return (
                    <li key={h.id} className="flex gap-3 py-3">
                      <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                      <div className="min-w-0">
                        <p className="font-semibold text-foreground">{h.title}</p>
                        <p className="text-sm text-muted-foreground">{h.message}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {new Date(h.createdAt).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" })}
                          {h.delivered ? " · delivered" : " · not delivered"}
                        </p>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </Page>
  );
}
