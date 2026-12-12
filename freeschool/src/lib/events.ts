import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Action } from "./balance";
import { must } from "./db";
import { METRIC_KEYS, adviceText, alertMessage, isNum, statusText, type MetricKey } from "./metrics";
import { alertMessage as slackAlert, sendSlack } from "./slack";
import type { EventKind, MetricStatuses, MetricValues, Settings } from "./types";

interface NewEvent {
  room_id: string;
  metric: string | null;
  kind: EventKind;
  message: string;
  value: number | null;
}

export interface ProcessEventsInput {
  roomId: string;
  settings: Pick<Settings, "alert_cooldown_min" | "slack_alerts">;
  values: MetricValues;
  status: MetricStatuses;
  actions: Action[];
  /** break_signal zmienił się z false na true */
  breakStarted: boolean;
  now?: Date;
}

/**
 * Zapisuje zdarzenia po odczycie: alerty (z cooldownem), akcje automatu,
 * początek przerwy. Nowe alerty idą zbiorczo na Slacka.
 */
export async function processEvents(db: SupabaseClient, input: ProcessEventsInput) {
  const { roomId, settings, values, status, actions, breakStarted } = input;
  const now = input.now ?? new Date();
  const rows: NewEvent[] = [];

  const candidates = METRIC_KEYS.filter((k) => status[k] === "low" || status[k] === "high");
  if (candidates.length) {
    const since = new Date(now.getTime() - settings.alert_cooldown_min * 60_000).toISOString();
    const recent = must(
      await db
        .from("events")
        .select("metric, kind")
        .eq("room_id", roomId)
        .in("kind", ["low", "high"])
        .in("metric", candidates)
        .gte("created_at", since),
      "events (cooldown)",
    ) as { metric: string; kind: EventKind }[];
    const seen = new Set(recent.map((e) => `${e.metric}:${e.kind}`));

    for (const key of candidates) {
      const kind = status[key] as "low" | "high";
      const value = values[key];
      if (seen.has(`${key}:${kind}`) || !isNum(value)) continue;
      rows.push({ room_id: roomId, metric: key, kind, message: alertMessage(key, kind, value), value });
    }
  }

  for (const a of actions) {
    rows.push({ room_id: roomId, metric: a.actuator, kind: "action", message: a.message, value: null });
  }
  if (breakStarted) {
    rows.push({ room_id: roomId, metric: "break", kind: "info", message: "Czas na przerwę!", value: null });
  }

  if (!rows.length) return { inserted: 0, notified: 0 };

  const inserted = must(
    await db.from("events").insert(rows).select("id, kind, message, metric"),
    "events (insert)",
  ) as { id: number; kind: EventKind; message: string; metric: MetricKey }[];

  const alerts = inserted.filter((e) => e.kind === "low" || e.kind === "high");
  if (!settings.slack_alerts || alerts.length === 0) return { inserted: inserted.length, notified: 0 };

  const room = must(await db.from("rooms").select("name").eq("id", roomId).single(), "rooms") as {
    name: string;
  };
  const items = alerts.map((a) => {
    const kind = a.kind as "low" | "high";
    return { message: a.message, headline: statusText(a.metric, kind), advice: adviceText(a.metric, kind) };
  });
  const { text, blocks } = slackAlert(room.name, items, breakStarted ? ["☕ Czas na przerwę!"] : []);
  const res = await sendSlack(text, blocks);
  if (!res.sent) return { inserted: inserted.length, notified: 0 };

  const { error } = await db
    .from("events")
    .update({ notified: true })
    .in(
      "id",
      alerts.map((a) => a.id),
    );
  if (error) console.error("[events] notified:", error.message);
  return { inserted: inserted.length, notified: alerts.length };
}
