"use client";
import { ArrowLeft, Hand, LogOut, Settings2, Zap } from "lucide-react";
import type { ClientWeather } from "@/hooks/useWeather";
import { clockTime, relativeTime } from "@/lib/client";
import { cx } from "./ui";
import { WeatherPill } from "./WeatherPill";
import { Wordmark } from "./Wordmark";

export function Header({
  name,
  onBack,
  lastReadingAt,
  now,
  live,
  mode,
  overrideUntil,
  showLogout,
  onSettings,
  onLogout,
  weather,
}: {
  name: string;
  onBack: () => void;
  lastReadingAt: string | null;
  now: number;
  live: boolean;
  mode: "auto" | "override" | "manual";
  overrideUntil: string | null;
  showLogout: boolean;
  onSettings: () => void;
  onLogout: () => void;
  weather: ClientWeather | null;
}) {
  const online = lastReadingAt !== null && now - new Date(lastReadingAt).getTime() < 60_000;
  const chip = "inline-flex h-9 items-center gap-2 rounded-lg border border-line bg-card px-3 text-sm";

  return (
    <header className="sticky top-0 z-20 border-b border-line bg-card/85 backdrop-blur-md">
      <div className="mx-auto flex min-h-16 max-w-[1400px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2 md:px-6">
        <Wordmark className="hidden h-6 sm:block" />
        <button type="button" onClick={onBack} className={cx(chip, "font-medium hover:border-ink-faint")}>
          <ArrowLeft className="size-4" /> Klasy
        </button>
        <h1 className="text-lg font-medium tracking-tight">{name}</h1>
        <span
          className="flex items-center gap-2 text-sm text-ink-soft"
          title={live ? "Realtime połączony" : "Realtime niepołączony – odświeżanie co 15 s"}
        >
          <span className={cx("size-2 rounded-full", online ? "bg-[#22a55b] shadow-[0_0_0_3px_rgb(34_165_91/0.18)]" : "bg-ink-faint")} />
          <span className="text-ink">{online ? "online" : "offline"}</span>
          <span className="hidden text-ink-faint md:inline">· odczyt {relativeTime(lastReadingAt, now)}</span>
        </span>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          <WeatherPill weather={weather} className="hidden h-9 rounded-lg lg:inline-flex" />
          <span className={cx(chip, mode !== "auto" && "border-ink bg-ink text-card")}>
            {mode === "auto" ? <Zap className="size-4 text-gold" /> : <Hand className="size-4" />}
            {mode === "auto" ? "Automat" : mode === "override" && overrideUntil ? `Ręcznie do ${clockTime(overrideUntil)}` : "Ręcznie"}
          </span>
          <button type="button" onClick={onSettings} className={cx(chip, "font-medium hover:border-ink-faint")}>
            <Settings2 className="size-4" /> <span className="hidden sm:inline">Ustawienia</span>
          </button>
          {showLogout && (
            <button type="button" onClick={onLogout} className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-paper-deep hover:text-ink" aria-label="Wyloguj">
              <LogOut className="size-4" />
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
