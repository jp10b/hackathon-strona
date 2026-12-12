import "server-only";
import type { NextRequest } from "next/server";
import { supabaseAdmin } from "./supabase/server";

const KEY_RE = /^[0-9a-f]{64}$/;

/** Urządzenie na podstawie nagłówka x-device-key; null = brak lub zły klucz. */
export async function deviceFromRequest(request: NextRequest): Promise<{ id: string; room_id: string } | null> {
  const key = request.headers.get("x-device-key")?.trim().toLowerCase();
  if (!key || !KEY_RE.test(key)) return null;
  const { data, error } = await supabaseAdmin().from("devices").select("id, room_id").eq("api_key", key).maybeSingle();
  if (error) throw new Error(`devices: ${error.message}`);
  return data;
}

export function outdoor(w: { temperature: number; humidity: number; observed_at: string } | null) {
  return w ? { temperature: w.temperature, humidity: w.humidity, observed_at: w.observed_at } : null;
}
