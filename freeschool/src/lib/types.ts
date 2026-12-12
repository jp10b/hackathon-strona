/**
 * Typy tabel zgodne z supabase/migrations/20261212000000_rownowaga.sql
 * (pisane ręcznie – nie zmieniaj nazw kolumn bez zmiany migracji).
 */
import type { MetricKey, Status } from "./metrics";

export type MetricValues = Partial<Record<MetricKey, number | null>>;
export type MetricStatuses = Record<MetricKey, Status | null>;

export interface Room {
  id: string;
  name: string;
  created_at: string;
}

export interface Device {
  id: string;
  room_id: string;
  name: string;
  api_key: string;
  last_seen_at: string | null;
  created_at: string;
}

type Thresholds = {
  [K in MetricKey as `${K}_min` | `${K}_max`]: number;
};

export interface Settings extends Thresholds {
  room_id: string;
  temperature_hyst: number;
  co2_hyst: number;
  auto_mode: boolean;
  break_after_min: number;
  alert_cooldown_min: number;
  override_minutes: number;
  slack_alerts: boolean;
  updated_at: string;
}

export interface RoomState {
  room_id: string;
  window_open: boolean;
  heating_on: boolean;
  /** 0 = odsłonięte, 100 = zasłonięte */
  blinds_pct: number;
  /** Wentylator (migracja 20261212010000_wentylator.sql) */
  fan_on?: boolean;
  break_signal: boolean;
  posture: Status | null;
  override_until: string | null;
  updated_at: string;
}

export interface Reading {
  id: number;
  room_id: string;
  device_id: string | null;
  created_at: string;
  temperature: number | null;
  humidity: number | null;
  co2: number | null;
  noise_db: number | null;
  lux: number | null;
  motion_level: number | null;
  distance_cm: number | null;
  occupancy: number | null;
  window_open: boolean | null;
  heating_on: boolean | null;
  blinds_pct: number | null;
  fan_on?: boolean | null;
}

export type EventKind = "low" | "high" | "action" | "info";

export interface RoomEvent {
  id: number;
  room_id: string;
  created_at: string;
  metric: string | null;
  kind: EventKind;
  message: string;
  value: number | null;
  notified: boolean;
}

export interface MetricReport {
  samples: number;
  avg: number;
  min: number;
  max: number;
  low_pct: number;
  ok_pct: number;
  high_pct: number;
}

/** Wynik RPC room_report */
export type RoomReport = Partial<Record<MetricKey, MetricReport>>;

/** Wiersz RPC room_history */
export interface HistoryRow extends Record<MetricKey, number | null> {
  bucket: string;
  samples: number;
}

export type Led = "green" | "yellow" | "red";

export interface Actuators {
  window_open: boolean;
  heating_on: boolean;
  blinds_pct: number;
  fan_on: boolean;
}

/** Pogoda na zewnątrz w odpowiedzi dla Arduino Nano */
export interface OutdoorWeather {
  temperature: number;
  humidity: number;
  observed_at: string;
}

export interface Signals {
  break: boolean;
  posture: Status | null;
  led: Led;
  /** Indeks równowagi 0–100; null, gdy brak jakichkolwiek danych */
  balance: number | null;
  manual: boolean;
  status: MetricStatuses;
}

/** Odpowiedź POST /api/ingest – kontrakt z firmware Arduino Nano */
export interface IngestResponse {
  ok: true;
  actuators: Actuators;
  signals: Signals;
  /** null, gdy Open-Meteo nie odpowiada */
  weather: OutdoorWeather | null;
  next_in_s: number;
}
