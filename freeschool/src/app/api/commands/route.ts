import { NextResponse, type NextRequest } from "next/server";
import { handle, jsonError } from "@/lib/api";
import { isManual } from "@/lib/balance";
import { must } from "@/lib/db";
import { deviceFromRequest, outdoor } from "@/lib/device";
import { summarize } from "@/lib/summary";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Reading, RoomState, Settings } from "@/lib/types";
import { getWeather } from "@/lib/weather";

/**
 * Arduino Nano pyta backend o polecenia BEZ wysyłania odczytu – np. urządzenie
 * z samym wentylatorem/przekaźnikiem albo szybkie odpytywanie między pomiarami.
 * Zwraca docelowy stan elementów wykonawczych, sygnały z ostatniego odczytu sali i pogodę.
 */
export const GET = handle(async (request: NextRequest) => {
  const device = await deviceFromRequest(request);
  if (!device) return jsonError(401, "Brak lub nieznany klucz urządzenia (x-device-key)");

  const db = supabaseAdmin();
  const [settings, state, reading, weather] = await Promise.all([
    db.from("settings").select("*").eq("room_id", device.room_id).single().then((r) => must(r, "settings") as Settings),
    db.from("room_state").select("*").eq("room_id", device.room_id).single().then((r) => must(r, "room_state") as RoomState),
    db
      .from("readings")
      .select("*")
      .eq("room_id", device.room_id)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then((r) => r.data as Reading | null),
    getWeather(),
  ]);

  const summary = summarize(reading, settings);
  return NextResponse.json({
    ok: true,
    actuators: {
      window_open: state.window_open,
      heating_on: state.heating_on,
      blinds_pct: state.blinds_pct,
      fan_on: Boolean(state.fan_on),
    },
    signals: {
      break: state.break_signal,
      posture: state.posture,
      led: summary.led,
      balance: summary.balance,
      manual: isManual(settings, state, new Date()),
      status: summary.status,
    },
    weather: outdoor(weather),
    last_reading_at: reading?.created_at ?? null,
    next_in_s: 5,
  });
});
