import { NextResponse, type NextRequest } from "next/server";
import { AUTH_COOKIE, isAuthorizedCookie } from "@/lib/auth";

/**
 * Ścieżki bez logowania do panelu. Endpointy dla Arduino Nano (ingest, commands, weather)
 * same sprawdzają x-device-key; /api/report sprawdza Bearer CRON_SECRET albo cookie.
 */
const PUBLIC_PATHS = [
  "/login",
  "/api/login",
  "/api/ingest",
  "/api/commands",
  "/api/weather",
  "/api/report",
  // płytki zespołu sprzętowego (klucz urządzenia sprawdzają same trasy; zewnatrz to dane publiczne)
  "/api/pomiary",
  "/api/wykonawca",
  "/api/zewnatrz",
  // podgląd na żywo z UNO R4 w sieci RownowagaKlasy (bez bazy, bez internetu)
  "/na-zywo",
  "/api/uno",
];

/** Adres z ?next=, ale tylko w obrębie tej aplikacji; w innym razie panel. */
function afterLogin(request: NextRequest): URL {
  const home = new URL("/dashboard", request.url);
  const next = request.nextUrl.searchParams.get("next");
  if (!next?.startsWith("/") || !URL.canParse(next, request.url)) return home;
  const target = new URL(next, request.url);
  return target.origin === home.origin && target.pathname !== "/login" ? target : home;
}

export async function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl;

  // Zalogowany nie ogląda formularza drugi raz. Powrót z Google (code) musi się jednak dokończyć.
  if (pathname === "/login" && !request.nextUrl.searchParams.has("code")) {
    return (await isAuthorizedCookie(request.cookies.get(AUTH_COOKIE)?.value))
      ? NextResponse.redirect(afterLogin(request))
      : NextResponse.next();
  }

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
