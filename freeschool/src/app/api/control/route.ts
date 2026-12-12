import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, isAdmin, jsonError, readJson, uuid, zodMessage } from "@/lib/api";
import { must } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { RoomState, Settings } from "@/lib/types";

const Body = z.object({
  room_id: uuid,
  window_open: z.boolean().optional(),
  heating_on: z.boolean().optional(),
  blinds_pct: z.number().int().min(0).max(100).optional(),
  fan_on: z.boolean().optional(),
  resume_auto: z.boolean().optional(),
});

/**
 * Ręczne sterowanie. Zapisuje room_state i ustawia override_until,
 * więc automat nie nadpisze decyzji nauczyciela przez override_minutes.
 * Arduino Nano odbierze zmianę w odpowiedzi na kolejny /api/ingest.
 */
export const POST = handle(async (request: NextRequest) => {
  if (!(await isAdmin(request))) return jsonError(401, "Wymagane logowanie");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error));
  const { room_id, resume_auto, ...manual } = parsed.data;

  const db = supabaseAdmin();
  const now = new Date();

  if (resume_auto) {
    const state = must(
      await db.from("room_state").update({ override_until: null }).eq("room_id", room_id).select().single(),
      "room_state",
    ) as RoomState;
    await logAction(db, room_id, "Powrót do trybu automatycznego");
    return NextResponse.json({ ok: true, state });
  }

  if (Object.keys(manual).length === 0) return jsonError(400, "Brak zmian do zapisania");

  const [settings, current] = await Promise.all([
    db.from("settings").select("override_minutes").eq("room_id", room_id).single()
      .then((r) => must(r, "settings") as Pick<Settings, "override_minutes">),
    db.from("room_state").select("*").eq("room_id", room_id).single()
      .then((r) => must(r, "room_state") as RoomState),
  ]);

  if (manual.fan_on !== undefined && !("fan_on" in current)) {
    return jsonError(409, "Baza nie zna jeszcze wentylatora – wklej migrację supabase/migrations/20261212010000_wentylator.sql w SQL Editorze");
  }

  const patch: Partial<RoomState> = { ...manual };
  const windowOpen = manual.window_open ?? current.window_open;
  const heatingOn = manual.heating_on ?? current.heating_on;

  // Równowaga ponad wszystko: nie grzejemy przy otwartym oknie
  if (windowOpen && heatingOn) {
    if (manual.heating_on) return jsonError(409, "Nie można włączyć ogrzewania przy otwartym oknie");
    patch.heating_on = false;
  }

  patch.override_until = new Date(now.getTime() + settings.override_minutes * 60_000).toISOString();

  const state = must(
    await db.from("room_state").update(patch).eq("room_id", room_id).select().single(),
    "room_state",
  ) as RoomState;

  const msgs: string[] = [];
  if (patch.window_open !== undefined && patch.window_open !== current.window_open)
    msgs.push(patch.window_open ? "okno otwarte" : "okno zamknięte");
  if (patch.heating_on !== undefined && patch.heating_on !== current.heating_on)
    msgs.push(patch.heating_on ? "ogrzewanie włączone" : "ogrzewanie wyłączone");
  if (patch.fan_on !== undefined && patch.fan_on !== Boolean(current.fan_on))
    msgs.push(patch.fan_on ? "wentylator włączony" : "wentylator wyłączony");
  if (patch.blinds_pct !== undefined && patch.blinds_pct !== current.blinds_pct)
    msgs.push(`żaluzje ${patch.blinds_pct}%`);
  if (msgs.length) await logAction(db, room_id, `Ręcznie: ${msgs.join(", ")}`);

  return NextResponse.json({ ok: true, state });
});

async function logAction(db: ReturnType<typeof supabaseAdmin>, roomId: string, message: string) {
  const { error } = await db.from("events").insert({ room_id: roomId, kind: "action", metric: "manual", message });
  if (error) console.error("[control] event:", error.message);
}
