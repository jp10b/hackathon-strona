import "server-only";
import { after } from "next/server";
import { getAirQuality, isSmog, smogDemoUntilIso, type AirQuality } from "./airQuality";
import { decide, type DecideWeather } from "./balance";
import { must } from "./db";
import { processEvents } from "./events";
import { isNum } from "./metrics";
import { supabaseAdmin } from "./supabase/server";
import type { Actuators, MetricValues, RoomState, Settings, Signals } from "./types";
import { getWeather, type Weather } from "./weather";

/** Wartości jednego odczytu (kolumny tabeli readings) */
export type ReadingValues = MetricValues & {
  window_open?: boolean | null;
  heating_on?: boolean | null;
  blinds_pct?: number | null;
  fan_on?: boolean | null;
};

export interface DeviceRef {
  id: string;
  room_id: string;
}

/** Opad [mm / 15 min], od którego uznajemy, że pada */
export const RAIN_MM = 0.2;

export interface Outside {
  weather: Weather | null;
  air: AirQuality | null;
  smog: boolean;
  smogDemo: boolean;
  rain: boolean;
}

/** Warunki za oknem: pogoda, smog (z symulacją dla jury) i deszcz (Open-Meteo albo czujnik stacji). */
export async function getOutside(stationRain?: boolean | null): Promise<Outside> {
  const [weather, air] = await Promise.all([getWeather(), getAirQuality()]);
  const smogDemo = smogDemoUntilIso() !== null;
  const rainOutside = isNum(weather?.precipitation) && weather.precipitation >= RAIN_MM;
  return { weather, air, smog: smogDemo || isSmog(air), smogDemo, rain: Boolean(stationRain) || rainOutside };
}

function decideWeather(o: Outside): DecideWeather | null {
  if (!o.weather && !o.smog && !o.rain) return null;
  return {
    temperature: o.weather?.temperature ?? null,
    humidity: o.weather?.humidity ?? null,
    smog: o.smog,
    rain: o.rain,
  };
}

export interface IngestResult {
  actuators: Actuators;
  signals: Signals;
  outside: Outside;
}

/**
 * Zapis odczytu + decyzja automatu + zdarzenia (Slack po odpowiedzi).
 * `build` dostaje progi sali – dane z płytek skaluje się do nich (wagi → wartości).
 */
export async function ingest({
  device,
  now,
  build,
}: {
  device: DeviceRef;
  now: Date;
  build: (settings: Settings) => {
    values: ReadingValues;
    /** podane przez opaski; undefined = policz z historii odczytów */
    minutesWithoutMotion?: number | null;
    rain?: boolean | null;
  };
}): Promise<IngestResult> {
  const db = supabaseAdmin();
  const roomId = device.room_id;

  const [settings, state] = await Promise.all([
    db.from("settings").select("*").eq("room_id", roomId).single().then((r) => must(r, "settings") as Settings),
    db.from("room_state").select("*").eq("room_id", roomId).single().then((r) => must(r, "room_state") as RoomState),
  ]);
  const built = build(settings);
  const values = built.values;

  // kolumna fan_on istnieje dopiero po migracji 20261212010000_wentylator.sql
  const hasFan = "fan_on" in state;
  const reading = { ...values };
  if (!hasFan) delete reading.fan_on;

  const [, minutesWithoutMotion, outside] = await Promise.all([
    db
      .from("readings")
      .insert({ room_id: roomId, device_id: device.id, created_at: now.toISOString(), ...reading })
      .then(({ error }) => {
        if (error) throw new Error(`readings: ${error.message}`);
      }),
    built.minutesWithoutMotion !== undefined
      ? built.minutesWithoutMotion
      : minutesSinceMotion(roomId, values.motion_level, settings.motion_level_min, now),
    getOutside(built.rain),
  ]);

  const decision = decide({ values, settings, state, now, minutesWithoutMotion, weather: decideWeather(outside) });
  const { actuators, signals } = decision;
  // bez kolumny fan_on stan wentylatora się nie zapisze – nie zaśmiecaj dziennika powtórkami
  const actions = hasFan ? decision.actions : decision.actions.filter((a) => a.actuator !== "fan_on");

  // Zapisujemy tylko to, co się zmieniło – żeby nie nadpisać równoległego sterowania ręcznego
  const patch: Partial<RoomState> = {};
  if (actuators.window_open !== state.window_open) patch.window_open = actuators.window_open;
  if (actuators.heating_on !== state.heating_on) patch.heating_on = actuators.heating_on;
  if (actuators.blinds_pct !== state.blinds_pct) patch.blinds_pct = actuators.blinds_pct;
  if (hasFan && actuators.fan_on !== Boolean(state.fan_on)) patch.fan_on = actuators.fan_on;
  if (signals.break !== state.break_signal) patch.break_signal = signals.break;
  if (signals.posture !== state.posture) patch.posture = signals.posture;

  await Promise.all([
    Object.keys(patch).length
      ? db
          .from("room_state")
          .update(patch)
          .eq("room_id", roomId)
          .then(({ error }) => {
            if (error) throw new Error(`room_state: ${error.message}`);
          })
      : null,
    db
      .from("devices")
      .update({ last_seen_at: now.toISOString() })
      .eq("id", device.id)
      .then(({ error }) => {
        if (error) console.error("[ingest] last_seen_at:", error.message);
      }),
  ]);

  // Zdarzenia i Slack po wysłaniu odpowiedzi – płytka nie czeka
  after(async () => {
    try {
      await processEvents(db, {
        roomId,
        settings,
        values,
        status: signals.status,
        actions,
        breakStarted: signals.break && !state.break_signal,
        now,
      });
    } catch (err) {
      console.error("[ingest] events:", err);
    }
  });

  return { actuators, signals, outside };
}

