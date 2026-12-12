import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, isAdmin, jsonError, readJson, zodMessage } from "@/lib/api";
import { must } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Device, Room } from "@/lib/types";

const Body = z.object({
  name: z.string().trim().min(1, "Podaj nazwę sali").max(80),
});

/** Tworzy salę (trigger dodaje settings i room_state) i urządzenie. */
export const POST = handle(async (request: NextRequest) => {
  if (!(await isAdmin(request))) return jsonError(401, "Wymagane logowanie");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, zodMessage(parsed.error));

  const db = supabaseAdmin();
  const room = must(
    await db.from("rooms").insert({ name: parsed.data.name }).select().single(),
    "rooms",
  ) as Room;
  const device = must(
    await db.from("devices").insert({ room_id: room.id, name: `Arduino Nano – ${room.name}` }).select().single(),
    "devices",
  ) as Device;

  return NextResponse.json({ ok: true, room, device, api_key: device.api_key }, { status: 201 });
});
