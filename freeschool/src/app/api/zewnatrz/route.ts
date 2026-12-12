import { connection, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { setSmogDemo, SMOG_DEMO_MINUTES } from "@/lib/airQuality";
import { handle, isAdmin, jsonError, readJson, zodMessage } from "@/lib/api";
import { getOutside } from "@/lib/ingest";

/** Dane starsze niż tyle uznajemy za nieaktualne (stacja wtedy używa własnych czujników) */
const FRESH_MS = 2 * 3600_000;

/**
 * Powietrze za oknem dla stacji w sali (docs/api_dla_zespolu_web.md): płaski JSON < 500 B,
 * bez logowania – to dane publiczne (Open-Meteo: pogoda + jakość powietrza).
 */
export const GET = handle(async () => {
  await connection();
  const o = await getOutside();
  const observed = o.air?.observed_at ?? o.weather?.observed_at ?? null;
  const fresh = observed !== null && Date.now() - Date.parse(observed) < FRESH_MS;
  return NextResponse.json({
    aktualne: o.smogDemo || fresh,
    smog: o.smog,
    deszcz: o.rain,
    pm25: o.air?.pm25 ?? null,
    pm10: o.air?.pm10 ?? null,
    indeks: o.air?.aqi ?? null,
    temperatura_c: o.weather?.temperature ?? null,
    wilgotnosc_proc: o.weather?.humidity ?? null,
    zrodlo: o.smogDemo ? "symulacja" : "open-meteo",
    pobrano: observed,
  });
});

const Body = z.object({ symuluj_smog: z.boolean() });

/** Pokaz dla jury: włącz/wyłącz udawany smog (tylko zalogowany panel). Sam gaśnie po 15 min. */
export const POST = handle(async (request: NextRequest) => {
  if (!(await isAdmin(request))) return jsonError(401, "Zaloguj się do panelu");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error));
  const until = setSmogDemo(parsed.data.symuluj_smog);
  return NextResponse.json({ ok: true, symulacja_do: until, minut: until ? SMOG_DEMO_MINUTES : 0 });
});
