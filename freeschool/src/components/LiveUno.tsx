"use client";
import { ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { useStoredFlag } from "@/hooks/useStoredFlag";
import { decide, isManual, type DecideSettings } from "@/lib/balance";
import { METRIC_KEYS, statusText, type Status } from "@/lib/metrics";
import { summarize } from "@/lib/summary";
import type { Reading, Room, RoomEvent, RoomState, Settings } from "@/lib/types";
import { Board } from "./board/Board";
import type { ControlBody, NodeId, RoomActions } from "./board/graph";
import { Inspector } from "./board/Inspector";
import { Header } from "./Header";
import { cx } from "./ui";

/**
 * Ten sam panel co /dashboard, ale dane idą prosto z UNO R4 (firmware/uno_r4_telefon) przez /api/uno:
 * bez Supabase i bez internetu – wystarczy, że komputer jest w sieci „RownowagaKlasy”.
 * Automat, tryb ręczny i dziennik działają lokalnie w przeglądarce.
 */

interface Stan {
  t: number;
  h: number;
  g: number;
  r: number;
  o: number;
  gr: number;
  w: number;
}

const ROOM: Room = { id: "uno-na-zywo", name: "Klasa · UNO na żywo", created_at: new Date(0).toISOString() };
const POLL_MS = 1000;

const SETTINGS: DecideSettings = {
  temperature_min: 20, temperature_max: 24,
  humidity_min: 40, humidity_max: 60,
  co2_min: 0, co2_max: 1000,
  noise_db_min: 35, noise_db_max: 65,
  lux_min: 300, lux_max: 1000,
  motion_level_min: 10, motion_level_max: 70,
  distance_cm_min: 30, distance_cm_max: 60,
  occupancy_min: 1, occupancy_max: 30,
  temperature_hyst: 0.5, co2_hyst: 150,
  auto_mode: false, break_after_min: 45, alert_cooldown_min: 10, override_minutes: 30, slack_alerts: false,
};

/** Gwar z mikrofonu telefonu (0–100 %) → dB w skali panelu: 10 % ≈ 35 dB, 70 % ≈ 65 dB */
const gwarToDb = (g: number) => Math.round(30 + g * 0.5);

let eventId = 1;

export function LiveUno() {
  const router = useRouter();
  const now = useNow(1000);
  const [stan, setStan] = useState<Stan | null>(null);
  const [seenAt, setSeenAt] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [settings, setSettings] = useState<Settings>({ ...SETTINGS, room_id: ROOM.id, updated_at: ROOM.created_at });
  const [overrideUntil, setOverrideUntil] = useState<string | null>(null);
  const [events, setEvents] = useState<RoomEvent[]>([]);
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [panelHidden, setPanelHidden] = useStoredFlag("freeschool-panel-hidden");

  const lastPush = useRef(0);
  const prev = useRef<Stan | null>(null);
  const prevStatus = useRef<Record<string, Status | null>>({});

  const log = useCallback((kind: RoomEvent["kind"], message: string, metric: string | null = null, value: number | null = null) => {
    const e: RoomEvent = {
      id: eventId++,
      room_id: ROOM.id,
      created_at: new Date().toISOString(),
      metric,
      kind,
      message,
      value,
      notified: false,
    };
    setEvents((es) => [e, ...es].slice(0, 50));
  }, []);

  const push = useCallback(async (body: Partial<Record<"o" | "gr" | "w", boolean>>) => {
    lastPush.current = Date.now();
    const res = await fetch("/api/uno", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const j = await res.json();
    if (!j.ok) throw new Error(j.blad ?? "UNO nie przyjęło zmiany");
    prev.current = j;
    setStan(j);
    setSeenAt(Date.now());
  }, []);

  /**
   * Każdy nowy stan z UNO: dziennik (zmiany z telefonu, czujniki poza normą) i automat w przeglądarce.
   * Wołane z odpytywania (zewnętrzny system), więc czyta najświeższe ustawienia z refów.
   */
  const live = useRef({ settings, overrideUntil, busy });
  useEffect(() => {
    live.current = { settings, overrideUntil, busy };
  });
  const onStan = useRef<(j: Stan) => void>(() => {});
  useEffect(() => {
    onStan.current = (stan: Stan) => {
      const { settings: s, overrideUntil: ov, busy: b } = live.current;
      const at = new Date();
      const values = { temperature: stan.t, humidity: stan.h, noise_db: gwarToDb(stan.g), motion_level: stan.r };
      const sum = summarize(values, s);

      const p = prev.current;
      prev.current = stan;
      let override = ov;
      if (p && Date.now() - lastPush.current > 3000) {
        const msgs: string[] = [];
        if (p.o !== stan.o) msgs.push(stan.o ? "okno otwarte" : "okno zamknięte");
        if (p.gr !== stan.gr) msgs.push(stan.gr ? "ogrzewanie włączone" : "ogrzewanie wyłączone");
        if (p.w !== stan.w) msgs.push(stan.w ? "wentylator włączony" : "wentylator wyłączony");
        if (msgs.length) {
          log("action", `Ręcznie (telefon): ${msgs.join(", ")}`, "manual");
          if (s.auto_mode) {
            override = new Date(Date.now() + s.override_minutes * 60_000).toISOString();
            setOverrideUntil(override);
          }
        }
      }
      for (const k of METRIC_KEYS) {
        const st = sum.status[k];
        const was = prevStatus.current[k];
        if (was !== undefined && st !== was && (st === "low" || st === "high")) log(st, statusText(k, st), k, values[k as keyof typeof values] ?? null);
        prevStatus.current[k] = st;
      }

      // automat: decyzja z progów sali → polecenie do UNO
      if (!s.auto_mode || isManual(s, { override_until: override }, at) || b || Date.now() - lastPush.current < 3000) return;
      const st: RoomState = {
        room_id: ROOM.id, window_open: stan.o === 1, heating_on: stan.gr === 1, blinds_pct: 0, fan_on: stan.w === 1,
        break_signal: false, posture: null, override_until: override, updated_at: at.toISOString(),
      };
      const { actuators, actions: acts } = decide({ values, settings: s, state: st, now: at, minutesWithoutMotion: null, weather: null });
      const body: Partial<Record<"o" | "gr" | "w", boolean>> = {};
      if (actuators.window_open !== st.window_open) body.o = actuators.window_open;
      if (actuators.heating_on !== st.heating_on) body.gr = actuators.heating_on;
      if (actuators.fan_on !== st.fan_on) body.w = actuators.fan_on;
      if (!Object.keys(body).length) return;
      for (const a of acts) log("action", a.message, a.actuator);
      push(body).catch((e: Error) => setError(e.message));
    };
  }, [log, push]);

  // odczyt z UNO co sekundę
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const j = await (await fetch("/api/uno", { cache: "no-store" })).json();
        if (stop) return;
        if (!j.ok) return setError(j.blad ?? "Brak połączenia z UNO");
        setError(null);
        setStan(j);
        setSeenAt(Date.now());
        onStan.current(j);
      } catch {
        if (!stop) setError("Serwer panelu nie odpowiada");
      }
    };
    void tick();
    const id = setInterval(tick, POLL_MS);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, []);

  const reading: Reading | null = useMemo(
    () =>
      stan && seenAt
        ? {
            id: seenAt,
            room_id: ROOM.id,
            device_id: null,
            created_at: new Date(seenAt).toISOString(),
            temperature: stan.t,
            humidity: stan.h,
            co2: null,
            noise_db: gwarToDb(stan.g),
            lux: null,
            motion_level: stan.r,
            distance_cm: null,
            occupancy: null,
            window_open: stan.o === 1,
            heating_on: stan.gr === 1,
            blinds_pct: 0,
            fan_on: stan.w === 1,
          }
        : null,
    [stan, seenAt],
  );

  const state: RoomState = {
    room_id: ROOM.id,
    window_open: stan?.o === 1,
    heating_on: stan?.gr === 1,
    blinds_pct: 0,
    fan_on: stan?.w === 1,
    break_signal: false,
    posture: null,
    override_until: overrideUntil,
    updated_at: new Date(seenAt ?? 0).toISOString(),
  };

  const summary = useMemo(() => summarize(reading, settings), [reading, settings]);
  const manual = isManual(settings, { override_until: overrideUntil }, new Date(now));
  const mode = !settings.auto_mode ? "manual" : settings.auto_mode && manual ? "override" : "auto";
  const online = !error && seenAt !== null && now - seenAt < 5000;

  const actions: RoomActions = {
    busy,
    error,
    control: async (body: ControlBody) => {
      setBusy(true);
      try {
        if (body.resume_auto) {
          setOverrideUntil(null);
          log("action", "Powrót do trybu automatycznego", "manual");
          return;
        }
        const zmiana: Partial<Record<"o" | "gr" | "w", boolean>> = {};
        if (body.window_open !== undefined) zmiana.o = body.window_open;
        if (body.heating_on !== undefined) zmiana.gr = body.heating_on;
        if (body.fan_on !== undefined) zmiana.w = body.fan_on;
        if (!Object.keys(zmiana).length) return;
        await push(zmiana);
        if (settings.auto_mode) setOverrideUntil(new Date(Date.now() + settings.override_minutes * 60_000).toISOString());
        const msgs = [
          zmiana.o !== undefined && (zmiana.o ? "okno otwarte" : "okno zamknięte"),
          zmiana.gr !== undefined && (zmiana.gr ? "ogrzewanie włączone" : "ogrzewanie wyłączone"),
          zmiana.w !== undefined && (zmiana.w ? "wentylator włączony" : "wentylator wyłączony"),
        ].filter(Boolean);
        log("action", `Ręcznie: ${msgs.join(", ")}`, "manual");
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setBusy(false);
      }
    },
    saveSettings: async (patch: Partial<Settings>) => {
      setSettings((s) => ({ ...s, ...patch, updated_at: new Date().toISOString() }));
      if (patch.auto_mode !== undefined) {
        setOverrideUntil(null);
        log("action", patch.auto_mode ? "Automat włączony" : "Automat wyłączony", "manual");
      }
      return null;
    },
  };

  const panelOpen = !panelHidden || selected !== null;
  const shared = {
    reading,
    settings,
    state,
    summary,
    weather: null,
    online,
    live: online,
    mode,
    now,
    slackReady: false,
    actions,
    selected,
    onSelect: setSelected,
    deviceName: "UNO R4 WiFi",
  } as const;

  return (
    <div className="flex min-h-dvh flex-col bg-paper lg:h-dvh lg:flex-row lg:overflow-hidden">
      <div className={cx("relative min-w-0 shrink-0 lg:h-auto lg:flex-1 lg:shrink", panelOpen ? "h-[72dvh]" : "h-dvh")}>
        <Board {...shared} className="h-full" />
        <Header
          room={ROOM}
          rooms={[ROOM]}
          onSwitch={() => {}}
          onBack={() => router.push("/dashboard")}
          online={online}
          lastReadingAt={reading?.created_at ?? null}
          now={now}
          mode={mode}
          overrideUntil={overrideUntil}
          showLogout={false}
          onMode={() => setSelected("auto")}
          onSettings={() => setSelected("device")}
          onLogout={() => {}}
          weather={null}
        />
        {error && (
          <div className="absolute inset-x-4 top-20 z-10 mx-auto max-w-2xl rounded-xl border border-high/40 bg-high-wash px-4 py-3 text-sm text-high" role="alert">
            {error}
          </div>
        )}
        <button
          type="button"
          onClick={() => {
            setPanelHidden(panelOpen);
            if (panelOpen) setSelected(null);
          }}
          aria-expanded={panelOpen}
          aria-controls="room-panel"
          aria-label={panelOpen ? "Schowaj panel" : "Pokaż panel"}
          title={panelOpen ? "Schowaj panel" : "Pokaż panel"}
          className="absolute bottom-4 right-4 z-10 grid size-10 place-items-center rounded-full border border-line bg-card text-ink-soft shadow-[0_1px_2px_rgb(23_24_26/0.05),0_6px_16px_-10px_rgb(23_24_26/0.3)] transition-colors hover:bg-paper-deep hover:text-ink lg:bottom-auto lg:right-0 lg:top-1/2 lg:h-16 lg:w-7 lg:-translate-y-1/2 lg:rounded-l-xl lg:rounded-r-none lg:border-r-0"
        >
          <ChevronRight aria-hidden className={cx("size-4 transition-transform", panelOpen ? "rotate-90 lg:rotate-0" : "-rotate-90 lg:rotate-180")} />
        </button>
      </div>
      <aside
        id="room-panel"
        inert={!panelOpen}
        className={cx(
          "border-t border-line bg-paper-deep lg:my-3 lg:w-[372px] lg:shrink-0 lg:overflow-y-auto lg:rounded-2xl lg:border lg:shadow-[0_8px_30px_-16px_rgb(23_24_26/0.3)] lg:transition-[margin,visibility] lg:duration-300 lg:ease-out motion-reduce:transition-none",
          panelOpen ? "lg:mr-3" : "max-lg:hidden lg:invisible lg:mr-[-372px]",
        )}
      >
        <Inspector {...shared} roomId={ROOM.id} events={events} onSettings={() => setSelected("device")} />
      </aside>
    </div>
  );
}
