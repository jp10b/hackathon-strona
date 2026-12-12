/**
 * Zmienne środowiskowe. NEXT_PUBLIC_* muszą być czytane dosłownie
 * (process.env.NEXT_PUBLIC_X), żeby Next.js wstawił je do bundla klienta.
 */

export class ConfigError extends Error {
  constructor(public missing: string[]) {
    super(`Brak konfiguracji: ${missing.join(", ")}. Uzupełnij .env.local (wzór w .env.example).`);
    this.name = "ConfigError";
  }
}

export function publicEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
  const missing: string[] = [];
  if (!url) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!key) missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  return { url, key, missing };
}

export function appUrl(): string {
  return (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, "");
}
