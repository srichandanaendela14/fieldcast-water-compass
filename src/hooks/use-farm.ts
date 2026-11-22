import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getFarmProfile, type FarmProfile } from "@/lib/farm.functions";
import { getForecast } from "@/lib/weather";
import type { CropType, SoilType } from "@/lib/agri";

const DEVICE_KEY = "agriclimate-device-id";

export const DEFAULT_FARM: FarmProfile = {
  name: "",
  phone: "",
  locationName: "Nagpur, Maharashtra (default)",
  latitude: 21.1458,
  longitude: 79.0882,
  cropType: "cotton",
  soilType: "loam",
  farmSizeAcres: 2,
  soilMoisture: null,
};

/** Random id that identifies this phone/browser (no login needed). */
export function useDeviceId() {
  const [id, setId] = useState<string | null>(null);
  useEffect(() => {
    let v = localStorage.getItem(DEVICE_KEY);
    if (!v) {
      v = crypto.randomUUID();
      localStorage.setItem(DEVICE_KEY, v);
    }
    setId(v);
  }, []);
  return id;
}

export function useFarm() {
  const deviceId = useDeviceId();
  const profileQ = useQuery({
    queryKey: ["profile", deviceId],
    queryFn: () => getFarmProfile({ data: { deviceId: deviceId! } }),
    enabled: !!deviceId,
    staleTime: 60_000,
  });
  const profile = profileQ.data ?? null;
  const farm = profile ?? DEFAULT_FARM;
  const ready = !!deviceId && !profileQ.isLoading;

  const forecastQ = useQuery({
    queryKey: ["forecast", farm.latitude.toFixed(3), farm.longitude.toFixed(3)],
    queryFn: () => getForecast(farm.latitude, farm.longitude),
    enabled: ready,
    staleTime: 15 * 60_000,
    refetchInterval: 30 * 60_000,
  });

  const forecast = forecastQ.data ?? null;
  const soilMoisture = farm.soilMoisture ?? forecast?.soilMoisture ?? null;

  return {
    deviceId,
    profile,
    hasProfile: !!profile,
    farm: { ...farm, cropType: farm.cropType as CropType, soilType: farm.soilType as SoilType },
    forecast,
    soilMoisture,
    soilMoistureSource: farm.soilMoisture != null ? ("you entered" as const) : ("weather model estimate" as const),
    isLoading: !ready || forecastQ.isLoading,
    refetch: () => forecastQ.refetch(),
    isFetching: forecastQ.isFetching,
  };
}
