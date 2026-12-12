/**
 * Dane z płytek zespołu sprzętowego (repo Hackathon-12.12.2026-hardware) → odczyty backendu.
 * Czyste funkcje, bez bazy i sieci.
 *
 * Dwa formaty wejścia (POST /api/pomiary):
 *  1. Linie tekstowe – dokładnie to, co stacja Nano 33 BLE wysyła przewodem / mostem ESP8266
 *     do ekranu UNO R4 (docs/architektura_aktualna.md):
 *       S,<temp×10>,<wilgotność %>,<gwar % ×10>,<waga powietrza>,<waga gwaru>,<okno 0/1>,<powód>
 *       O,<id opaski>,<waga ruchu>,<aktywność %>,<sekundy bezruchu>,<kroki>,<kroki/min>,<dystans cm>
 *     oraz linie UNO R4 sterowanego telefonem (firmware/uno_r4_telefon):
 *       T,<temp×10>,<wilgotność %>,<gwar %>,<ruch %>      – stan sali co 2 s
 *       R,<okno 0/1>,<grzanie 0/1>,<wentylator 0/1>       – ręczna zmiana z telefonu
 *  2. JSON z docs/api_dla_zespolu_web.md (powietrze / gwar / opaski) – np. narzedzia/symulator_stacji.py.
 *
 * Odpowiedź dla płytek to linia „K” – rozszerzenie protokołu wykonawcy ESP8266
 * (src/wykonawca, który czyta „K,<grzanie>,<okno>” i ignoruje dalsze pola):
 *       K,<grzanie 0/1>,<okno 0/1>,<wentylator 0/1>,<przerwa 0/1>
 */
import { z } from "zod";
import type { MetricValues } from "./types";

/** Wagi płytek: −100…+100, złoty środek to −35…+35 (ekran UNO: |waga| < 34 = zielony) */
export const WEIGHT_OK = 35;
/** Próg czujnika gazu w centrali UNO R4 (GAZ_OTWORZ): tyle „wzrostu” = granica duchoty */
export const GAS_OPEN = 80;
/** Ekwiwalent CO₂ świeżego powietrza [ppm] – punkt zero dla szacunku z czujnika gazu */
export const CO2_FRESH = 420;

export interface HardwareBand {
  id: string;
  weight: number | null;
  activity: number | null;
  stillSeconds: number | null;
  steps?: number | null;
}

/** Wspólna postać obu formatów */
export interface HardwareReport {
  temperature: number | null;
  humidity: number | null;
  /** Waga powietrza: −100 duszno … +100 smog/zimno */
  airWeight: number | null;
  /** Waga gwaru: −100 martwa cisza … +100 chaos */
  noiseWeight: number | null;
  /** Wzrost odczytu czujnika gazu ponad kalibrację (tylko centrala z czujnikiem gazu) */
  gasRise: number | null;
  /** Czujnik deszczu stacji */
  rain: boolean | null;
  /** Rzeczywisty stan okna, gdy płytka sama nim steruje (centrala z serwem) */
  windowOpen: boolean | null;
  /** Lokalna decyzja stacji o oknie – do dziennika, nie do sterowania */
  stationWindow: { open: boolean; reason: string } | null;
  bands: HardwareBand[];
  /** Gwar 0–100 % wprost (mikrofon telefonu przez UNO) */
  noisePct?: number | null;
  /** Ruch 0–100 % wprost (żyroskop telefonu przez UNO) */
  motionPct?: number | null;
  /** Ręczne sterowanie z telefonu (linia R) */
  manual?: ManualChange | null;
}

export interface ManualChange {
  window_open: boolean;
  heating_on: boolean;
  fan_on: boolean;
}

export interface ParsedLines {
  report: HardwareReport | null;
  /** Ile linii odrzucono (przekłamania na przewodzie, np. „O,,-90,…”) */
  rejected: number;
}

const clampWeight = (n: number) => Math.max(-100, Math.min(100, n));

const S_RE = /^S,(-?\d+),(-?\d+),(-?\d+),(-?\d+),(-?\d+),([01])(?:,([A-Za-z0-9_-]{0,15}))?$/;
const O_RE = /^O,(\d+),(-?\d+),(\d+),(\d+),(\d+),(\d+),(\d+)$/;
const T_RE = /^T,(-?\d+),(\d+),(\d+),(\d+)$/;
const R_RE = /^R,([01]),([01]),([01])$/;

