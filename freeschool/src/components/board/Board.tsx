"use client";
import { AppWindow, Bell, Blinds, CloudSun, Coffee, Cpu, Fan, Flame, Lightbulb, Maximize, Minus, Plus, RotateCcw, Zap, type LucideIcon } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { ClientWeather } from "@/hooks/useWeather";
import { BLINDS_STEP } from "@/lib/balance";
import { clockTime, relativeTime } from "@/lib/client";
import { METRICS, METRIC_KEYS, formatNumber, isNum, statusText, type MetricKey, type Status } from "@/lib/metrics";
import type { RoomSummary } from "@/lib/summary";
import type { Led, Reading, RoomState, Settings } from "@/lib/types";
import { METRIC_ICONS } from "../icons";
import { Segmented, Switch, cx } from "../ui";
import { BOXES, EDGES, OUT_IDS, OUT_LABEL, WORLD, related, type NodeId, type OutId, type RoomActions } from "./graph";

export const OUT_ICON: Record<OutId, LucideIcon> = {
  window_open: AppWindow,
  heating_on: Flame,
  fan_on: Fan,
  blinds_pct: Blinds,
  led: Lightbulb,
  break: Coffee,
  slack: Bell,
};

export const LED: Record<Led, { label: string; color: string }> = {
  green: { label: "Zielona", color: "#22a55b" },
  yellow: { label: "Żółta", color: "#e5a50f" },
  red: { label: "Czerwona", color: "#d9432b" },
};

const TONE = { ok: "#e5a50f", low: "#2563eb", high: "#d9432b", idle: "#c5c6ce", ink: "#17181a" } as const;
const ACCENT: Record<Status, string> = { ok: "bg-gold", low: "bg-low", high: "bg-high" };

interface View {
  x: number;
  y: number;
  k: number;
}
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

export interface BoardProps {
  reading: Reading | null;
  settings: Settings;
  state: RoomState;
  summary: RoomSummary;
  weather: ClientWeather | null;
  online: boolean;
  live: boolean;
  mode: "auto" | "override" | "manual";
  now: number;
  slackReady: boolean;
  actions: RoomActions;
  selected: NodeId | null;
  onSelect: (id: NodeId | null) => void;
  className?: string;
  /** Nazwa urządzenia na tablicy (domyślnie Arduino Nano) */
  deviceName?: string;
}

/**
 * Tablica sali: czujniki → urządzenie → automat → to, czym steruje.
 * Tło się przesuwa i przybliża, węzły można przeciągać, klik zaznacza
 * element i podświetla wszystko, co jest z nim połączone.
 */
