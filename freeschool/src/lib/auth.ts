/**
 * Proste hasło panelu. Cookie rw_auth = SHA-256(hasło + ":rownowaga").
 * Web Crypto – działa w proxy i w route handlerach.
 */

export const AUTH_COOKIE = "rw_auth";
export const AUTH_MAX_AGE = 60 * 60 * 24 * 30;

export function authEnabled(): boolean {
  return Boolean(process.env.ADMIN_PASSWORD);
}

export async function authToken(password: string): Promise<string> {
  const data = new TextEncoder().encode(`${password}:rownowaga`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** true, gdy panel jest otwarty (brak hasła) albo cookie jest poprawne. */
export async function isAuthorizedCookie(value: string | undefined): Promise<boolean> {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return true;
  if (!value) return false;
  return safeEqual(value, await authToken(password));
}
