# freeschool – aplikacja na iPhone'a

Natywna aplikacja SwiftUI dla nauczyciela. Pokazuje stan całej szkoły i każdej sali, daje sterowanie i wysyła powiadomienia o alertach. Wygląda jak panel na stronie: białe karty, złoty środek, waga na niebieskiej siatce.

| Ekran | Co pokazuje |
| --- | --- |
| **Klasy** | średnia równowaga szkoły na wadze, sale online, temperatura na zewnątrz (Open-Meteo), sala wymagająca uwagi i lista klas z 8 paskami wag |
| **Sala** | indeks równowagi, animowana waga, przerwa, postawa i LED, sterowanie (automat, okno, ogrzewanie, wentylator, żaluzje), 8 wag z zakresami, wykres historii (1 h, 6 h, 24 h) i dziennik |
| **Alerty** | zdarzenia ze wszystkich sal z podpowiedzią, co zrobić; dotknięcie otwiera salę |
| **Ustawienia** | powiadomienia (także osobno dla każdej sali), adres panelu i hasło, stan połączenia |
| **Widżet** | ekran główny (mały i średni) oraz ekran blokady: średnia równowaga i sala, która wymaga uwagi |

## Skąd aplikacja bierze dane

- **Odczyty** czyta prosto z Supabase **kluczem publicznym**, bo RLS pozwala tylko na odczyt. Na żywo przychodzą przez Realtime (WebSocket), a dodatkowo co 15 s, na wypadek zerwania połączenia. Działa z każdego miejsca, także poza siecią szkoły.
- **Sterowanie** idzie przez API strony (`/api/control`, `/api/settings`), więc zapis zawsze robi serwer z kluczem secret. Telefon nigdy go nie zna.
- **Powiadomienia** są lokalne. Gdy aplikacja jest otwarta, telefon pilnuje nowych alertów w dzienniku na żywo. W tle sprawdza co kilkanaście minut (`BGAppRefreshTask`, częstotliwość wybiera iOS). Push z serwera wymaga płatnego konta Apple Developer. Do tego czasu natychmiastowe alerty w tle zapewnia Slack.

## Uruchomienie

Potrzebujesz Xcode i [XcodeGen](https://github.com/yonaskolb/XcodeGen) (`brew install xcodegen`).

```bash
cd freeschool/ios
./scripts/configure.sh            # czyta ../.env.local → Config/Secrets.xcconfig (bez klucza secret)
xcodegen generate                 # tworzy Freeschool.xcodeproj
open Freeschool.xcodeproj         # wybierz iPhone'a i ▶︎
```

`configure.sh` sam ustawia:

- `API_URL=http://<IP tego Maca>:3000`, żeby telefon w tej samej sieci Wi-Fi sterował przez lokalny panel. Po wdrożeniu użyj `API_URL=https://twoja.vercel.app ./scripts/configure.sh`. Adres można też zmienić w aplikacji, w Ustawieniach.
- zespół podpisywania z pierwszego certyfikatu „Apple Development”. Inny ustawisz przez `TEAM=XXXXXXXXXX ./scripts/configure.sh`.

Jeśli identyfikator `pl.freeschool.app` jest zajęty na Twoim koncie, użyj `BUNDLE_ID=pl.twoja.szkola ./scripts/configure.sh`.

Z wiersza poleceń, bez otwierania Xcode:

```bash
xcodebuild -project Freeschool.xcodeproj -scheme Freeschool -destination 'generic/platform=iOS' \
  -derivedDataPath build -allowProvisioningUpdates build
xcrun devicectl device install app --device <UDID> build/Build/Products/Debug-iphoneos/Freeschool.app
```

Darmowe konto Apple podpisuje aplikację na 7 dni. Potem wystarczy ją zbudować i zainstalować ponownie.

## Zrzuty z symulatora

```bash
./scripts/shot.sh /tmp/szkola.png                               # ekran Klasy
WAIT=15 ./scripts/shot.sh /tmp/sala.png -fsRoom "Sala 103" -fsScroll history
./scripts/shot.sh /tmp/alerty.png -fsTab alerts
```

Parametry `-fs…` służą tylko do zrzutów: `-fsNoPrompt` pomija pytanie o powiadomienia, `-fsTab` otwiera kartę, `-fsRoom` otwiera salę, a `-fsScroll` przewija do sekcji (`controls`, `weights`, `history`, `log`).

## Struktura

```
project.yml               definicja projektu (XcodeGen)
Config/App.xcconfig       wspólne ustawienia; Secrets.xcconfig generuje configure.sh (w .gitignore)
Shared/                   kod aplikacji i widżetu: metryki (port metrics.ts), modele, podsumowanie
                          (port summary.ts), klient Supabase REST, motyw, waga BlueprintScale
Freeschool/App            wejście, karty, deep linki freeschool://room/<id>
Freeschool/Data           SchoolStore (stan), Realtime (WebSocket), ControlAPI, Notifier, pogoda
Freeschool/Views          Klasy, Sala, Sterowanie, Alerty, Ustawienia
FreeschoolWidget/         widżet WidgetKit
```

Progi, teksty i podpowiedzi wag są kopią `src/lib/metrics.ts`. Jeśli zmieniasz je na stronie, zmień też `Shared/Metrics.swift`.
