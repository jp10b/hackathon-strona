import { METRIC_KEYS, type MetricKey } from "@/lib/metrics";
import type { RoomState, Settings } from "@/lib/types";

/** Wyjścia automatu: cztery urządzenia w sali i trzy sygnały. Nazwy = `events.metric`. */
export const OUT_IDS = ["window_open", "heating_on", "fan_on", "blinds_pct", "led", "break", "slack"] as const;
export type OutId = (typeof OUT_IDS)[number];
export type SensorId = `s:${MetricKey}`;
export type NodeId = SensorId | "device" | "weather" | "auto" | OutId;

export const OUT_LABEL: Record<OutId, string> = {
  window_open: "Okno",
  heating_on: "Ogrzewanie",
  fan_on: "Wentylator",
  blinds_pct: "Żaluzje",
  led: "Dioda LED",
  break: "Sygnał przerwy",
  slack: "Slack",
};

/** Co wpływa na dane wyjście – odwzorowanie reguł z `lib/balance.ts`. */
export const DRIVERS: Record<OutId, { metrics: readonly MetricKey[]; weather?: boolean }> = {
  window_open: { metrics: ["temperature", "co2"], weather: true },
  heating_on: { metrics: ["temperature"] },
  fan_on: { metrics: ["temperature", "co2"], weather: true },
  blinds_pct: { metrics: ["lux"] },
  led: { metrics: METRIC_KEYS },
  break: { metrics: ["motion_level"] },
  slack: { metrics: METRIC_KEYS },
};

export const isSensor = (id: NodeId): id is SensorId => id.startsWith("s:");
export const metricOf = (id: SensorId) => id.slice(2) as MetricKey;
export const isOut = (id: NodeId): id is OutId => (OUT_IDS as readonly string[]).includes(id);

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

const OUT_H: Record<OutId, number> = { window_open: 78, heating_on: 78, fan_on: 78, blinds_pct: 78, led: 62, break: 62, slack: 78 };

/** Startowy układ tablicy; węzły można potem przesuwać. */
export const BOXES: Record<NodeId, Box> = (() => {
  const out = {} as Record<NodeId, Box>;
  METRIC_KEYS.forEach((k, i) => (out[`s:${k}`] = { x: 0, y: i * 80, w: 300, h: 68 }));
  out.device = { x: 384, y: 176, w: 232, h: 132 };
  out.weather = { x: 384, y: 372, w: 232, h: 78 };
  out.auto = { x: 688, y: 206, w: 284, h: 204 };
  let y = 0;
  for (const id of OUT_IDS) {
    out[id] = { x: 1040, y, w: 320, h: OUT_H[id] };
    y += OUT_H[id] + 19;
  }
  return out;
})();

export const WORLD = { w: 1360, h: 628 };
export interface Edge {
  id: string;
  from: NodeId;
  to: NodeId;
  /** Położenie portu na krawędzi węzła, 0–1 od góry */
  fromPort: number;
  toPort: number;
}

export const EDGES: Edge[] = [
  ...METRIC_KEYS.map((k, i): Edge => ({ id: `s:${k}>device`, from: `s:${k}`, to: "device", fromPort: 0.5, toPort: (i + 1) / (METRIC_KEYS.length + 1) })),
  { id: "device>auto", from: "device", to: "auto", fromPort: 0.5, toPort: 0.36 },
  { id: "weather>auto", from: "weather", to: "auto", fromPort: 0.5, toPort: 0.7 },
  ...OUT_IDS.map((o, i): Edge => ({ id: `auto>${o}`, from: "auto", to: o, fromPort: (i + 1) / (OUT_IDS.length + 1), toPort: 0.5 })),
];

/** Węzły i połączenia na ścieżce zaznaczonego elementu: skąd bierze dane i na co wpływa. */
export function related(sel: NodeId): { nodes: Set<NodeId>; edges: Set<string> } {
  const nodes = new Set<NodeId>([sel]);
  const edges = new Set<string>();
  const add = (e: string, ...n: NodeId[]) => {
    edges.add(e);
    n.forEach((x) => nodes.add(x));
  };
  const outputsOf = (k: MetricKey) => OUT_IDS.filter((o) => DRIVERS[o].metrics.includes(k));

  if (sel === "auto") {
    EDGES.forEach((e) => add(e.id, e.from, e.to));
  } else if (sel === "device") {
    METRIC_KEYS.forEach((k) => add(`s:${k}>device`, `s:${k}`));
    add("device>auto", "auto");
  } else if (sel === "weather") {
    add("weather>auto", "auto");
    OUT_IDS.filter((o) => DRIVERS[o].weather).forEach((o) => add(`auto>${o}`, o));
  } else if (isSensor(sel)) {
    add(`${sel}>device`, "device");
    add("device>auto", "auto");
    outputsOf(metricOf(sel)).forEach((o) => add(`auto>${o}`, o));
  } else {
    add(`auto>${sel}`, "auto");
    add("device>auto", "device");
    DRIVERS[sel].metrics.forEach((k) => add(`s:${k}>device`, `s:${k}`));
    if (DRIVERS[sel].weather) add("weather>auto", "weather");
  }
  return { nodes, edges };
}

export type ControlBody = Partial<Pick<RoomState, "window_open" | "heating_on" | "blinds_pct" | "fan_on">> & { resume_auto?: boolean };

/** Zapisy do API wspólne dla tablicy i inspektora. */
export interface RoomActions {
  busy: boolean;
  error: string | null;
  control: (body: ControlBody) => Promise<void>;
  /** Zwraca komunikat błędu albo null, gdy zapis się udał */
  saveSettings: (patch: Partial<Settings>) => Promise<string | null>;
}
