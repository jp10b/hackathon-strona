import "server-only";

interface Result<T> {
  data: T | null;
  error: { message: string } | null;
}

/** Rozpakowuje wynik supabase-js albo rzuca czytelny błąd. */
export function must<T>(res: Result<T>, what: string): T {
  if (res.error) throw new Error(`${what}: ${res.error.message}`);
  if (res.data === null) throw new Error(`${what}: brak danych`);
  return res.data;
}
