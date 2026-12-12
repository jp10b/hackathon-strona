import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, jsonError, readJson } from "@/lib/api";
import { AUTH_COOKIE, AUTH_MAX_AGE, allowedEmails, isEmailAllowed, sessionToken } from "@/lib/auth";
import { supabaseAdmin } from "@/lib/supabase/server";

const Body = z.object({ access_token: z.string().min(1).max(8000) });

/** Zamienia sesję Supabase (logowanie Google) na cookie panelu. */
export const POST = handle(async (request: NextRequest) => {
  if (allowedEmails().length === 0) {
    return jsonError(503, "Logowanie Google nie jest skonfigurowane (brak ALLOWED_EMAILS)");
  }

  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "Brak tokenu logowania");

  const { data, error } = await supabaseAdmin().auth.getUser(parsed.data.access_token);
  const user = data?.user;
  if (error || !user?.email) return jsonError(401, "Nie udało się potwierdzić konta Google");

  const providers: unknown = user.app_metadata?.providers;
  if (!Array.isArray(providers) || !providers.includes("google")) {
    return jsonError(401, "To konto nie jest kontem Google");
  }
  if (!isEmailAllowed(user.email)) {
    return jsonError(403, `Konto ${user.email} nie ma dostępu do panelu`);
  }

  const res = NextResponse.json({ ok: true, email: user.email });
  res.cookies.set(AUTH_COOKIE, await sessionToken(user.email), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: AUTH_MAX_AGE,
  });
  return res;
});
