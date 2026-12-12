"use client";
import type { RoomSummary } from "@/lib/summary";
import { cx } from "./ui";

export interface ModelRoom {
  id: string;
  name: string;
  online: boolean;
  summary: RoomSummary | null;
}

/**
 * MIEJSCE NA MODEL 3D SZKOŁY.
 * Podmień zawartość tego komponentu na scenę 3D – kontrakt zostaje ten sam:
 * dostajesz listę klas ze stanem na żywo i wołasz `onEnter(id)` po kliknięciu klasy.
 * Rodzic daje wysokość i tło (`.blueprint`); wypełnij cały kontener.
 * Do czasu modelu rysujemy tu prosty rzut klas, żeby wybór działał.
 */
export function SchoolModel({ rooms, onEnter }: { rooms: ModelRoom[]; onEnter: (id: string) => void }) {
  return (
    <div className="flex h-full flex-col p-5 font-mono text-xs uppercase tracking-[0.08em] text-white">
      <div className="flex items-center justify-between opacity-80">
        <span>Rzut szkoły</span>
        <span>miejsce na model 3D</span>
      </div>
      <div className="my-auto grid grid-cols-2 gap-3 py-6 sm:grid-cols-3">
        {rooms.map((r) => {
          const b = r.summary?.balance ?? null;
          const off = (r.summary?.low.length ?? 0) + (r.summary?.high.length ?? 0);
          return (
            <button
              key={r.id}
              type="button"
              onClick={() => onEnter(r.id)}
              className={cx(
                "group relative flex aspect-[4/3] flex-col justify-between border border-white/80 bg-white/[0.04] p-3 text-left transition-colors hover:bg-white/15",
                !r.online && "border-dashed border-white/50",
              )}
            >
              <span className="truncate normal-case tracking-normal text-[13px]">{r.name}</span>
              <span className="flex items-end justify-between">
                <span className="text-2xl leading-none tracking-tight">{b === null ? "–" : `${b}%`}</span>
                <span className={off ? "text-[#ffb896]" : "opacity-70"}>{!r.online ? "offline" : off ? `${off} poza normą` : "w normie"}</span>
              </span>
            </button>
          );
        })}
      </div>
      <div className="flex items-center gap-3 opacity-70">
        <span className="h-px flex-1 bg-white/60" />
        <span>{rooms.length} klas · kliknij, aby wejść</span>
        <span className="h-px flex-1 bg-white/60" />
      </div>
    </div>
  );
}
