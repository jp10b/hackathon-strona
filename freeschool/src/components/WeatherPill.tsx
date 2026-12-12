"use client";
import { CloudSun } from "lucide-react";
import type { ClientWeather } from "@/hooks/useWeather";
import { cx } from "./ui";

const fmt = (n: number, d = 1) => n.toLocaleString("pl-PL", { minimumFractionDigits: d, maximumFractionDigits: d });

/** „Na zewnątrz 0,2 °C · 81%” + trend z prognozy na kilka godzin */
export function WeatherPill({ weather, className }: { weather: ClientWeather | null; className?: string }) {
  if (!weather) return null;
  const later = weather.forecast.find((f) => Date.parse(f.time) >= Date.parse(weather.observed_at) + 3 * 3600_000);
  const trend = later ? later.temperature - weather.temperature : 0;
  return (
    <span
      className={cx("inline-flex items-center gap-2 rounded-full border border-line bg-card px-3 py-1.5 text-sm text-ink-soft", className)}
      title={`Open-Meteo · pomiar ${new Date(weather.observed_at).toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}`}
    >
      <CloudSun className="size-4 text-gold-deep" />
      <span>
        Na zewnątrz <strong className="font-mono font-semibold tabular text-ink">{fmt(weather.temperature)} °C</strong>
        <span className="text-ink-faint"> · {Math.round(weather.humidity)}%</span>
      </span>
      {later && Math.abs(trend) >= 1 && (
        <span className="text-xs text-ink-faint">
          {trend > 0 ? "↑" : "↓"} {fmt(later.temperature)} °C za 3 h
        </span>
      )}
    </span>
  );
}
