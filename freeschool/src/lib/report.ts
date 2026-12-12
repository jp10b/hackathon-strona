import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { must } from "./db";
import { METRIC_KEYS, type MetricKey } from "./metrics";
import type { Room, RoomReport } from "./types";

export interface MetricSummary {
  key: MetricKey;
  samples: number;
  avg: number;
  min: number;
  max: number;
  ok_pct: number;
  low_pct: number;
  high_pct: number;
  /** Dominująca skrajność, gdy ok_pct < 100 */
  dominant: "low" | "high" | null;
  dominant_pct: number;
}

export interface RoomReportSummary {
  room_id: string;
  room_name: string;
  from: string;
  to: string;
  hours: number;
  /** Średni ok_pct po metrykach z danymi; null przy braku odczytów */
  balance: number | null;
  metrics: MetricSummary[];
  alerts: number;
}

export async function buildReport(
  db: SupabaseClient,
  room: Pick<Room, "id" | "name">,
  hours: number,
  to = new Date(),
): Promise<RoomReportSummary> {
  const from = new Date(to.getTime() - hours * 3600_000);

  const [raw, alerts] = await Promise.all([
    db
      .rpc("room_report", { p_room: room.id, p_from: from.toISOString(), p_to: to.toISOString() })
      .then((r) => must(r, "room_report") as RoomReport),
    db
      .from("events")
      .select("id", { count: "exact", head: true })
      .eq("room_id", room.id)
      .in("kind", ["low", "high"])
      .gte("created_at", from.toISOString())
      .lt("created_at", to.toISOString())
      .then((r) => {
        if (r.error) throw new Error(`events: ${r.error.message}`);
        return r.count ?? 0;
      }),
  ]);

  const metrics: MetricSummary[] = [];
  for (const key of METRIC_KEYS) {
    const m = raw?.[key];
    if (!m || !m.samples) continue;
    const ok_pct = Number(m.ok_pct);
    const low_pct = Number(m.low_pct);
    const high_pct = Number(m.high_pct);
    const dominant = ok_pct < 100 ? (low_pct >= high_pct ? "low" : "high") : null;
    metrics.push({
      key,
      samples: Number(m.samples),
      avg: Number(m.avg),
      min: Number(m.min),
      max: Number(m.max),
      ok_pct,
      low_pct,
      high_pct,
      dominant,
      dominant_pct: dominant === "low" ? low_pct : dominant === "high" ? high_pct : 0,
    });
  }

  const balance = metrics.length
    ? Math.round(metrics.reduce((s, m) => s + m.ok_pct, 0) / metrics.length)
    : null;

  return {
    room_id: room.id,
    room_name: room.name,
    from: from.toISOString(),
    to: to.toISOString(),
    hours,
    balance,
    metrics,
    alerts,
  };
}
