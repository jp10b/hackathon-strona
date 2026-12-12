# hackathon-strona

> 🥈 **2. miejsce w hackathonie TechGeneration (12.12.2026)**

**freeschool** – system IoT, który pilnuje złotego środka w klasie: temperatury, wilgotności, CO₂, hałasu, światła i rytmu pracy z przerwami. Płytki Arduino (UNO R4 / ESP8266) zbierają pomiary, backend decyduje, co zrobić (okno, ogrzewanie, żaluzje, przerwa), a nauczyciel widzi wszystko na żywo w panelu z makietą 3D sali i w aplikacji na iOS.

**Stack:** Next.js + TypeScript, Supabase (Postgres, Realtime), three.js, SwiftUI (iOS + widget), Arduino / PlatformIO.

## Zespół

- [@jp10b](https://github.com/jp10b)
- [@Point58](https://github.com/Point58)
- [@BartoszSadowski12](https://github.com/BartoszSadowski12)
- [@Jakub-Sie](https://github.com/Jakub-Sie)

## Co jest w repo

| Katalog | Zawartość |
|---|---|
| [`freeschool/src`](freeschool/src) | aplikacja webowa: panel, API (`/api/ingest`, `/api/uno`…), logika decyzji |
| [`freeschool/supabase`](freeschool/supabase) | migracje bazy |
| [`freeschool/firmware`](freeschool/firmware) | kod płytek: UNO R4 (ekran, tryb telefonu), wykonawca ESP8266 |
| [`freeschool/ios`](freeschool/ios) | aplikacja iOS i widget |
| [`freeschool/scripts`](freeschool/scripts) | most USB/Wi-Fi do UNO, symulator pomiarów |
| [`freeschool/blender`](freeschool/blender) | skrypt generujący model 3D sali |

Instrukcja uruchomienia, konfiguracja i opis działania: [`freeschool/README.md`](freeschool/README.md).

Kod płytek z dnia hackathonu: [Jakub-Sie/Hackathon-12.12.2026-hardware](https://github.com/Jakub-Sie/Hackathon-12.12.2026-hardware).
