import "server-only";
import { unstable_rethrow } from "next/navigation";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { AUTH_COOKIE, isAuthorizedCookie } from "./auth";
import { ConfigError } from "./env";

export function jsonError(status: number, error: string, extra?: Record<string, unknown>) {
  return NextResponse.json({ ok: false, error, ...extra }, { status });
}

/** Druga linia obrony (pierwsza to proxy.ts). */
export async function isAdmin(request: NextRequest): Promise<boolean> {
  return isAuthorizedCookie(request.cookies.get(AUTH_COOKIE)?.value);
}

export async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (!text.trim()) return {};
  return JSON.parse(text);
}

export function zodMessage(error: z.ZodError): string {
  return error.issues
    .map((i) => (i.path.length ? `${i.path.join(".")}: ${i.message}` : i.message))
    .join("; ");
}

/** Wspólna obsługa błędów route handlerów. */
export function handle<A extends unknown[]>(fn: (...args: A) => Promise<Response>) {
  return async (...args: A): Promise<Response> => {
    try {
      return await fn(...args);
    } catch (err) {
      unstable_rethrow(err); // wewnętrzne sygnały Next.js (np. prerendering) idą dalej
      if (err instanceof ConfigError) return jsonError(503, err.message, { missing: err.missing });
      if (err instanceof SyntaxError) return jsonError(400, "Niepoprawny JSON w body");
      console.error("[api]", err);
      return jsonError(500, err instanceof Error ? err.message : "Błąd serwera");
    }
  };
}

export const uuid = z.uuid({ message: "Niepoprawne room_id" });
