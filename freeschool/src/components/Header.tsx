"use client";
import { ArrowLeft, Hand, LogOut, Scale, Settings2, Zap } from "lucide-react";
import Link from "next/link";
import { clockTime, relativeTime } from "@/lib/client";
import type { ClientWeather } from "@/hooks/useWeather";
import type { Room } from "@/lib/types";
import { WeatherPill } from "./WeatherPill";
import { cx } from "./ui";

export function Header({
  rooms,
  roomId,
  onRoom,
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
  rooms: Room[];
  roomId: string;
  onRoom: (id: string) => void;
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

  return (
    <header className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <Link href="/" className="group flex items-center gap-3" aria-label="Wróć do widoku szkoły">
        <span className="grid size-10 place-items-center rounded-full bg-ink text-gold-soft transition-transform group-hover:-translate-x-0.5">
          <Scale className="size-5 group-hover:hidden" strokeWidth={1.8} />
          <ArrowLeft className="hidden size-5 group-hover:block" strokeWidth={1.8} />
        </span>
        <div className="leading-tight">
          <p className="font-serif text-2xl font-semibold">Równowaga</p>
          <p className="text-xs text-ink-faint group-hover:text-gold-deep">← wszystkie sale</p>
        </div>
      </Link>

      <label className="sr-only" htmlFor="room-select">Sala</label>
      <select
        id="room-select"
        value={roomId}
        onChange={(e) => onRoom(e.target.value)}
        className="rounded-full border border-line bg-card px-4 py-2 font-serif text-lg font-semibold"
      >
        {rooms.map((r) => (
          <option key={r.id} value={r.id}>
            {r.name}
          </option>
        ))}
      </select>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span
          className={cx(
            "inline-flex items-center gap-2 rounded-full border px-3 py-1.5",
            online ? "border-[#3f8f52]/40 bg-[#e6f0e3] text-[#2f6e3e]" : "border-line bg-card text-ink-soft",
          )}
          title={live ? "Realtime połączony" : "Realtime niepołączony – odświeżanie co 15 s"}
        >
          <span className={cx("size-2 rounded-full", online ? "bg-[#3f8f52]" : "bg-ink-faint")} />
          {online ? "Online" : "Offline"}
          <span className="text-ink-faint">· ostatni odczyt {relativeTime(lastReadingAt, now)}</span>
        </span>

        <span
          className={cx(
            "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 font-medium",
            mode === "auto" ? "border-gold/50 bg-gold-wash text-gold-deep" : "border-ink/20 bg-ink text-card",
          )}
        >
          {mode === "auto" ? <Zap className="size-4" /> : <Hand className="size-4" />}
          {mode === "auto" ? "Automat" : mode === "override" && overrideUntil ? `Ręcznie do ${clockTime(overrideUntil)}` : "Ręcznie"}
        </span>
        <WeatherPill weather={weather} />
      </div>

      <div className="ml-auto flex items-center gap-2">
        <button
          type="button"
          onClick={onSettings}
          className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-sm font-medium hover:border-ink-faint"
        >
          <Settings2 className="size-4" /> Ustawienia
        </button>
        {showLogout && (
          <button type="button" onClick={onLogout} className="rounded-full p-2 text-ink-soft hover:bg-paper-deep hover:text-ink" aria-label="Wyloguj">
            <LogOut className="size-5" />
          </button>
        )}
      </div>
    </header>
  );
}
