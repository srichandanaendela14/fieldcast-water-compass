import { CheckCircle2, CloudRain, Droplets, Timer } from "lucide-react";
import type { IrrigationStatus } from "@/lib/agri";

export const IRRIGATION_STYLE: Record<IrrigationStatus, { icon: typeof Droplets; text: string; surface: string; label: string }> = {
  irrigate_now: { icon: Droplets, text: "text-level-high", surface: "bg-sun-soft", label: "Irrigate now" },
  irrigate_soon: { icon: Timer, text: "text-level-moderate", surface: "bg-card", label: "Irrigate soon" },
  skip_rain: { icon: CloudRain, text: "text-rain", surface: "bg-rain-soft", label: "Skip — rain" },
  not_needed: { icon: CheckCircle2, text: "text-level-low", surface: "bg-leaf-soft", label: "Not needed" },
};
