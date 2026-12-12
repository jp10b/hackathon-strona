import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, isAdmin, jsonError, readJson, uuid, zodMessage } from "@/lib/api";
import { must } from "@/lib/db";
import { METRICS, METRIC_KEYS } from "@/lib/metrics";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Settings } from "@/lib/types";

const n = z.number();
const thresholds = Object.fromEntries(
  METRIC_KEYS.flatMap((k) => [
    [`${k}_min`, n.optional()],
    [`${k}_max`, n.optional()],
  ]),
) as Record<string, z.ZodOptional<z.ZodNumber>>;

const Body = z.object({
  room_id: uuid,
  ...thresholds,
  temperature_hyst: n.min(0).max(10).optional(),
  co2_hyst: n.min(0).max(2000).optional(),
  auto_mode: z.boolean().optional(),
  break_after_min: z.number().int().min(1).max(600).optional(),
  alert_cooldown_min: z.number().int().min(0).max(1440).optional(),
  override_minutes: z.number().int().min(1).max(1440).optional(),
  slack_alerts: z.boolean().optional(),
});

export const PUT = handle(async (request: NextRequest) => {
  if (!(await isAdmin(request))) return jsonError(401, "Wymagane logowanie");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error));
  const { room_id, ...patch } = parsed.data;
  if (Object.keys(patch).length === 0) return jsonError(400, "Brak zmian do zapisania");

  const db = supabaseAdmin();
  const current = must(
    await db.from("settings").select("*").eq("room_id", room_id).single(),
    "settings",
  ) as Settings;

  const merged = { ...current, ...patch } as Settings;
  const errors = METRIC_KEYS.filter((k) => !(merged[`${k}_min`] < merged[`${k}_max`])).map(
    (k) => `${METRICS[k].label}: minimum musi być mniejsze od maksimum`,
  );
  if (errors.length) return jsonError(400, errors.join("; "), { fields: errors });

  const settings = must(
    await db.from("settings").update(patch).eq("room_id", room_id).select().single(),
    "settings",
  ) as Settings;
  return NextResponse.json({ ok: true, settings });
});
