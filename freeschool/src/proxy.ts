import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, isAuthorizedCookie } from "@/lib/auth";

/** Ścieżki dostępne bez logowania (/api/report sam sprawdza Bearer CRON_SECRET albo cookie). */
const PUBLIC_PATHS = ["/login", "/api/login", "/api/ingest", "/api/report"];

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;
  // landing page jest publiczny, panel nauczyciela mieszka pod /dashboard
  if (pathname === "/" || PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  if (await isAuthorizedCookie(request.cookies.get(AUTH_COOKIE)?.value)) {
    return NextResponse.next();
  }

  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ ok: false, error: "Wymagane logowanie" }, { status: 401 });
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (pathname !== "/dashboard") url.searchParams.set("next", pathname + search);
  return NextResponse.redirect(url);
}

export const config = {
  // wszystko poza zasobami statycznymi
  matcher: ["/((?!_next/static|_next/image|favicon\\.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2?|txt)$).*)"],
};