function emptyReport(): HardwareReport {
  return {
    temperature: null,
    humidity: null,
    airWeight: null,
    noiseWeight: null,
    gasRise: null,
    rain: null,
    windowOpen: null,
    stationWindow: null,
    bands: [],
  };
}

/**
 * Linie S/O (jedna lub wiele, rozdzielone \n). Ostatnia linia S wygrywa,
 * opaski – ostatnia linia dla danego id. Inne linie (np. „E”, „[diag] …”) są pomijane bez błędu.
 */
export function parseLines(text: string): ParsedLines {
  const report = emptyReport();
  const bands = new Map<string, HardwareBand>();
  let station = false;
  let rejected = 0;

  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (line.startsWith("S,")) {
      const m = S_RE.exec(line);
      const t10 = m ? Number(m[1]) : NaN;
      const hum = m ? Number(m[2]) : NaN;
      if (!m || (t10 !== -999 && (t10 < -400 || t10 > 850)) || hum > 100 || hum < -1) {
        rejected++;
        continue;
      }
      station = true;
      report.temperature = t10 === -999 ? null : t10 / 10;
      report.humidity = hum < 0 ? null : hum;
      report.airWeight = clampWeight(Number(m[4]));
      report.noiseWeight = clampWeight(Number(m[5]));
      report.stationWindow = { open: m[6] === "1", reason: m[7] ?? "" };
    } else if (line.startsWith("T,")) {
      const m = T_RE.exec(line);
      const t10 = m ? Number(m[1]) : NaN;
      if (!m || t10 < -400 || t10 > 850 || Number(m[2]) > 100 || Number(m[3]) > 100 || Number(m[4]) > 100) {
        rejected++;
        continue;
      }
      station = true;
      report.temperature = t10 / 10;
      report.humidity = Number(m[2]);
      report.noisePct = Number(m[3]);
      report.motionPct = Number(m[4]);
    } else if (line.startsWith("R,")) {
      const m = R_RE.exec(line);
      if (!m) {
        rejected++;
        continue;
      }
      report.manual = { window_open: m[1] === "1", heating_on: m[2] === "1", fan_on: m[3] === "1" };
    } else if (line.startsWith("O,")) {
      const m = O_RE.exec(line);
      if (!m || m[1] === "0" || Number(m[3]) > 100) {
        rejected++;
        continue;
      }
      bands.set(m[1], {
        id: m[1],
        weight: clampWeight(Number(m[2])),
        activity: Number(m[3]),
        stillSeconds: Number(m[4]),
        steps: Number(m[5]),
      });
    }
  }

  report.bands = [...bands.values()];
  return { report: station || report.bands.length || report.manual ? report : null, rejected };
}

const optNum = z.number().finite().nullish();

/** JSON z docs/api_dla_zespolu_web.md – pola opcjonalne, nadmiarowe ignorujemy */
export const StationJson = z.object({
  stacja: z.string().max(64).optional(),
  uptime_s: optNum,
  powietrze: z
    .object({
      temperatura_c: optNum,
      wilgotnosc_proc: optNum,
      gaz_wzrost: optNum,
      smog_surowy: optNum,
      zewn_smog: z.boolean().nullish(),
      deszcz: z.boolean().nullish(),
      okno_otwarte: z.boolean().nullish(),
      powod_okna: z.string().max(32).nullish(),
      waga: optNum,
    })
    .optional(),
  gwar: z.object({ db_ponad_tlo: optNum, strefa: z.string().max(16).nullish(), waga: optNum }).optional(),
  opaski: z
    .array(
      z.object({
        id: z.union([z.string().max(32), z.number()]),
        polaczona: z.boolean().optional(),
        aktywnosc_proc: optNum,
        sekundy_bezruchu: optNum,
        waga: optNum,
      }),
    )
    .max(32)
    .optional(),
});
export type StationJson = z.infer<typeof StationJson>;

const inRange = (v: number | null | undefined, min: number, max: number) =>
  typeof v === "number" && v >= min && v <= max ? v : null;

