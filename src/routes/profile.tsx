import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Crosshair, Loader2, MapPin, Save, Search } from "lucide-react";
import { toast } from "sonner";
import { useFarm } from "@/hooks/use-farm";
import { Card, Page, PageHeader } from "@/components/agri/ui";
import { Button } from "@/components/ui/button";
import { CROPS, CROP_TYPES, SOILS, SOIL_TYPES, type CropType, type SoilType } from "@/lib/agri";
import { saveFarmProfile } from "@/lib/farm.functions";
import { pageMeta } from "@/lib/seo";

export const Route = createFileRoute("/profile")({
  head: () =>
    pageMeta(
      "Farmer Profile — AgriClimate AI",
      "Save your farm location, crop, soil type, farm size and soil moisture to get advice made for your field.",
    ),
  component: Profile,
});

interface Place {
  id: number;
  name: string;
  admin1?: string;
  country?: string;
  latitude: number;
  longitude: number;
}

const inputCls = "mt-1 w-full rounded-xl border border-input bg-card p-2.5 text-foreground";

function Profile() {
  const { deviceId, farm, hasProfile, isLoading } = useFarm();
  const qc = useQueryClient();
  const navigate = useNavigate();

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [locationName, setLocationName] = useState("");
  const [lat, setLat] = useState(0);
  const [lon, setLon] = useState(0);
  const [crop, setCrop] = useState<CropType>("cotton");
  const [soil, setSoil] = useState<SoilType>("loam");
  const [size, setSize] = useState("2");
  const [moisture, setMoisture] = useState("");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    if (isLoading || loaded) return;
    setName(farm.name);
    setPhone(farm.phone);
    setLocationName(hasProfile ? farm.locationName : "");
    setLat(farm.latitude);
    setLon(farm.longitude);
    setCrop(farm.cropType);
    setSoil(farm.soilType);
    setSize(String(farm.farmSizeAcres));
    setMoisture(farm.soilMoisture == null ? "" : String(farm.soilMoisture));
    setLoaded(true);
  }, [isLoading, loaded, farm, hasProfile]);

  // Village / town search (Open-Meteo geocoding, free, no key)
  const [query, setQuery] = useState("");
  const [places, setPlaces] = useState<Place[]>([]);
  const [searching, setSearching] = useState(false);
  async function search() {
    if (query.trim().length < 2) return;
    setSearching(true);
    try {
      const res = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(query.trim())}&count=6&language=en&format=json`,
      );
      const json = await res.json();
      setPlaces(json.results ?? []);
      if (!json.results?.length) toast.info("No place found. Try a nearby town or district name.");
    } catch {
      toast.error("Could not search places. Check your internet connection.");
    } finally {
      setSearching(false);
    }
  }
  function pick(p: Place) {
    setLocationName([p.name, p.admin1].filter(Boolean).join(", "));
    setLat(p.latitude);
    setLon(p.longitude);
    setPlaces([]);
    setQuery("");
  }

  const [locating, setLocating] = useState(false);
  function useGps() {
    if (!("geolocation" in navigator)) {
      toast.error("GPS is not available on this device.");
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const la = Math.round(pos.coords.latitude * 10000) / 10000;
        const lo = Math.round(pos.coords.longitude * 10000) / 10000;
        setLat(la);
        setLon(lo);
        setLocationName(`My farm (GPS ${la.toFixed(3)}, ${lo.toFixed(3)})`);
        setLocating(false);
      },
      () => {
        setLocating(false);
        toast.error("Could not get your location. Allow location access or search your village instead.");
      },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }

  const save = useMutation({
    mutationFn: () => {
      if (!deviceId) throw new Error("Your device is still loading. Please try again.");
      return saveFarmProfile({
        data: {
          deviceId,
          name,
          phone,
          locationName: locationName || "My farm",
          latitude: lat,
          longitude: lon,
          cropType: crop,
          soilType: soil,
          farmSizeAcres: Number(size),
          soilMoisture: moisture === "" ? null : Number(moisture),
        },
      });
    },
    onSuccess: (p) => {
      qc.setQueryData(["profile", deviceId], p);
      toast.success("Farm profile saved");
      navigate({ to: "/dashboard" });
    },
    onError: () => toast.error("Could not save. Please check the values and try again."),
  });

  const sizeNum = Number(size);
  const moistNum = moisture === "" ? null : Number(moisture);
  const errors: string[] = [];
  if (!locationName) errors.push("Choose your farm location (search or GPS).");
  if (!(sizeNum >= 0.1 && sizeNum <= 10000)) errors.push("Farm size must be between 0.1 and 10,000 acres.");
  if (moistNum != null && !(moistNum >= 0 && moistNum <= 60)) errors.push("Soil moisture must be between 0 and 60%.");

  return (
    <Page>
      <PageHeader
        title="Farmer Profile"
        subtitle="Tell us about your farm. We use this for your forecast, irrigation advice and alerts. No login needed."
      />
      <form
        className="grid gap-6 lg:grid-cols-2"
        onSubmit={(e) => {
          e.preventDefault();
          const firstError = errors[0];
          if (firstError) {
            toast.error(firstError);
            return;
          }
          save.mutate();
        }}
      >
        <Card className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">About you</h2>
          <label className="block text-sm font-semibold text-foreground">
            Name
            <input className={inputCls} value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Ramesh Patil" />
          </label>
          <label className="block text-sm font-semibold text-foreground">
            Phone (optional)
            <input className={inputCls} value={phone} maxLength={20} inputMode="tel" onChange={(e) => setPhone(e.target.value)} placeholder="e.g. 98765 43210" />
          </label>

          <h2 className="pt-2 text-xl font-bold text-foreground">Farm location</h2>
          <div className="rounded-xl border border-border bg-secondary/50 p-3 text-sm">
            <div className="flex items-center gap-2 font-semibold text-foreground">
              <MapPin className="h-4 w-4 text-primary" />
              {locationName || "Not set yet"}
            </div>
            {locationName && (
              <div className="mt-0.5 text-xs text-muted-foreground">
                {lat.toFixed(3)}, {lon.toFixed(3)}
              </div>
            )}
          </div>
          <div className="flex gap-2">
            <input
              className={inputCls + " mt-0"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  search();
                }
              }}
              placeholder="Search village, town or district"
              aria-label="Search village, town or district"
            />
            <Button type="button" variant="secondary" className="h-auto rounded-xl" onClick={search} disabled={searching}>
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              <span className="sr-only sm:not-sr-only">Search</span>
            </Button>
          </div>
          {places.length > 0 && (
            <ul className="divide-y divide-border overflow-hidden rounded-xl border border-border">
              {places.map((p) => (
                <li key={p.id}>
                  <Button type="button" variant="ghost" onClick={() => pick(p)} className="h-auto w-full flex-wrap justify-start whitespace-normal px-3 py-2.5 text-left text-sm">
                    <span className="font-semibold text-foreground">{p.name}</span>
                    <span className="text-muted-foreground"> · {[p.admin1, p.country].filter(Boolean).join(", ")}</span>
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Button type="button" variant="outline" className="w-full rounded-xl" onClick={useGps} disabled={locating}>
            {locating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Crosshair className="h-4 w-4" />}
            Use my current location (GPS)
          </Button>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-xl font-bold text-foreground">Your field</h2>
          <label className="block text-sm font-semibold text-foreground">
            Crop
            <select className={inputCls} value={crop} onChange={(e) => setCrop(e.target.value as CropType)}>
              {CROP_TYPES.map((k) => (
                <option key={k} value={k}>
                  {CROPS[k].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-foreground">
            Soil type
            <select className={inputCls} value={soil} onChange={(e) => setSoil(e.target.value as SoilType)}>
              {SOIL_TYPES.map((k) => (
                <option key={k} value={k}>
                  {SOILS[k].label}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-semibold text-foreground">
            Farm size (acres)
            <input className={inputCls} type="number" min={0.1} max={10000} step={0.1} value={size} onChange={(e) => setSize(e.target.value)} />
          </label>
          <label className="block text-sm font-semibold text-foreground">
            Soil moisture % (optional)
            <input
              className={inputCls}
              type="number"
              min={0}
              max={60}
              step={1}
              value={moisture}
              onChange={(e) => setMoisture(e.target.value)}
              placeholder="Leave empty to use the weather model estimate"
            />
            <span className="mt-1 block text-xs font-normal text-muted-foreground">
              From a soil moisture sensor or meter. Dry soil is about 10%, wet soil about 40%.
            </span>
          </label>
          <Button type="submit" size="lg" className="h-12 w-full rounded-full text-base" disabled={!deviceId || save.isPending}>
            {save.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            Save my farm
          </Button>
        </Card>
      </form>
    </Page>
  );
}
