import { NextResponse, type NextRequest } from "next/server";
import { handle } from "@/lib/api";
import { deviceFromRequest, deviceKey } from "@/lib/device";
import { StationJson, fromStationJson, kLine, parseLines, toValues, type HardwareReport, type KState } from "@/lib/hardware";
import { applyManual, ingest, roomActuators } from "@/lib/ingest";

/**
 * Pomiary z płytek zespołu sprzętowego (UNO R4 / stacja Nano 33 BLE / most ESP8266).
 *
 * Przyjmuje:
 *  - text/plain: linie „S,…” i „O,…” dokładnie jak na przewodzie stacji (most USB/UDP: scripts/most.mjs),
 *  - application/json: format z docs/api_dla_zespolu_web.md (np. narzedzia/symulator_stacji.py).
 * Klucz urządzenia: nagłówek x-device-key albo ?key=… w adresie.
 *
 * Odpowiada w formacie pytania: tekst → „K,<grzanie>,<okno>,<wentylator>,<przerwa>”
 * (UNO przekazuje to wykonawcy ESP8266), JSON → krótki obiekt (< 200 B, jak w dokumentacji).
 */

/** Płytki wysyłają co sekundę – zapisujemy co najwyżej jeden odczyt na tyle sekund */
const MIN_GAP_S = 3;
const NEXT_IN_S = 5;
const MAX_BODY = 8 * 1024;

type Format = "text" | "json";

function reply(format: Format, status: number, k: KState | null, extra: Record<string, unknown> = {}, error?: string) {
  if (format === "text") {
    const body = error ? `BLAD,${error}\n` : `${kLine(k!)}\n`;
    return new NextResponse(body, { status, headers: { "content-type": "text/plain; charset=utf-8" } });
  }
  if (error) return NextResponse.json({ ok: false, blad: error }, { status });
  return NextResponse.json(
    {
      ok: true,
      grzanie: k!.heating_on ? 1 : 0,
      okno: k!.window_open ? 1 : 0,
      wentylator: k!.fan_on ? 1 : 0,
      przerwa: k!.break_signal ? 1 : 0,
      ...extra,
      nastepny_s: NEXT_IN_S,
    },
    { status },
  );
}

export const POST = handle(async (request: NextRequest) => {
  const raw = await request.text();
  const type = request.headers.get("content-type") ?? "";
  const looksLikeLines = /^\s*[SOTR],/.test(raw);
  const format: Format =
    type.includes("text/plain") ||
    looksLikeLines ||
    request.nextUrl.searchParams.get("format") === "k" ||
    (request.headers.get("accept") ?? "").startsWith("text/plain")
      ? "text"
      : "json";

  if (raw.length > MAX_BODY) return reply(format, 413, null, {}, "za duzo danych");
  if (!deviceKey(request)) return reply(format, 401, null, {}, "brak klucza (x-device-key albo ?key=)");

  let report: HardwareReport | null;
  let rejected = 0;
  if (format === "text" || looksLikeLines) {
    const parsed = parseLines(raw);
    report = parsed.report;
    rejected = parsed.rejected;
  } else {
    let json: unknown;
    try {
      json = JSON.parse(raw || "{}");
    } catch {
      return reply(format, 400, null, {}, "niepoprawny JSON");
    }
    const parsed = StationJson.safeParse(json);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      return reply(format, 400, null, {}, `${issue.path.join(".")}: ${issue.message}`.slice(0, 120));
    }
    report = fromStationJson(parsed.data);
  }

  const device = await deviceFromRequest(request);
  if (!device) return reply(format, 401, null, {}, "nieznany klucz urzadzenia");

  // ręczna zmiana z telefonu – zawsze, także gdy odczyt pomijamy (za często)
  if (report?.manual) await applyManual(device.room_id, report.manual);
  const measured =
    report !== null &&
    [report.temperature, report.humidity, report.airWeight, report.noiseWeight, report.gasRise, report.noisePct, report.motionPct]
      .some((v) => typeof v === "number") ||
    (report?.bands.length ?? 0) > 0;
  if (report && !measured) report = null;

  const now = new Date();
  const recent = device.last_seen_at && now.getTime() - Date.parse(device.last_seen_at) < MIN_GAP_S * 1000;

  // Nic do zapisania albo za często: tylko aktualne polecenia (płytka i tak dostaje odpowiedź)
  if (!report || recent) {
    const state = await roomActuators(device.room_id);
    if (!report && rejected) return reply(format, 400, null, {}, `odrzucono ${rejected} linii`);
    return reply(format, 200, state, { zapisano: false });
  }

  const data = report;
  const { actuators, signals, outside } = await ingest({
    device,
    now,
    build: (settings) => toValues(data, settings),
  });

  return reply(
    format,
    200,
    { ...actuators, break_signal: signals.break },
    { zapisano: true, reczny: signals.manual ? 1 : 0, smog: outside.smog ? 1 : 0 },
  );
});
