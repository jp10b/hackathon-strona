"use client";
import { ArrowLeft, Check, ChevronDown, Hand, LogOut, Settings2, Zap } from "lucide-react";
import { useState } from "react";
import type { ClientWeather } from "@/hooks/useWeather";
import { clockTime, relativeTime } from "@/lib/client";
import type { Room } from "@/lib/types";
import { cx } from "./ui";

const item = "flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-full px-3.5 text-[15px] font-medium transition-colors hover:bg-paper-deep";

/** Wyspa nad tablicą: powrót, przełącznik klas, stan urządzenia, tryb i ustawienia. */
export function Header({
  room,
  rooms,
  onSwitch,
  onBack,
  online,
  lastReadingAt,
  now,
  mode,
  overrideUntil,
  showLogout,
  onMode,
  onSettings,
  onLogout,
  weather,
}: {
  room: Room;
  rooms: Room[];
  onSwitch: (id: string) => void;
  onBack: () => void;
  online: boolean;
  lastReadingAt: string | null;
  now: number;
  mode: "auto" | "override" | "manual";
  overrideUntil: string | null;
  showLogout: boolean;
  /** Klik w tryb zaznacza automat na tablicy */
  onMode: () => void;
  onSettings: () => void;
  onLogout: () => void;
  weather: ClientWeather | null;
}) {
  const [open, setOpen] = useState(false);
  const sep = <span aria-hidden className="mx-1 hidden h-5 w-px shrink-0 bg-ink/15 sm:block" />;

  return (
    <header className="pointer-events-none absolute inset-x-3 top-3 z-20 flex justify-center">
      <div className="pointer-events-auto flex h-14 max-w-full items-center gap-0.5 rounded-full border border-line bg-card p-2 shadow-[0_1px_2px_rgb(23_24_26/0.05),0_10px_28px_-14px_rgb(23_24_26/0.3)]">
        <button type="button" onClick={onBack} className={item} aria-label="Wróć do listy klas">
          <ArrowLeft className="size-4" /> <span className="hidden sm:inline">Klasy</span>
        </button>
        {sep}

        <div className="relative min-w-0">
          <button type="button" onClick={() => setOpen((v) => !v)} aria-haspopup="listbox" aria-expanded={open} className={cx(item, "max-w-full")}>
            <span className="truncate text-base">{room.name}</span>
            <ChevronDown className={cx("size-4 shrink-0 text-ink-soft transition-transform", open && "rotate-180")} />
          </button>
          {open && (
            <>
              <button type="button" aria-label="Zamknij listę klas" className="fixed inset-0 cursor-default" onClick={() => setOpen(false)} />
              <ul role="listbox" aria-label="Klasy" className="absolute left-0 top-full mt-3 max-h-[60vh] w-64 overflow-y-auto rounded-2xl border border-line bg-card p-1.5 shadow-[0_16px_40px_-12px_rgb(23_24_26/0.35)]">
                {rooms.map((r) => (
                  <li key={r.id} role="option" aria-selected={r.id === room.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        if (r.id !== room.id) onSwitch(r.id);
                      }}
                      className={cx("flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-[15px] hover:bg-paper-deep", r.id === room.id && "font-medium")}
                    >
                      <span className="truncate">{r.name}</span>
                      {r.id === room.id && <Check className="size-4 shrink-0" />}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        <span className="hidden shrink-0 whitespace-nowrap pl-1 pr-3 text-sm text-ink-soft xl:block" title="Ostatni odczyt z urządzenia">
          {online ? "online" : "offline"} · {relativeTime(lastReadingAt, now)}
        </span>
        {sep}

        {weather && (
          <span className="hidden shrink-0 whitespace-nowrap px-3 text-sm text-ink-soft 2xl:block" title="Pogoda na zewnątrz (Open-Meteo)">
            Na zewnątrz <span className="font-medium text-ink tabular">{weather.temperature.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} °C</span>
          </span>
        )}
        <button type="button" onClick={onMode} className={cx(item, mode !== "auto" && "bg-ink text-card hover:bg-ink/85")} title="Pokaż automat na tablicy">
          {mode === "auto" ? <Zap className="size-4 text-gold-deep" /> : <Hand className="size-4" />}
          <span className="hidden sm:inline">{mode === "auto" ? "Automat" : mode === "override" && overrideUntil ? `Ręcznie do ${clockTime(overrideUntil)}` : "Ręcznie"}</span>
        </button>
        <button type="button" onClick={onSettings} className={item} aria-label="Ustawienia">
          <Settings2 className="size-4" /> <span className="hidden lg:inline">Ustawienia</span>
        </button>
        {showLogout && (
          <button type="button" onClick={onLogout} className={cx(item, "px-3 text-ink-soft")} aria-label="Wyloguj">
            <LogOut className="size-4" />
          </button>
        )}
      </div>
    </header>
  );
}