export function Board(p: BoardProps) {
  const { reading, settings, state, summary, weather, online, mode, now, actions, selected, onSelect } = p;
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View | null>(null);
  const [pos, setPos] = useState(() => Object.fromEntries(Object.entries(BOXES).map(([id, b]) => [id, { x: b.x, y: b.y }])) as Record<NodeId, { x: number; y: number }>);
  const touched = useRef(false);
  const drag = useRef<{ id: NodeId | null; sx: number; sy: number; ox: number; oy: number; moved: boolean } | null>(null);

  const fit = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const k = clamp(Math.min((width - 76) / WORLD.w, (height - 180) / WORLD.h), width < 700 ? 0.62 : 0.42, 1.2);
    setView({ k, x: Math.max(24, (width - WORLD.w * k) / 2), y: Math.max(92, (height - WORLD.h * k) / 2 + 24) });
  }, []);

  // dopasuj przy starcie i przy zmianie rozmiaru, dopóki użytkownik sam nie ruszy widoku
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => !touched.current && fit());
    ro.observe(el);
    return () => ro.disconnect();
  }, [fit]);

  const zoom = useCallback((factor: number, cx0?: number, cy0?: number) => {
    touched.current = true;
    const r = ref.current?.getBoundingClientRect();
    setView((v) => {
      if (!v || !r) return v;
      const px = cx0 ?? r.width / 2;
      const py = cy0 ?? r.height / 2;
      const k = clamp(v.k * factor, 0.3, 2);
      return { k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k };
    });
  }, []);

  // kółko przesuwa, Ctrl/⌘ + kółko (szczypanie na gładziku) przybliża – jak w Figmie
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        zoom(Math.exp(-e.deltaY * 0.01), e.clientX - r.left, e.clientY - r.top);
      } else {
        touched.current = true;
        setView((v) => v && { ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
      }
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoom]);

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0 || !view) return;
    const t = e.target as HTMLElement;
    if (t.closest("button, input, a")) return; // kontrolki w węzłach działają normalnie
    const id = (t.closest<HTMLElement>("[data-node]")?.dataset.node ?? null) as NodeId | null;
    e.currentTarget.setPointerCapture(e.pointerId);
    const o = id ? pos[id] : view;
    drag.current = { id, sx: e.clientX, sy: e.clientY, ox: o.x, oy: o.y, moved: false };
  }
  function onPointerMove(e: React.PointerEvent) {
    const d = drag.current;
    if (!d || !view) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) < 4) return;
    d.moved = true;
    if (d.id) {
      const id = d.id;
      setPos((prev) => ({ ...prev, [id]: { x: d.ox + dx / view.k, y: d.oy + dy / view.k } }));
    } else {
      touched.current = true;
      setView({ ...view, x: d.ox + dx, y: d.oy + dy });
    }
  }
  function onPointerUp() {
    const d = drag.current;
    drag.current = null;
    if (d && !d.moved) onSelect(d.id); // klik w tło = odznacz
  }

  const rel = useMemo(() => (selected ? related(selected) : null), [selected]);
  const dimNode = (id: NodeId) => rel !== null && !rel.nodes.has(id);
  const manual = mode !== "auto";
  const off = summary.low.length + summary.high.length;

  const outActive: Record<OutId, boolean> = {
    window_open: state.window_open,
    heating_on: state.heating_on,
    fan_on: Boolean(state.fan_on),
    blinds_pct: state.blinds_pct > 0,
    led: true,
    break: state.break_signal,
    slack: settings.slack_alerts,
  };

  function edgeLook(id: string, from: NodeId, to: NodeId): { color: string; flow: boolean; dashed?: boolean } {
    if (to === "device") {
      const k = from.slice(2) as MetricKey;
      const st = summary.status[k];
      return { color: st ? TONE[st] : TONE.idle, flow: online && st !== null };
    }
    if (id === "device>auto") return { color: online ? TONE.ink : TONE.idle, flow: online };
    if (id === "weather>auto") return { color: weather ? TONE.ink : TONE.idle, flow: Boolean(weather) };
    const o = to as OutId;
    if (o === "led") return { color: LED[summary.led].color, flow: online };
    const actuator = o !== "break" && o !== "slack";
    return { color: outActive[o] ? TONE.ink : TONE.idle, flow: outActive[o] && (!actuator || !manual), dashed: actuator && manual };
  }

  const node = (id: NodeId) => ({
    id,
    pos: pos[id],
    selected: selected === id,
    dim: dimNode(id),
    onSelect,
  });

  return (
    <div
      ref={ref}
      className={cx("board-grid relative cursor-grab touch-none overflow-hidden bg-paper active:cursor-grabbing", p.className)}
      style={view ? { backgroundSize: `${28 * view.k}px ${28 * view.k}px`, backgroundPosition: `${view.x}px ${view.y}px` } : undefined}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {view && (
        <div className="absolute left-0 top-0 origin-top-left" style={{ width: WORLD.w, height: WORLD.h, transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          <svg className="pointer-events-none absolute left-0 top-0 overflow-visible" width={WORLD.w} height={WORLD.h} aria-hidden>
            {EDGES.map((e) => {
              const a = { x: pos[e.from].x + BOXES[e.from].w, y: pos[e.from].y + BOXES[e.from].h * e.fromPort };
              const b = { x: pos[e.to].x, y: pos[e.to].y + BOXES[e.to].h * e.toPort };
              const bend = Math.max(36, Math.abs(b.x - a.x) / 2);
              const d = `M ${a.x} ${a.y} C ${a.x + bend} ${a.y}, ${b.x - bend} ${b.y}, ${b.x} ${b.y}`;
              const look = edgeLook(e.id, e.from, e.to);
              const hot = rel?.edges.has(e.id) ?? false;
              return (
                <g key={e.id} opacity={rel && !hot ? 0.12 : 1} className="transition-opacity duration-200">
                  <path d={d} fill="none" stroke={look.color} strokeWidth={hot ? 2.6 : 1.6} strokeOpacity={look.flow ? 0.35 : 1} strokeDasharray={look.dashed ? "2 6" : undefined} strokeLinecap="round" />
                  {look.flow && <path d={d} fill="none" stroke={look.color} strokeWidth={hot ? 2.6 : 1.8} strokeLinecap="round" className="edge-flow" />}
                  <circle cx={a.x} cy={a.y} r={3.5} fill="#fff" stroke={look.color} strokeWidth={1.6} />
                  <circle cx={b.x} cy={b.y} r={3.5} fill="#fff" stroke={look.color} strokeWidth={1.6} />
                </g>
              );
            })}
          </svg>

          {METRIC_KEYS.map((k) => {
            const meta = METRICS[k];
            const Icon = METRIC_ICONS[k];
            const st = summary.status[k];
            const value = reading?.[k];
            return (
              <Shell key={k} {...node(`s:${k}`)} label={`${meta.label}: ${statusText(k, st)}`} accent={st ? ACCENT[st] : undefined}>
                <div className="flex h-full items-center gap-3 pl-4 pr-3.5">
                  <IconTile icon={Icon} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium leading-tight">{meta.label}</p>
                    <p className={cx("truncate text-[13px] leading-tight", st === "low" ? "text-low" : st === "high" ? "text-high" : "text-ink-soft")}>
                      {statusText(k, st).split(",")[0]}
                    </p>
                  </div>
                  <p className="shrink-0 text-right tabular">
                    <span className={cx("text-xl font-medium tracking-tight", !isNum(value) && "text-ink-faint")}>{formatNumber(k, value)}</span>
                    <span className="ml-1 text-xs text-ink-faint">{meta.unit}</span>
                  </p>
                </div>
              </Shell>
            );
          })}

          <Shell {...node("device")} label={`Urządzenie ${p.deviceName ?? "Arduino Nano"}`}>
            <div className="flex h-full flex-col justify-between p-4">
              <div className="flex items-center gap-3">
                <IconTile icon={Cpu} />
                <div>
                  <p className="font-medium leading-tight">{p.deviceName ?? "Arduino Nano"}</p>
                  <p className="flex items-center gap-1.5 text-[13px] text-ink-soft">
                    <span className={cx("size-2 rounded-full", online ? "bg-[#22a55b]" : "bg-ink-faint")} />
                    {online ? "online" : "offline"}
                  </p>
                </div>
              </div>
              <div className="text-[13px] leading-snug text-ink-soft">
                <p>Odczyt {relativeTime(reading?.created_at ?? null, now)}</p>
                <p>
                  {METRIC_KEYS.filter((k) => summary.status[k] !== null).length} z {METRIC_KEYS.length} czujników wysyła dane
                </p>
              </div>
            </div>
          </Shell>

          <Shell {...node("weather")} label="Pogoda na zewnątrz">
            <div className="flex h-full items-center gap-3 px-4">
              <IconTile icon={CloudSun} />
              <div className="min-w-0 flex-1">
                <p className="font-medium leading-tight">Pogoda</p>
                <p className="text-[13px] text-ink-soft">{weather ? `wilgotność ${Math.round(weather.humidity)}%` : "brak danych"}</p>
              </div>
              {weather && (
                <p className="text-xl font-medium tracking-tight tabular">
                  {weather.temperature.toLocaleString("pl-PL", { maximumFractionDigits: 1 })}
                  <span className="ml-1 text-xs text-ink-faint">°C</span>
                </p>
              )}
            </div>
          </Shell>

          <Shell {...node("auto")} label="Automat" dark={manual}>
            <div className="flex h-full flex-col p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <IconTile icon={Zap} dark={manual} />
                  <div>
                    <p className="font-medium leading-tight">Automat</p>
                    <p className={cx("text-[13px]", manual ? "text-card/70" : "text-ink-soft")}>
                      {mode === "auto" ? "pilnuje złotego środka" : mode === "override" && state.override_until ? `wstrzymany do ${clockTime(state.override_until)}` : "wyłączony"}
                    </p>
                  </div>
                </div>
                <span className={cx("flex", manual && "[&>button]:border-card/50")}>
                  <Switch label="Tryb automatyczny" checked={settings.auto_mode} disabled={actions.busy} onChange={(v) => void actions.saveSettings({ auto_mode: v })} />
                </span>
              </div>
              <div className="mt-auto flex items-end justify-between gap-3">
                <div>
                  <p className="tabular leading-none tracking-[-0.04em]">
                    <span className="text-5xl font-medium">{summary.balance ?? "–"}</span>
                    {summary.balance !== null && <span className={cx("text-xl", manual ? "text-card/60" : "text-ink-faint")}>%</span>}
                  </p>
                  <p className={cx("mt-1.5 text-[13px]", manual ? "text-card/70" : "text-ink-soft")}>
                    {summary.balance === null ? "brak odczytów" : off === 0 ? "wszystko w normie" : `poza normą: ${off}`}
                  </p>
                </div>
                {mode === "override" && (
                  <button
                    type="button"
                    disabled={actions.busy}
                    onClick={() => void actions.control({ resume_auto: true })}
                    className="flex items-center gap-1.5 rounded-lg bg-card px-3 py-2 text-sm font-medium text-ink disabled:opacity-50"
                  >
                    <RotateCcw className="size-4" /> Wznów
                  </button>
                )}
              </div>
            </div>
          </Shell>

          {OUT_IDS.map((o) => {
            const Icon = OUT_ICON[o];
            return (
              <Shell key={o} {...node(o)} label={OUT_LABEL[o]} accent={outActive[o] && o !== "led" ? "bg-ink" : undefined}>
                <div className="flex h-full items-center gap-3 pl-4 pr-3">
                  <IconTile icon={Icon} spin={o === "fan_on" && state.fan_on} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium leading-tight">{OUT_LABEL[o]}</p>
                    <p className="truncate text-[13px] leading-tight text-ink-soft">{outHint(o, settings, p.slackReady, manual)}</p>
                  </div>
                  <OutControl id={o} state={state} settings={settings} led={summary.led} actions={actions} />
                </div>
              </Shell>
            );
          })}
        </div>
      )}

      <div className="absolute bottom-4 left-4 flex items-center gap-1 rounded-xl border border-line bg-card p-1 shadow-[0_4px_16px_-6px_rgb(23_24_26/0.25)]">
        <Tool label="Oddal" onClick={() => zoom(1 / 1.2)}>
          <Minus className="size-4" />
        </Tool>
        <span className="w-12 text-center text-sm tabular text-ink-soft">{view ? Math.round(view.k * 100) : 100}%</span>
        <Tool label="Przybliż" onClick={() => zoom(1.2)}>
          <Plus className="size-4" />
        </Tool>
        <span className="mx-1 h-5 w-px bg-line" />
        <Tool
          label="Dopasuj do ekranu"
          onClick={() => {
            touched.current = false;
            setPos(Object.fromEntries(Object.entries(BOXES).map(([id, b]) => [id, { x: b.x, y: b.y }])) as typeof pos);
            fit();
          }}
        >
          <Maximize className="size-4" /> <span className="pr-1 text-sm">Dopasuj</span>
        </Tool>
      </div>

      {actions.error && (
        <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-high px-4 py-2 text-sm text-card shadow-lg" role="alert">
          {actions.error}
        </p>
      )}
    </div>
  );
}

function outHint(o: OutId, s: Settings, slackReady: boolean, manual: boolean): string {
  if (o === "led") return "pokazuje stan sali";
  if (o === "break") return `po ${s.break_after_min} min bez ruchu`;
  if (o === "slack") return !slackReady ? "brak webhooka na serwerze" : s.slack_alerts ? "alerty włączone" : "alerty wyłączone";
  return manual ? "ręcznie" : "automat";
}

function OutControl({ id, state, settings, led, actions }: { id: OutId; state: RoomState; settings: Settings; led: Led; actions: RoomActions }) {
  const { busy, control } = actions;
  if (id === "window_open")
    return (
      <Segmented label="Okno" value={state.window_open ? 1 : 0} disabled={busy} onChange={(v) => void control({ window_open: v === 1 })} options={[{ value: 0, label: "Zamkn." }, { value: 1, label: "Otwarte" }]} />
    );
  if (id === "heating_on" || id === "fan_on") {
    const on = Boolean(state[id]);
    return <Segmented label={OUT_LABEL[id]} value={on ? 1 : 0} disabled={busy} onChange={(v) => void control({ [id]: v === 1 })} options={[{ value: 0, label: "Wył." }, { value: 1, label: "Wł." }]} />;
  }
  if (id === "blinds_pct")
    return (
      <div className="flex items-center gap-1 rounded-lg border border-line bg-paper-deep p-0.5">
        <Tool label="Odsłoń żaluzje" disabled={busy || state.blinds_pct <= 0} onClick={() => void control({ blinds_pct: Math.max(0, state.blinds_pct - BLINDS_STEP) })}>
          <Minus className="size-4" />
        </Tool>
        <span className="w-11 text-center text-sm font-medium tabular">{state.blinds_pct}%</span>
        <Tool label="Zasłoń żaluzje" disabled={busy || state.blinds_pct >= 100} onClick={() => void control({ blinds_pct: Math.min(100, state.blinds_pct + BLINDS_STEP) })}>
          <Plus className="size-4" />
        </Tool>
      </div>
    );
  if (id === "led")
    return (
      <span className="flex items-center gap-2 pr-1 text-sm font-medium">
        <span className="size-3 rounded-full" style={{ background: LED[led].color, boxShadow: `0 0 0 4px ${LED[led].color}33` }} />
        {LED[led].label}
      </span>
    );
  if (id === "break") return <span className={cx("pr-1 text-sm font-medium", state.break_signal && "text-high")}>{state.break_signal ? "Czas na przerwę!" : "Praca"}</span>;
  return <Switch label="Alerty na Slacku" checked={settings.slack_alerts} disabled={busy} onChange={(v) => void actions.saveSettings({ slack_alerts: v })} />;
}

function Shell({
  id,
  pos,
  selected,
  dim,
  onSelect,
  label,
  accent,
  dark,
  children,
}: {
  id: NodeId;
  pos: { x: number; y: number };
  selected: boolean;
  dim: boolean;
  onSelect: (id: NodeId) => void;
  label: string;
  accent?: string;
  dark?: boolean;
  children: ReactNode;
}) {
  const b = BOXES[id];
  return (
    <div
      data-node={id}
      role="button"
      tabIndex={0}
      aria-pressed={selected}
      aria-label={label}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          onSelect(id);
        }
      }}
      className={cx(
        "absolute select-none overflow-hidden rounded-xl border shadow-[0_1px_2px_rgb(23_24_26/0.05),0_6px_16px_-10px_rgb(23_24_26/0.25)] outline-none transition-[opacity,box-shadow] duration-200 focus-visible:ring-2 focus-visible:ring-low",
        dark ? "border-ink bg-ink text-card" : "border-line bg-card",
        selected && "ring-2 ring-ink ring-offset-2 ring-offset-paper",
        dim && "opacity-35",
      )}
      style={{ left: pos.x, top: pos.y, width: b.w, height: b.h }}
    >
      {accent && <span aria-hidden className={cx("absolute inset-y-0 left-0 w-1", accent)} />}
      {children}
    </div>
  );
}

function IconTile({ icon: Icon, dark, spin }: { icon: LucideIcon; dark?: boolean; spin?: boolean }) {
  return (
    <span className={cx("grid size-9 shrink-0 place-items-center rounded-lg border", dark ? "border-card/25 text-card" : "border-line bg-paper text-ink-soft")}>
      <Icon aria-hidden className={cx("size-[18px]", spin && "animate-spin [animation-duration:1.2s]")} strokeWidth={1.8} />
    </span>
  );
}

function Tool({ children, label, onClick, disabled }: { children: ReactNode; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick} className="flex h-8 min-w-8 items-center justify-center gap-1.5 rounded-lg px-1.5 text-ink hover:bg-paper-deep disabled:opacity-35">
      {children}
    </button>
  );
}
