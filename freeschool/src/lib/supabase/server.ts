import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { ConfigError } from "../env";

let client: SupabaseClient | null = null;

/** Klient z kluczem secret – omija RLS. Tylko po stronie serwera. */
export function supabaseAdmin(): SupabaseClient {
  if (client) return client;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SECRET_KEY;
  const missing = [
    !url && "NEXT_PUBLIC_SUPABASE_URL",
    !key && "SUPABASE_SECRET_KEY",
  ].filter(Boolean) as string[];
  if (missing.length) throw new ConfigError(missing);
  client = createClient(url!, key!, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return client;
}
