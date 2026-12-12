import "server-only";
import { location } from "./weather";

/**
 * Jakość powietrza na zewnątrz (smog) z Open-Meteo Air Quality (bez klucza API).
 * Stacja w sali pyta o to przez GET /api/zewnatrz: przy smogu okno zostaje zamknięte.
 * Wynik trzymamy w pamięci 10 min, jak pogodę.
 */

export interface AirQuality {
  /** PM2.5 [µg/m³] */
  pm25: number | null;
  /** PM10 [µg/m³] */
  pm10: number | null;
  /** Europejski indeks jakości powietrza (0 = bardzo dobre, 100+ = bardzo złe) */
  aqi: number | null;
  /** Czas pomiaru (ISO, UTC) */
  observed_at: string;
}

/** Progi smogu: norma dobowa PM10 (UE) i próg PM2.5, powyżej którego nie wietrzymy */
export const SMOG_PM25 = 25;
export const SMOG_PM10 = 50;

export function isSmog(a: Pick<AirQuality, "pm25" | "pm10"> | null): boolean {
  if (!a) return false;
  return (a.pm25 !== null && a.pm25 > SMOG_PM25) || (a.pm10 !== null && a.pm10 > SMOG_PM10);
}

const TTL_MS = 10 * 60_000;
let cache: { at: number; key: string; value: AirQuality } | null = null;
let inflight: Promise<AirQuality | null> | null = null;

export function airQualityUrl(): string {
  const { lat, lon } = location();
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "pm10,pm2_5,european_aqi",
    timezone: "Europe/Warsaw",
  });
  return `https://air-quality-api.open-meteo.com/v1/air-quality?${params}`;
}

interface AirQualityResponse {
  utc_offset_seconds?: number;
  current?: { time: string; pm10?: number | null; pm2_5?: number | null; european_aqi?: number | null };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function parseAirQuality(json: AirQualityResponse): AirQuality | null {
  const c = json.current;
  if (!c?.time) return null;
  const value = { pm25: num(c.pm2_5), pm10: num(c.pm10), aqi: num(c.european_aqi) };
  if (value.pm25 === null && value.pm10 === null) return null;
  const observed = new Date(Date.parse(`${c.time}:00Z`) - (json.utc_offset_seconds ?? 0) * 1000);
  return { ...value, observed_at: observed.toISOString() };
}

/** Aktualna jakość powietrza; null, gdy Open-Meteo nie odpowiada (wtedy starsze dane z pamięci). */
export async function getAirQuality(): Promise<AirQuality | null> {
  const url = airQualityUrl();
  if (cache && cache.key === url && Date.now() - cache.at < TTL_MS) return cache.value;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
      if (!res.ok) throw new Error(`Open-Meteo AQ HTTP ${res.status}`);
      const value = parseAirQuality((await res.json()) as AirQualityResponse);
      if (!value) throw new Error("Open-Meteo AQ: brak danych bieżących");
      cache = { at: Date.now(), key: url, value };
      return value;
    } catch (err) {
      console.error("[air]", err instanceof Error ? err.message : err);
      return cache?.value ?? null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

/**
 * Pokaz dla jury: „symuluj smog” bez czekania na prawdziwy smog.
 * Trzymane w pamięci serwera i samo wygasa, żeby nie zostało włączone na zawsze.
 */
let smogDemoUntil = 0;
export const SMOG_DEMO_MINUTES = 15;

export function setSmogDemo(on: boolean, now = Date.now()): string | null {
  smogDemoUntil = on ? now + SMOG_DEMO_MINUTES * 60_000 : 0;
  return on ? new Date(smogDemoUntil).toISOString() : null;
}

export function smogDemoUntilIso(now = Date.now()): string | null {
  return smogDemoUntil > now ? new Date(smogDemoUntil).toISOString() : null;
}
