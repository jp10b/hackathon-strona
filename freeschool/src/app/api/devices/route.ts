import { NextResponse, type NextRequest } from "next/server";
import { handle, isAdmin, jsonError, uuid } from "@/lib/api";
import { must } from "@/lib/db";
import { supabaseAdmin } from "@/lib/supabase/server";
import type { Device } from "@/lib/types";

/** Lista urządzeń sali z kluczami API (do wpisania w firmware). */
export const GET = handle(async (request: NextRequest) => {
  if (!(await isAdmin(request))) return jsonError(401, "Wymagane logowanie");
  const roomId = uuid.safeParse(request.nextUrl.searchParams.get("room_id"));
  if (!roomId.success) return jsonError(400, "Podaj poprawne room_id");

  const devices = must(
    await supabaseAdmin()
      .from("devices")
      .select("id, room_id, name, api_key, last_seen_at, created_at")
      .eq("room_id", roomId.data)
      .order("created_at"),
    "devices",
  ) as Device[];
  return NextResponse.json({ ok: true, devices });
});
