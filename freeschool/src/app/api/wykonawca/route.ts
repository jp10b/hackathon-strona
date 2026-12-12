import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { deviceFromRequest } from "@/lib/device";
import { kLine } from "@/lib/hardware";
import { roomActuators } from "@/lib/ingest";
import { supabaseAdmin } from "@/lib/supabase/server";

/**
 * Wykonawca ESP8266 (src/wykonawca) pyta, co ma robić – wersja HTTP protokołu UDP „E” → „K,…”.
 * Odpowiedź: „K,<grzanie>,<okno>,<wentylator>,<przerwa>” (wykonawca czyta dwa pierwsze pola).
 * Klucz urządzenia: nagłówek x-device-key albo ?key=…
 */
export const GET = handle(async (request: NextRequest) => {
  const text = (body: string, status = 200) =>
    new NextResponse(`${body}\n`, { status, headers: { "content-type": "text/plain; charset=utf-8" } });

  const device = await deviceFromRequest(request);
  if (!device) return text("BLAD,nieznany klucz urzadzenia", 401);
  // pytanie o polecenia = płytka żyje (panel pokazuje „online” także bez pomiarów)
  const [state] = await Promise.all([
    roomActuators(device.room_id),
    supabaseAdmin()
      .from("devices")
      .update({ last_seen_at: new Date().toISOString() })
      .eq("id", device.id)
      .then(({ error }) => {
        if (error) console.error("[wykonawca] last_seen_at:", error.message);
      }),
  ]);
  return text(kLine(state));
});
