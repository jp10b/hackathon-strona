"use client";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ConfigError, publicEnv } from "../env";

let client: SupabaseClient | null = null;

/** Klient z kluczem publishable – tylko odczyt (RLS) + Realtime. */
export function supabaseBrowser(): SupabaseClient {
  if (client) return client;
  const { url, key, missing } = publicEnv();
  if (missing.length) throw new ConfigError(missing);
  client = createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
