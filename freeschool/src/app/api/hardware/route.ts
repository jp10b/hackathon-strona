import { connection, NextResponse, type NextRequest } from "next/server";
import { handle, jsonError, uuid } from "@/lib/api";
import { supabaseAdmin } from "@/lib/supabase/server";

/** Płytka jest „online”, gdy odezwała się (pomiar albo pytanie o polecenia) w ostatnich tylu sekundach */
export const ONLINE_S = 15;

/** Stan połączenia płytek sali (most na komputerze odzywa się co ~2 s) – dla panelu i telefonu. */
export const GET = handle(async (request: NextRequest) => {
  await connection();
  const parsed = uuid.safeParse(request.nextUrl.searchParams.get("room_id"));
  if (!parsed.success) return jsonError(400, "Podaj room_id");

  const { data, error } = await supabaseAdmin()
    .from("devices")
    .select("name, last_seen_at")
    .eq("room_id", parsed.data)
    .order("last_seen_at", { ascending: false, nullsFirst: false });
  if (error) throw new Error(`devices: ${error.message}`);

  const now = Date.now();
  const lastSeen = data?.[0]?.last_seen_at ?? null;
  const online = lastSeen !== null && now - Date.parse(lastSeen) < ONLINE_S * 1000;
  return NextResponse.json({ ok: true, online, last_seen_at: lastSeen, devices: data?.length ?? 0 });
});
