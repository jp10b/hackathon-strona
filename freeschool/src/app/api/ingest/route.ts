import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, jsonError, readJson, zodMessage } from "@/lib/api";
import { decide } from "@/lib/balance";
import { must } from "@/lib/db";
import { deviceFromRequest, outdoor } from "@/lib/device";
import { processEvents } from "@/lib/events";
import { isNum } from "@/lib/metrics";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { IngestResponse, RoomState, Settings } from "@/lib/types";
import { getWeather } from "@/lib/weather";

/** Co ile sekund Arduino Nano ma wysłać kolejny odczyt */
const NEXT_IN_S = 10;

const num = (min: number, max: number) => z.number().min(min).max(max).nullish();

const Body = z.object({
  temperature: num(-40, 85),
  humidity: num(0, 100),
  co2: num(0, 40000),
  noise_db: num(0, 160),
  lux: num(0, 200000),
  motion_level: num(0, 100),
  distance_cm: num(0, 500),
  occupancy: num(0, 1000),
  window_open: z.boolean().nullish(),
  heating_on: z.boolean().nullish(),
  blinds_pct: z.number().int().min(0).max(100).nullish(),
  fan_on: z.boolean().nullish(),
});

export const POST = handle(async (request: NextRequest) => {
  if (!request.headers.get("x-device-key")) return jsonError(401, "Brak lub niepoprawny nagłówek x-device-key");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error));
  const values = parsed.data;

  const db = supabaseAdmin();
  const device = await deviceFromRequest(request);
  if (!device) return jsonError(401, "Brak lub nieznany klucz urządzenia (x-device-key)");

  const roomId: string = device.room_id;
  const now = new Date();

  const [settings, state, weather] = await Promise.all([
    db.from("settings").select("*").eq("room_id", roomId).single().then((r) => must(r, "settings") as Settings),
    db.from("room_state").select("*").eq("room_id", roomId).single().then((r) => must(r, "room_state") as RoomState),
    getWeather(),
  ]);
  // kolumna fan_on istnieje dopiero po migracji 20261212010000_wentylator.sql
  const hasFan = "fan_on" in state;
  const reading = { ...values };
  if (!hasFan) delete reading.fan_on;

  // Odczyt + minuty bez ruchu (równolegle)
  const [, minutesWithoutMotion] = await Promise.all([
    db
      .from("readings")
      .insert({ room_id: roomId, device_id: device.id, created_at: now.toISOString(), ...reading })
      .then(({ error }) => {
        if (error) throw new Error(`readings: ${error.message}`);
      }),
    minutesSinceMotion(roomId, values.motion_level, settings.motion_level_min, now),
  ]);

  const decision = decide({ values, settings, state, now, minutesWithoutMotion, weather });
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

  // Zdarzenia i Slack po wysłaniu odpowiedzi – Arduino Nano nie czeka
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

  const body: IngestResponse = { ok: true, actuators, signals, weather: outdoor(weather), next_in_s: NEXT_IN_S };
  return NextResponse.json(body);
});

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
