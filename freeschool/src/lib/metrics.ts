/**
 * Metryki „wag” – jedno źródło prawdy dla UI, API, raportów i Slacka.
 * Każda metryka ma dwie skrajności (low / high) i złoty środek (ok).
 */

export const METRIC_KEYS = [
  "temperature",
  "humidity",
  "co2",
  "noise_db",
  "lux",
  "motion_level",
  "distance_cm",
  "occupancy",
] as const;

export type MetricKey = (typeof METRIC_KEYS)[number];

export type Status = "low" | "ok" | "high";

export interface MetricMeta {
  key: MetricKey;
  label: string;
  unit: string;
  decimals: number;
  /** Zakres skali paska w UI */
  scale: [number, number];
  /** Tekst skrajności „low”; null = ta skrajność nie występuje */
  low: string | null;
  ok: string;
  high: string | null;
  sensor: string;
  /** Co zrobić, gdy waga jest w danej skrajności (do alertów na Slacku) */
  advice: { low: string | null; high: string | null };
}

export const METRICS: Record<MetricKey, MetricMeta> = {
  temperature: {
    key: "temperature",
    label: "Temperatura",
    unit: "°C",
    decimals: 1,
    scale: [14, 32],
    low: "Za zimno",
    ok: "Komfort cieplny",
    high: "Za gorąco",
    sensor: "SHT31 / BME280",
    advice: { low: "Sprawdź okno i ogrzewanie.", high: "Przewietrz salę albo przysłoń okna." },
  },
  humidity: {
    key: "humidity",
    label: "Wilgotność",
    unit: "%",
    decimals: 0,
    scale: [10, 90],
    low: "Za sucho",
    ok: "Komfortowa",
    high: "Za wilgotno",
    sensor: "SHT31 / BME280",
    advice: { low: "Powietrze jest suche – przyda się nawilżacz lub rośliny.", high: "Przewietrz salę." },
  },
  co2: {
    key: "co2",
    label: "Jakość powietrza",
    unit: "ppm",
    decimals: 0,
    scale: [400, 2500],
    low: null,
    ok: "Świeże powietrze",
    high: "Duszno, spada koncentracja",
    sensor: "SCD40/41",
    advice: { low: null, high: "Otwórz okno i zrób krótką przerwę na przewietrzenie." },
  },
  noise_db: {
    key: "noise_db",
    label: "Hałas",
    unit: "dB",
    decimals: 0,
    scale: [30, 100],
    low: null,
    ok: "Spokojna praca",
    high: "Za głośno",
    sensor: "INMP441",
    advice: { low: null, high: "Sprawdź, co się dzieje w sali." },
  },
  lux: {
    key: "lux",
    label: "Światło",
    unit: "lx",
    decimals: 0,
    scale: [0, 2500],
    low: "Za ciemno, męczą się oczy",
    ok: "Dobre oświetlenie",
    high: "Ostre słońce, odblaski na tablicy",
    sensor: "BH1750 / fotorezystor",
    advice: { low: "Włącz światło lub odsłoń żaluzje.", high: "Przysłoń żaluzje – światło odbija się od tablicy." },
  },
  motion_level: {
    key: "motion_level",
    label: "Ruch i przerwy",
    unit: "%",
    decimals: 0,
    scale: [0, 100],
    low: "Za długo bez ruchu",
    ok: "Rytm: praca i przerwa",
    high: "Bieganie, chaos",
    sensor: "PIR + zegar",
    advice: { low: "Uczniowie długo siedzą bez ruchu – czas na krótką przerwę ruchową.", high: "Sprawdź, co się dzieje w sali." },
  },
  distance_cm: {
    key: "distance_cm",
    label: "Postawa przy ławce",
    unit: "cm",
    decimals: 0,
    scale: [5, 100],
    low: "Garbienie się nad ławką",
    ok: "Dobra odległość",
    high: "Odchylenie, brak skupienia",
    sensor: "HC-SR04",
    advice: { low: "Przypomnij uczniom o wyprostowanej postawie.", high: "Uczniowie odchylają się od ławek – sprawdź, czy są skupieni." },
  },
  occupancy: {
    key: "occupancy",
    label: "Zatłoczenie sali",
    unit: "os.",
    decimals: 0,
    scale: [0, 40],
    low: "Pusto",
    ok: "Właściwa liczba osób",
    high: "Tłok",
    sensor: "2 czujniki w drzwiach",
    advice: { low: "Sala jest pusta – sprawdź, czy czujniki w drzwiach działają.", high: "W sali jest za dużo osób – sprawdź, co się dzieje." },
  },
};

export function isNum(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

/** Klasyfikacja wartości względem złotego środka. null = brak danych. */
export function classify(
  value: number | null | undefined,
  min: number,
  max: number,
): Status | null {
  if (!isNum(value)) return null;
  if (value < min) return "low";
  if (value > max) return "high";
  return "ok";
}

/** Tekst statusu („Za zimno”, „Komfort cieplny”…) */
export function statusText(key: MetricKey, status: Status | null): string {
  const m = METRICS[key];
  if (status === "low") return m.low ?? m.ok;
  if (status === "high") return m.high ?? m.ok;
  if (status === "ok") return m.ok;
  return "Brak danych";
}

/** Liczba sformatowana po polsku, bez jednostki. */
export function formatNumber(key: MetricKey, value: number | null | undefined): string {
  if (!isNum(value)) return "–";
  const d = METRICS[key].decimals;
  return value.toLocaleString("pl-PL", {
    minimumFractionDigits: d,
    maximumFractionDigits: d,
  });
}

/** „23,4 °C”, „870 ppm”, „–” */
export function formatValue(key: MetricKey, value: number | null | undefined): string {
  if (!isNum(value)) return "–";
  const unit = METRICS[key].unit;
  return unit === "%" ? `${formatNumber(key, value)}%` : `${formatNumber(key, value)} ${unit}`;
}

/** Komunikat zdarzenia: „<etykieta>: <tekst skrajności> (<wartość> <jedn.>)” */
export function alertMessage(key: MetricKey, status: "low" | "high", value: number): string {
  return `${METRICS[key].label}: ${statusText(key, status)} (${formatValue(key, value)})`;
}

/** Podpowiedź dla nauczyciela, co zrobić przy danej skrajności */
export function adviceText(key: MetricKey, status: "low" | "high"): string | null {
  return METRICS[key].advice[status];
}
