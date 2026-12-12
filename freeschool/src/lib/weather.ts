import "server-only";

/**
 * Pogoda na zewnątrz z Open-Meteo (bez klucza API).
 * Domyślnie Warszawa; inną lokalizację ustawisz przez WEATHER_LAT / WEATHER_LON.
 * Wynik trzymamy w pamięci przez 10 min, żeby nie pytać Open-Meteo przy każdym odczycie Arduino Nano.
 */

export interface Weather {
  /** Temperatura na zewnątrz [°C] */
  temperature: number;
  /** Wilgotność na zewnątrz [%] */
  humidity: number;
  /** Opad w ostatnim kwadransie [mm]; null, gdy Open-Meteo go nie podało */
  precipitation: number | null;
  /** Czas pomiaru Open-Meteo (ISO, UTC) */
  observed_at: string;
  /** Prognoza temperatury na najbliższe godziny */
  forecast: { time: string; temperature: number }[];
  latitude: number;
  longitude: number;
  source: "open-meteo";
}

const TTL_MS = 10 * 60_000;
const FORECAST_HOURS = 12;

let cache: { at: number; key: string; value: Weather } | null = null;
let inflight: Promise<Weather | null> | null = null;

export function location() {
  const lat = Number(process.env.WEATHER_LAT ?? 52.23);
  const lon = Number(process.env.WEATHER_LON ?? 21.01);
  return { lat: Number.isFinite(lat) ? lat : 52.23, lon: Number.isFinite(lon) ? lon : 21.01 };
}

export function weatherUrl(): string {
  const { lat, lon } = location();
  const params = new URLSearchParams({
    latitude: String(lat),
    longitude: String(lon),
    current: "temperature_2m,relative_humidity_2m,precipitation",
    hourly: "temperature_2m",
    timezone: "Europe/Warsaw",
    forecast_days: "2",
  });
  return `https://api.open-meteo.com/v1/forecast?${params}`;
}

interface OpenMeteoResponse {
  latitude: number;
  longitude: number;
  utc_offset_seconds: number;
  current?: { time: string; temperature_2m: number; relative_humidity_2m: number; precipitation?: number };
  hourly?: { time: string[]; temperature_2m: number[] };
}

/** Czas lokalny Open-Meteo („2026-12-12T13:00”) + przesunięcie → ISO w UTC */
function toIso(local: string, offsetSeconds: number): string {
  return new Date(Date.parse(`${local}:00Z`) - offsetSeconds * 1000).toISOString();
}

export function parseOpenMeteo(json: OpenMeteoResponse, now = new Date()): Weather | null {
  const c = json.current;
  if (!c || typeof c.temperature_2m !== "number" || typeof c.relative_humidity_2m !== "number") return null;
  const off = json.utc_offset_seconds ?? 0;
  const hourly = json.hourly;
  const forecast = hourly
    ? hourly.time
        .map((t, i) => ({ time: toIso(t, off), temperature: hourly.temperature_2m[i] }))
        .filter((h) => typeof h.temperature === "number" && Date.parse(h.time) >= now.getTime() - 3600_000)
        .slice(0, FORECAST_HOURS)
    : [];
  return {
    temperature: c.temperature_2m,
    humidity: c.relative_humidity_2m,
    precipitation: typeof c.precipitation === "number" ? c.precipitation : null,
    observed_at: toIso(c.time, off),
    forecast,
    latitude: json.latitude,
    longitude: json.longitude,
    source: "open-meteo",
  };
}

/**
 * Aktualna pogoda (z pamięci podręcznej). Zwraca null, gdy Open-Meteo nie odpowiada –
 * automat działa wtedy dalej, tylko bez danych z zewnątrz.
 */
export async function getWeather(): Promise<Weather | null> {
  const url = weatherUrl();
  if (cache && cache.key === url && Date.now() - cache.at < TTL_MS) return cache.value;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(4000), cache: "no-store" });
      if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
      const value = parseOpenMeteo((await res.json()) as OpenMeteoResponse);
      if (!value) throw new Error("Open-Meteo: brak danych bieżących");
      cache = { at: Date.now(), key: url, value };
      return value;
    } catch (err) {
      console.error("[weather]", err instanceof Error ? err.message : err);
      // lepiej starsze dane niż żadne
      return cache?.value ?? null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
