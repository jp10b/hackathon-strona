import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, jsonError, readJson, zodMessage } from "@/lib/api";
import { deviceFromRequest, deviceKey, outdoor } from "@/lib/device";
import { ingest } from "@/lib/ingest";
import type { IngestResponse } from "@/lib/types";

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
  if (!deviceKey(request)) return jsonError(401, "Brak lub niepoprawny nagłówek x-device-key");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error));

  const device = await deviceFromRequest(request);
  if (!device) return jsonError(401, "Brak lub nieznany klucz urządzenia (x-device-key)");

  const { actuators, signals, outside } = await ingest({
    device,
    now: new Date(),
    build: () => ({ values: parsed.data }),
  });

  const body: IngestResponse = { ok: true, actuators, signals, weather: outdoor(outside.weather), next_in_s: NEXT_IN_S };
  return NextResponse.json(body);
});
