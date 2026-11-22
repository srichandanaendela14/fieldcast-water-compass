import type { DayPoint } from "@/lib/weather";
import { fmtDay } from "@/lib/weather";

export function RainBars({ days, timezone }: { days: DayPoint[]; timezone: string }) {
  const max = Math.max(10, ...days.map((d) => d.rainSum));
  return (
    <div className="grid grid-cols-7 gap-2">
      {days.map((d) => {
        const label = fmtDay(d.time, timezone).split(" ");
        return (
          <div key={d.time} className="flex flex-col items-center gap-1.5">
            <span className="text-xs font-semibold text-rain">{d.rainProbability}%</span>
            <div className="flex h-32 w-full items-end overflow-hidden rounded-xl bg-rain-soft">
              <div
                className="w-full rounded-xl bg-rain transition-all"
                style={{ height: `${Math.max(3, (d.rainSum / max) * 100)}%` }}
                title={`${d.rainSum} mm`}
              />
            </div>
            <span className="text-xs font-bold text-foreground">{d.rainSum.toFixed(d.rainSum < 10 ? 1 : 0)}</span>
            <span className="text-[11px] text-muted-foreground">{label[0]?.replace(",", "")}</span>
          </div>
        );
      })}
    </div>
  );
}
