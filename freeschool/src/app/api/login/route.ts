import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { handle, jsonError, readJson } from "@/lib/api";
import { AUTH_COOKIE, AUTH_MAX_AGE, authToken, safeEqual } from "@/lib/auth";

const Body = z.object({ password: z.string().max(200) });

export const POST = handle(async (request: NextRequest) => {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) return NextResponse.json({ ok: true, open: true });

  const parsed = Body.safeParse(await readJson(request));
  if (!parsed.success) return jsonError(400, "Podaj hasło");

  const [given, expected] = await Promise.all([authToken(parsed.data.password), authToken(password)]);
  if (!safeEqual(given, expected)) return jsonError(401, "Niepoprawne hasło");

  const res = NextResponse.json({ ok: true });
  res.cookies.set(AUTH_COOKIE, expected, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: AUTH_MAX_AGE,
  });
  return res;
});
