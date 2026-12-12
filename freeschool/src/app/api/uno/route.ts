import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";

/**
 * Pośrednik do UNO R4 (firmware/uno_r4_telefon) w tej samej sieci Wi-Fi co komputer.
 * Bez bazy i bez internetu: strona /na-zywo działa, gdy Mac jest w sieci „RownowagaKlasy”.
 * Adres UNO: zmienna UNO_ADRES (domyślnie 192.168.4.1).
 */
const UNO = process.env.UNO_ADRES ?? "192.168.4.1";

const Stan = z.object({
  t: z.number(),
  h: z.number(),
  g: z.number(),
  r: z.number(),
  o: z.number(),
  gr: z.number(),
  w: z.number(),
});

async function uno(path: string) {
  try {
    const res = await fetch(`http://${UNO}${path}`, { cache: "no-store", signal: AbortSignal.timeout(2000) });
    const stan = Stan.safeParse(await res.json());
    if (!stan.success) return NextResponse.json({ ok: false, blad: "UNO odpowiada w nieznanym formacie" }, { status: 502 });
    return NextResponse.json({ ok: true, ...stan.data });
  } catch {
    return NextResponse.json({ ok: false, blad: `Brak połączenia z UNO (${UNO}) – połącz komputer z siecią RownowagaKlasy` }, { status: 504 });
  }
}

export async function GET(request: NextRequest) {
  void request;
  return uno("/stan");
}

const Zmiana = z.object({ o: z.boolean(), gr: z.boolean(), w: z.boolean() }).partial();

/** Okno / grzanie / wentylator z panelu → UNO (jak formularz na telefonie) */
export async function POST(request: NextRequest) {
  const body = Zmiana.safeParse(await request.json().catch(() => null));
  if (!body.success) return NextResponse.json({ ok: false, blad: "Niepoprawne dane" }, { status: 400 });
  const q = Object.entries(body.data).map(([k, v]) => `${k}=${v ? 1 : 0}`).join("&");
  return uno(`/ustaw?${q}`);
}
