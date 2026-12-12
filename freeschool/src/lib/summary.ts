import { balanceIndex, computeStatuses, ledColor, type DecideSettings } from "./balance";
import { METRIC_KEYS, isNum, type MetricKey } from "./metrics";
import type { Led, MetricStatuses, MetricValues } from "./types";

/** Odważnik na szalce: metryka poza złotym środkiem + jak bardzo (0–1) */
export interface Weight {
  key: MetricKey;
  severity: number;
}

export interface RoomSummary {
  status: MetricStatuses;
  low: Weight[];
  high: Weight[];
  balance: number | null;
  led: Led;
}

/** Statusy, odważniki na szalkach, indeks równowagi i LED dla odczytu sali. */
export function summarize(values: MetricValues | null, settings: DecideSettings): RoomSummary {
  const v = values ?? {};
  const status = computeStatuses(v, settings);
  const weights = (side: "low" | "high"): Weight[] =>
    METRIC_KEYS.filter((k) => status[k] === side).map((k) => {
      const value = v[k];
      const min = settings[`${k}_min`];
      const max = settings[`${k}_max`];
      const span = Math.max(1e-6, max - min);
      const dist = isNum(value) ? (side === "low" ? min - value : value - max) : 0;
      return { key: k, severity: Math.max(0, Math.min(1, dist / span)) };
    });
  return { status, low: weights("low"), high: weights("high"), balance: balanceIndex(status), led: ledColor(status) };
}
