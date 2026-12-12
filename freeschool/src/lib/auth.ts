/**
 * Dostęp do panelu. Dwie drogi do tego samego cookie rw_auth:
 *  - Google (Supabase Auth): cookie to podpisana sesja "email.wygasa.podpis",
 *    a e-mail musi pasować do ALLOWED_EMAILS (brak listy = każde konto Google),
 *  - hasło awaryjne ADMIN_PASSWORD: cookie = SHA-256(hasło + ":rownowaga").
 * Web Crypto – działa w proxy i w route handlerach.
 */

export const AUTH_COOKIE = "rw_auth";
export const AUTH_MAX_AGE = 60 * 60 * 24 * 30;

export interface Session {
  email: string;
}

/** Wpisy z ALLOWED_EMAILS: pełne adresy albo całe domeny ("@szkola.pl") albo "*" = każde konto Google. Pusta zmienna działa jak "*". */
export function allowedEmails(): string[] {
  return (process.env.ALLOWED_EMAILS?.trim() || "*")
    .split(",")
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

export function isEmailAllowed(email: string, list = allowedEmails()): boolean {
  const normalized = email.trim().toLowerCase();
  return list.some((entry) => entry === "*" || (entry.startsWith("@") ? normalized.endsWith(entry) : normalized === entry));
}

/** false = panel otwarty (nie ustawiono ani hasła, ani listy e-maili). */
export function authEnabled(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD || process.env.ALLOWED_EMAILS?.trim());
}

function hex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function authToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`${password}:rownowaga`);
  return hex(await crypto.subtle.digest("SHA-256", data));
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function sessionSecret(): string | null {
  return process.env.AUTH_SECRET || process.env.SUPABASE_SECRET_KEY || null;
}

async function sign(payload: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", key, encoder.encode(payload)));
}

export async function sessionToken(email: string, now = Date.now()): Promise<string> {
  const secret = sessionSecret();
  if (!secret) throw new Error("Brak AUTH_SECRET lub SUPABASE_SECRET_KEY");
  const payload = `${encodeURIComponent(email.trim().toLowerCase())}.${now + AUTH_MAX_AGE * 1000}`;
  return `${payload}.${await sign(payload, secret)}`;
}

export async function readSession(value: string | undefined, now = Date.now()): Promise<Session | null> {
  const secret = sessionSecret();
  if (!secret || !value) return null;
  const cut = value.lastIndexOf(".");
  if (cut < 0) return null;
  const payload = value.slice(0, cut);
  if (!safeEqual(value.slice(cut + 1), await sign(payload, secret))) return null;
  const dot = payload.lastIndexOf(".");
  const email = payload.slice(0, dot);
  if (dot < 1 || !(Number(payload.slice(dot + 1)) > now)) return null;
  return { email: decodeURIComponent(email) };
}

/** true, gdy panel jest otwarty albo cookie to ważna sesja Google lub poprawne hasło. */
export async function isAuthorizedCookie(value: string | undefined): Promise<boolean> {
  if (!authEnabled()) return true;
  if (!value) return false;
  const password = process.env.ADMIN_PASSWORD;
  if (password && safeEqual(value, await authToken(password))) return true;
  const session = await readSession(value);
  return session !== null && isEmailAllowed(session.email);
}
