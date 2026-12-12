import { connection, NextResponse, type NextRequest } from "next/server";
import { handle, isAdmin, jsonError } from "@/lib/api";
import { deviceFromRequest } from "@/lib/device";
import { getWeather } from "@/lib/weather";

/**
 * Pogoda na zewnątrz (Open-Meteo, odświeżana co 10 min) – dla Arduino Nano (x-device-key)
 * i dla panelu (cookie). Zawiera prognozę temperatury na najbliższe 12 h.
 */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  const allowed = request.headers.get("x-device-key") ? Boolean(await deviceFromRequest(request)) : await isAdmin(request);
  if (!allowed) return jsonError(401, "Podaj x-device-key albo zaloguj się do panelu");

  const weather = await getWeather();
  if (!weather) return jsonError(503, "Open-Meteo chwilowo nie odpowiada – spróbuj za minutę");
  return NextResponse.json({ ok: true, weather });
});
