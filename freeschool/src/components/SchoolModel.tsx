"use client";
import dynamic from "next/dynamic";
import type { RoomSummary } from "@/lib/summary";
import type { Reading, RoomState, Settings } from "@/lib/types";

export interface ModelRoom {
  id: string;
  name: string;
  online: boolean;
  summary: RoomSummary | null;
  /** opcjonalnie: stan i ostatni odczyt – wtedy okna, kaloryfer, wiatrak i uczniowie żyją danymi */
  state?: RoomState | null;
  reading?: Reading | null;
  settings?: Settings | null;
}

// three.js tylko w przeglądarce; model sali: public/models/classroom.glb (blender/classroom.py)
const SchoolScene = dynamic(() => import("./school/SchoolScene"), {
  ssr: false,
  loading: () => (
    <div className="grid h-full place-items-center font-mono text-xs uppercase tracking-[0.08em] text-white/80">Ładowanie modelu szkoły…</div>
  ),
});

/**
 * Model 3D szkoły: każda klasa to makieta sali z Blendera.
 * Rodzic daje wysokość i tło (`.blueprint`); scena wypełnia cały kontener.
 * Kliknięcie sali (albo jej etykiety) przybliża kamerę i woła `onEnter(id)`.
 */
export function SchoolModel({ rooms, onEnter }: { rooms: ModelRoom[]; onEnter: (id: string) => void }) {
  return (
    <div className="relative h-full min-h-[420px]">
      <SchoolScene rooms={rooms} onEnter={onEnter} />
      <div className="pointer-events-none absolute inset-x-5 top-4 flex items-center gap-3 font-mono text-xs uppercase tracking-[0.08em] text-white/70">
        <span className="h-px flex-1 bg-white/50" />
        <span>
          {rooms.length} {classesWord(rooms.length)} · kliknij, aby wejść
        </span>
        <span className="h-px flex-1 bg-white/50" />
      </div>
    </div>
  );
}

function classesWord(n: number) {
  if (n === 1) return "klasa";
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? "klasy" : "klas";
}