/**
 * Ręczna zmiana z płytki (telefon → UNO R4 → linia „R”): jak przełącznik w panelu –
 * tryb ręczny na override_minutes, wpis w dzienniku. Zmienia tylko to, co faktycznie inne.
 */
export async function applyManual(
  roomId: string,
  manual: { window_open: boolean; heating_on: boolean; fan_on: boolean },
  source = "telefon",
): Promise<void> {
  const db = supabaseAdmin();
  const [settings, current] = await Promise.all([
    db.from("settings").select("override_minutes").eq("room_id", roomId).single()
      .then((r) => must(r, "settings") as Pick<Settings, "override_minutes">),
    db.from("room_state").select("*").eq("room_id", roomId).single().then((r) => must(r, "room_state") as RoomState),
  ]);
  const hasFan = "fan_on" in current;
  const heating = manual.window_open ? false : manual.heating_on; // nie grzejemy przy otwartym oknie

  const patch: Partial<RoomState> = {};
  const msgs: string[] = [];
  if (manual.window_open !== current.window_open) {
    patch.window_open = manual.window_open;
    msgs.push(manual.window_open ? "okno otwarte" : "okno zamknięte");
  }
  if (heating !== current.heating_on) {
    patch.heating_on = heating;
    msgs.push(heating ? "ogrzewanie włączone" : "ogrzewanie wyłączone");
  }
  if (hasFan && manual.fan_on !== Boolean(current.fan_on)) {
    patch.fan_on = manual.fan_on;
    msgs.push(manual.fan_on ? "wentylator włączony" : "wentylator wyłączony");
  }
  if (!msgs.length) return;

  patch.override_until = new Date(Date.now() + settings.override_minutes * 60_000).toISOString();
  const { error } = await db.from("room_state").update(patch).eq("room_id", roomId);
  if (error) throw new Error(`room_state: ${error.message}`);
  const ev = await db
    .from("events")
    .insert({ room_id: roomId, kind: "action", metric: "manual", message: `Ręcznie (${source}): ${msgs.join(", ")}` });
  if (ev.error) console.error("[ingest] event:", ev.error.message);
}

/** Aktualny stan elementów wykonawczych sali (bez zapisu odczytu) */
export async function roomActuators(roomId: string): Promise<RoomState> {
  const db = supabaseAdmin();
  return must(await db.from("room_state").select("*").eq("room_id", roomId).single(), "room_state") as RoomState;
}

/**
 * Minuty od ostatniego odczytu z ruchem (motion_level >= próg).
 * null, gdy urządzenie nie wysyła motion_level.
 */
async function minutesSinceMotion(
  roomId: string,
  motion: number | null | undefined,
  threshold: number,
  now: Date,
): Promise<number | null> {
  if (!isNum(motion)) return null;
  if (motion >= threshold) return 0;

  const db = supabaseAdmin();
  const last = await db
    .from("readings")
    .select("created_at")
    .eq("room_id", roomId)
    .gte("motion_level", threshold)
    .lt("created_at", now.toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (last.error) throw new Error(`readings (ruch): ${last.error.message}`);

  let since = last.data?.created_at as string | undefined;
  if (!since) {
    // Ruchu jeszcze nie było – liczymy od pierwszego odczytu z czujnikiem ruchu (max 24 h wstecz)
    const first = await db
      .from("readings")
      .select("created_at")
      .eq("room_id", roomId)
      .not("motion_level", "is", null)
      .gte("created_at", new Date(now.getTime() - 24 * 3600_000).toISOString())
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();
    if (first.error) throw new Error(`readings (ruch): ${first.error.message}`);
    since = first.data?.created_at as string | undefined;
  }
  if (!since) return 0;
  return Math.max(0, (now.getTime() - new Date(since).getTime()) / 60_000);
}
