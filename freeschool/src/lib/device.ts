import "server-only";
import type { NextRequest } from "next/server";
import { supabaseAdmin } from "./supabase/server";

const KEY_RE = /^[0-9a-f]{64}$/;

export interface DeviceRow {
  id: string;
  room_id: string;
  last_seen_at: string | null;
}

/**
 * Klucz urządzenia: nagłówek x-device-key, a dla prostych klientów HTTP (Arduino, skrypty
 * zespołu sprzętowego) także parametr ?key=… w adresie.
 */
export function deviceKey(request: NextRequest): string | null {
  const key = (request.headers.get("x-device-key") ?? request.nextUrl.searchParams.get("key"))?.trim().toLowerCase();
  return key && KEY_RE.test(key) ? key : null;
}

/** Urządzenie na podstawie klucza; null = brak lub zły klucz. */
export async function deviceFromRequest(request: NextRequest): Promise<DeviceRow | null> {
  const key = deviceKey(request);
  if (!key) return null;
  const { data, error } = await supabaseAdmin()
    .from("devices")
    .select("id, room_id, last_seen_at")
    .eq("api_key", key)
    .maybeSingle();
  if (error) throw new Error(`devices: ${error.message}`);
  return data;
}

export function outdoor(w: { temperature: number; humidity: number; observed_at: string } | null) {
  return w ? { temperature: w.temperature, humidity: w.humidity, observed_at: w.observed_at } : null;
}