export function fromStationJson(j: StationJson): HardwareReport {
  const p = j.powietrze;
  const report = emptyReport();
  report.temperature = inRange(p?.temperatura_c, -40, 85);
  report.humidity = inRange(p?.wilgotnosc_proc, 0, 100);
  report.airWeight = typeof p?.waga === "number" ? clampWeight(p.waga) : null;
  report.noiseWeight = typeof j.gwar?.waga === "number" ? clampWeight(j.gwar.waga) : null;
  report.gasRise = typeof p?.gaz_wzrost === "number" ? p.gaz_wzrost : null;
  report.rain = p?.deszcz ?? null;
  report.windowOpen = p?.okno_otwarte ?? null;
  report.stationWindow =
    typeof p?.okno_otwarte === "boolean" ? { open: p.okno_otwarte, reason: p.powod_okna ?? "" } : null;
  report.bands = (j.opaski ?? [])
    .filter((o) => o.polaczona !== false)
    .map((o) => ({
      id: String(o.id),
      weight: typeof o.waga === "number" ? clampWeight(o.waga) : null,
      activity: inRange(o.aktywnosc_proc, 0, 100),
      stillSeconds: typeof o.sekundy_bezruchu === "number" && o.sekundy_bezruchu >= 0 ? o.sekundy_bezruchu : null,
    }));
  return report;
}

/**
 * Waga płytki → wartość metryki w skali progów sali:
 * −35 → próg dolny, 0 → środek, +35 → próg górny (dalej liniowo).
 * Dzięki temu „OK” na ekranie UNO i „w normie” w panelu znaczą to samo.
 */
export function weightToValue(weight: number, min: number, max: number): number {
  const mid = (min + max) / 2;
  return mid + (weight / WEIGHT_OK) * ((max - min) / 2);
}

interface Thresholds {
  noise_db_min: number;
  noise_db_max: number;
  co2_max: number;
}

const round1 = (n: number) => Math.round(n * 10) / 10;
const clamp = (n: number, min: number, max: number) => Math.max(min, Math.min(max, n));
const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

export interface HardwareValues {
  values: MetricValues & { window_open?: boolean };
  /** Średni bezruch opasek w minutach; undefined = policz z historii odczytów, null = nie wiadomo */
  minutesWithoutMotion: number | null | undefined;
  rain: boolean | null;
}

/** Raport płytek → wartości do tabeli readings i do decide() */
export function toValues(r: HardwareReport, s: Thresholds): HardwareValues {
  const values: HardwareValues["values"] = {};
  if (r.temperature !== null) values.temperature = round1(r.temperature);
  if (r.humidity !== null) values.humidity = round1(r.humidity);
  // stacja mierzy gwar względem tła (bez dB) – skalujemy wagę do progów hałasu sali
  if (r.noiseWeight !== null) values.noise_db = round1(clamp(weightToValue(r.noiseWeight, s.noise_db_min, s.noise_db_max), 0, 160));
  // czujnik gazu → ekwiwalent CO₂: próg GAS_OPEN odpowiada górnemu progowi CO₂ sali
  if (r.gasRise !== null) {
    const span = Math.max(100, s.co2_max - CO2_FRESH);
    values.co2 = Math.round(clamp(CO2_FRESH + (Math.max(0, r.gasRise) / GAS_OPEN) * span, 0, 40000));
  }
  const activity = r.bands.map((b) => b.activity).filter((a): a is number => a !== null);
  if (activity.length) values.motion_level = round1(mean(activity));
  // telefon: gwar 25–75 % to złoty środek sali (jak waga ±35), ruch wprost w %
  if (typeof r.noisePct === "number")
    values.noise_db = round1(clamp(weightToValue((r.noisePct - 50) * 1.4, s.noise_db_min, s.noise_db_max), 0, 160));
  if (typeof r.motionPct === "number" && !activity.length) values.motion_level = r.motionPct;
  if (r.windowOpen !== null) values.window_open = r.windowOpen;

  const still = r.bands.map((b) => b.stillSeconds).filter((x): x is number => x !== null);
  return {
    values,
    minutesWithoutMotion: still.length ? mean(still) / 60 : typeof r.motionPct === "number" ? undefined : null,
    rain: r.rain,
  };
}

export interface KState {
  heating_on: boolean;
  window_open: boolean;
  fan_on?: boolean | null;
  break_signal?: boolean | null;
}

const bit = (b: boolean | null | undefined) => (b ? 1 : 0);

/** Linia poleceń dla UNO R4 / wykonawcy ESP8266 */
export function kLine(s: KState): string {
  return `K,${bit(s.heating_on)},${bit(s.window_open)},${bit(s.fan_on)},${bit(s.break_signal)}`;
}
