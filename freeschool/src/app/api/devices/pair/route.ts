import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, isAdmin, jsonError, readJson } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/server";

const Body = z.object({
  api_key: z.string().trim().toLowerCase().regex(/^[0-9a-f]{64}$/, "Klucz ma 64 znaki szesnastkowe"),
});

/** Łączy panel z urządzeniem, które ma już klucz (np. skonfigurowanym wcześniej). */
export const POST = handle(async (request: NextRequest) => {
  if (!(await isAdmin(request))) return jsonError(401, "Wymagane logowanie");
  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, parsed.error.issues[0].message);

  const { data, error } = await supabaseAdmin()
    .from("devices")
    .select("room_id")
    .eq("api_key", parsed.data.api_key)
    .maybeSingle();
  if (error) throw new Error(`devices: ${error.message}`);
  if (!data) return jsonError(404, "Nie znam urządzenia z takim kluczem");
  return NextResponse.json({ ok: true, room_id: data.room_id });
});
