"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { ROOM_D, ROOM_H, ROOM_W, floorPlan, type FloorPlan, type Point3 } from "@/lib/floor-plan";
import type { RoomState } from "@/lib/types";
import { cx } from "./ui";

export type PlanTone = "ok" | "low" | "high" | "offline";

export interface PlanRoom {
  id: string;
  name: string;
  tone: PlanTone;
  state: RoomState | null;
}

const SHEET = "#1a4296";
/** Barwa szkła podłogi = stan sali; bez łączności tafla jest bezbarwna */
const FLOOR: Record<PlanTone, string> = { ok: "#f2b83a", low: "#7fb2ff", high: "#ff7a5c", offline: "#ffffff" };
const DOT: Record<PlanTone, string> = { ok: "bg-gold", low: "bg-low", high: "bg-high", offline: "bg-ink-faint" };

/**
 * Plan szkoły kreską: kolor podłogi to stan sali, a okna, żaluzje i kaloryfer rysują się z jej danych.
 * Dla klawiatury i czytników ekranu wyborem jest lista obok, więc rysunek jest ukryty.
 */
export function SchoolPlan({
  rooms,
  active,
  onActive,
  onEnter,
}: {
  rooms: PlanRoom[];
  active: string | null;
  onActive: (id: string | null) => void;
  onEnter: (id: string) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plan = useMemo(() => floorPlan(rooms.length, size.width, size.height), [rooms.length, size]);
  // na telefonie etykiety nie mogą zasłaniać sal; kolor i tak widać na podłodze
  const small = plan !== null && plan.unit < 30;
  // od najdalszej sali do najbliższej, żeby bliższe zasłaniały dalsze
  const order = plan ? rooms.map((_, i) => i).sort((a, b) => plan.rooms[a].x + plan.rooms[a].y - plan.rooms[b].x - plan.rooms[b].y) : [];

  return (
    <div ref={wrap} aria-hidden className="absolute inset-0">
      {plan && (
        <>
          <svg width={size.width} height={size.height} className="absolute inset-0" fill="none" stroke="#fff" strokeLinejoin="round" strokeLinecap="round">
            <defs>
              <linearGradient id="plan-glass" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0" stopColor="#fff" stopOpacity="0.42" />
                <stop offset="0.45" stopColor="#fff" stopOpacity="0.1" />
                <stop offset="1" stopColor="#fff" stopOpacity="0.24" />
              </linearGradient>
              <linearGradient id="plan-sheen" x1="0" y1="0" x2="1" y2="0.6">
                <stop offset="0" stopColor="#fff" stopOpacity="0.5" />
                <stop offset="0.5" stopColor="#fff" stopOpacity="0" />
              </linearGradient>
              <filter id="plan-shadow" x="-30%" y="-30%" width="160%" height="160%">
                <feGaussianBlur stdDeviation="10" />
              </filter>
            </defs>
            {order.map((i) => {
              const room = rooms[i];
              return (
                <g
                  key={room.id}
                  className="cursor-pointer transition-transform duration-300 ease-out"
                  style={{ transform: active === room.id ? `translateY(${-plan.unit * 0.16}px)` : undefined }}
                  strokeWidth={active === room.id ? 2.4 : 1.4}
                  onPointerEnter={(e) => e.pointerType === "mouse" && onActive(room.id)}
                  onPointerLeave={() => onActive(null)}
                  onClick={() => onEnter(room.id)}
                >
                  <RoomDrawing plan={plan} at={plan.rooms[i]} room={room} />
                </g>
              );
            })}
          </svg>
          {rooms.map((room, i) => {
            const [x, y] = plan.project([plan.rooms[i].x, plan.rooms[i].y, ROOM_H]);
            return (
              <div
                key={room.id}
                className={cx(
                  "pointer-events-none absolute left-0 top-0 flex max-w-40 items-center gap-2 font-medium transition-transform duration-300 ease-out",
                  small ? "rounded px-1.5 py-0.5 text-[11px]" : "rounded-lg px-2.5 py-1.5 text-[15px]",
                  "border border-white/45 bg-white/20 text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.5),0_8px_20px_-10px_rgb(4_16_48/0.7)] backdrop-blur-md",
                )}
                style={{ transform: `translate(${x}px, ${y - (small ? 3 : 10) - (active === room.id ? plan.unit * 0.16 : 0)}px) translate(-50%, -100%)` }}
              >
                {room.tone !== "offline" && !small && <span className={cx("size-2 shrink-0 rounded-full", DOT[room.tone])} />}
                <span className="truncate">{room.name}</span>
              </div>
            );
          })}
        </>
      )}
    </div>
  );
}

const WINDOWS = [0.35, 1.52, 2.69];
const WINDOW_W = 0.95;
const SILL = 0.5;
const LINTEL = 1.25;
const DESKS = [0, 1].flatMap((row) => [0, 1, 2].map((col) => [0.75 + col * 1.05, 0.75 + row * 1.1] as const));
const DESK = { w: 0.7, d: 0.45, h: 0.36 };

function RoomDrawing({ plan, at, room }: { plan: FloorPlan; at: { x: number; y: number }; room: PlanRoom }) {
  const path = (points: Point3[], close = true) =>
    "M" +
    points
      .map(([x, y, z]) =>
        plan
          .project([at.x + x, at.y + y, z])
          .map((v) => v.toFixed(1))
          .join(" "),
      )
      .join("L") +
    (close ? "Z" : "");

  const offline = room.tone === "offline";
  // bez łączności nie wiemy, co jest otwarte ani włączone
  const state = offline ? null : room.state;
  const slats = Math.round((Math.max(0, Math.min(100, state?.blinds_pct ?? 0)) / 100) * 6);
  const pane = (x: number, w: number, z0: number, z1: number) => path([[x, 0, z0], [x + w, 0, z0], [x + w, 0, z1], [x, 0, z1]]);

  const floor = path([[0, 0, 0], [ROOM_W, 0, 0], [ROOM_W, ROOM_D, 0], [0, ROOM_D, 0]]);
  const wallBack = path([[0, 0, 0], [ROOM_W, 0, 0], [ROOM_W, 0, ROOM_H], [0, 0, ROOM_H]]);
  const wallSide = path([[0, 0, 0], [0, ROOM_D, 0], [0, ROOM_D, ROOM_H], [0, 0, ROOM_H]]);

  return (
    <g strokeDasharray={offline ? "4 5" : undefined} strokeOpacity={offline ? 0.7 : undefined}>
      {/* cień pod szklaną bryłą */}
      <path d={path([[0.25, 0.35, 0], [ROOM_W + 0.25, 0.35, 0], [ROOM_W + 0.25, ROOM_D + 0.35, 0], [0.25, ROOM_D + 0.35, 0]])} fill="#06163d" fillOpacity={0.45} stroke="none" filter="url(#plan-shadow)" />
      {/* każda tafla: przyciemnienie tego, co za nią, barwa i połysk */}
      {[floor, wallBack, wallSide].map((d, k) => (
        <g key={k}>
          <path d={d} fill={SHEET} fillOpacity={0.55} stroke="none" />
          <path d={d} fill={k === 0 ? FLOOR[room.tone] : "url(#plan-glass)"} fillOpacity={k === 0 ? (offline ? 0.12 : 0.62) : 1} className="transition-[fill] duration-500" />
          {k === 0 && <path d={d} fill="url(#plan-sheen)" stroke="none" />}
        </g>
      ))}
      {/* tablica */}
      <path d={path([[0, 0.6, 0.5], [0, 2.3, 0.5], [0, 2.3, 1.2], [0, 0.6, 1.2]])} fill="#2f8f5b" fillOpacity={0.85} />
      {WINDOWS.map((x) => (
        <g key={x}>
          <path d={pane(x, WINDOW_W, SILL, LINTEL) + path([[x + WINDOW_W / 2, 0, SILL], [x + WINDOW_W / 2, 0, LINTEL]], false)} />
          {Array.from({ length: slats }, (_, k) => {
            const z = LINTEL - ((k + 1) * (LINTEL - SILL)) / 7;
            return <path key={k} d={path([[x, 0, z], [x + WINDOW_W, 0, z]], false)} strokeOpacity={0.7} />;
          })}
        </g>
      ))}
      {state?.heating_on && <path d={pane(WINDOWS[1], WINDOW_W, 0.1, 0.36)} fill="#ff8a4c" />}
      {state?.window_open && (
        <path
          d={path([[WINDOWS[0], 0, SILL], [WINDOWS[0] + 0.3, 0.62, SILL], [WINDOWS[0] + 0.3, 0.62, LINTEL], [WINDOWS[0], 0, LINTEL]])}
          fill="#fff"
          fillOpacity={0.3}
          stroke="#ffd25e"
        />
      )}
      {DESKS.map(([x, y]) => {
        const corners = [[x, y], [x + DESK.w, y], [x + DESK.w, y + DESK.d], [x, y + DESK.d]] as const;
        return (
          <g key={`${x}:${y}`}>
            <path d={corners.slice(1).map(([cx, cy]) => path([[cx, cy, 0], [cx, cy, DESK.h]], false)).join("")} />
            <path d={path(corners.map(([cx, cy]) => [cx, cy, DESK.h] as Point3))} fill="#a9703c" fillOpacity={0.9} />
          </g>
        );
      })}
    </g>
  );
}
