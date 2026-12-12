# ⚖️ freeschool

System IoT, który pilnuje **złotego środka** w klasie. Arduino Nano z czujnikami co 10 s wysyła odczyty do API, a backend decyduje, co zrobić: otworzyć okno, wyłączyć ogrzewanie, przysłonić żaluzje albo dać sygnał przerwy. Nauczyciel widzi wszystko na żywo na dashboardzie i dostaje alerty oraz raporty na Slacku.

Każdy parametr ma dwie skrajności i złoty środek pośrodku:

| Waga | Skrajność 1 (low) | Złoty środek | Skrajność 2 (high) | Czujnik |
|---|---|---|---|---|
| Temperatura | Za zimno | Komfort cieplny | Za gorąco | SHT31 / BME280 |
| Wilgotność | Za sucho | Komfortowa | Za wilgotno | SHT31 / BME280 |
| Jakość powietrza (CO₂) | – | Świeże powietrze | Duszno, spada koncentracja | SCD40/41 |
| Hałas | – | Spokojna praca | Za głośno | INMP441 |
| Światło | Za ciemno | Dobre oświetlenie | Ostre słońce, odblaski | BH1750 / fotorezystor |
| Ruch i przerwy | Za długo bez ruchu | Rytm: praca i przerwa | Bieganie, chaos | PIR + zegar |
| Postawa przy ławce | Garbienie się | Dobra odległość | Odchylenie | HC-SR04 |
| Zatłoczenie sali | Pusto | Właściwa liczba osób | Tłok | 2 czujniki w drzwiach |

**Stack:** Next.js 16 (App Router, TypeScript, Cache Components), Tailwind CSS 4, three.js + react-three-fiber (makieta 3D), Supabase (Postgres, Realtime, RLS), zod, Recharts, lucide-react, Vercel (cron), Slack Incoming Webhook.

```
Arduino Nano ──POST /api/ingest──▶ Next.js API ──▶ decide() ──▶ Supabase (readings, room_state, events)
   ◀── actuators + signals ──┘        └── after(): zdarzenia + Slack       │ Realtime
                                                                            ▼
                                                     Dashboard (klucz publishable, tylko odczyt)
```

---

## 1. Supabase

1. Załóż projekt na [supabase.com](https://supabase.com) (wystarczy plan Free).
2. Otwórz **SQL Editor → New query**, wklej całą zawartość pliku
   [`supabase/migrations/20261212000000_rownowaga.sql`](supabase/migrations/20261212000000_rownowaga.sql) i kliknij **Run**.
   Migracja tworzy tabele, trigger, funkcje RPC, RLS i Realtime, a także seed: salę „Sala 101” z jednym urządzeniem.
   Można ją bezpiecznie uruchomić ponownie.
3. Klucze znajdziesz w **Project Settings → API Keys**:
   - **Project URL** wpisz do `NEXT_PUBLIC_SUPABASE_URL`,
   - **Publishable key** (`sb_publishable_…`) do `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Ten klucz trafia do przeglądarki i pozwala tylko czytać,
   - **Secret key** (`sb_secret_…`) do `SUPABASE_SECRET_KEY`. **Tylko serwer**, nigdy w kodzie klienta ani w repo.
4. Klucz urządzenia z seeda wyświetlisz w SQL Editorze:
   ```sql
   select name, api_key from devices;
   ```
   Ten sam klucz zobaczysz też w panelu: **Ustawienia → Urządzenia**.

> **Bezpieczeństwo:** klucz publishable może tylko **czytać** tabele `rooms, settings, room_state, readings, events` i wywoływać `room_report` oraz `room_history`. Tabela `devices` (z kluczami API) jest dla niego niewidoczna. Wszystkie zapisy idą przez API Next.js z kluczem secret.

## 2. Slack (Incoming Webhook)

1. Wejdź na [api.slack.com/apps](https://api.slack.com/apps) → **Create New App → From scratch**. Nazwij aplikację np. „freeschool” i wybierz workspace.
2. W menu po lewej wybierz **Incoming Webhooks** i włącz **Activate Incoming Webhooks**.
3. Kliknij **Add New Webhook to Workspace**, wybierz kanał (np. `#sala-101`) i zatwierdź **Allow**.
4. Skopiuj adres `https://hooks.slack.com/services/…` do `SLACK_WEBHOOK_URL`.
5. Test z terminala:
   ```bash
   curl -X POST -H 'Content-Type: application/json' -d '{"text":"freeschool: test ✅"}' "$SLACK_WEBHOOK_URL"
   ```

Bez `SLACK_WEBHOOK_URL` aplikacja działa normalnie, tylko nic nie wysyła na Slacka.

Na Slacka trafiają:
- **alerty**: jedna zbiorcza wiadomość ⚠️, gdy wagi wychodzą poza złoty środek. Każdy problem ma podpowiedź, co zrobić, np. „⚠️ Sala 101: Za głośno – sprawdź, co się dzieje w sali.”. Teksty podpowiedzi są w `src/lib/metrics.ts` (pole `advice`). Obowiązuje odstęp `alert_cooldown_min` dla tej samej metryki i skrajności. Alerty można wyłączyć w ustawieniach sali (`slack_alerts`),
- **raporty**: indeks równowagi, a dla każdej wagi średnia, % czasu w normie i dominująca skrajność, plus liczba alertów. Raport wysyła przycisk w panelu, a codziennie także cron.

## 3. Uruchomienie lokalne

```bash
cd freeschool
npm install
cp .env.example .env.local     # uzupełnij wartości
npm run dev                    # http://localhost:3000
```

| Zmienna | Opis |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL projektu Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | klucz publishable (przeglądarka, tylko odczyt) |
| `SUPABASE_SECRET_KEY` | klucz secret (tylko serwer: ingest, sterowanie, ustawienia) |
| `SLACK_WEBHOOK_URL` | Incoming Webhook; pusty = bez Slacka |
| `ALLOWED_EMAILS` | kto może się zalogować przez Google: adresy lub domeny po przecinku (`anna@szkola.pl,@lo5.edu.pl`); puste lub `*` = **każde konto Google** |
| `AUTH_SECRET` | opcjonalny sekret podpisu sesji (domyślnie `SUPABASE_SECRET_KEY`) |
| `ADMIN_PASSWORD` | opcjonalne hasło awaryjne; **bez `ALLOWED_EMAILS` i bez hasła panel jest otwarty** (wygodne na demo) |

**Logowanie przez Google** (Supabase Auth): w Google Cloud Console utwórz klienta OAuth typu *Web application* z adresem przekierowania `https://<projekt>.supabase.co/auth/v1/callback`. W Supabase włącz **Authentication → Sign In / Providers → Google** i wklej Client ID oraz Client Secret. W **Authentication → URL Configuration** dodaj do *Redirect URLs* `http://localhost:3000/login` oraz `https://<twoja-domena>/login`. Domyślnie zaloguje się każde konto Google; `ALLOWED_EMAILS` służy do zawężenia dostępu.

| `CRON_SECRET` | sekret dla Vercel Cron (`Authorization: Bearer …`) |
| `APP_URL` | adres panelu (link w wiadomościach na Slacku) |

Inne polecenia:

```bash
npm test         # testy jednostkowe logiki decide() (Vitest)
npm run lint
npm run build
```

## 4. Symulator Arduino Nano

Symulator nie potrzebuje żadnych zależności. Generuje płynnie dryfujące odczyty i **stosuje komendy z odpowiedzi serwera**, więc widać pętlę sprzężenia zwrotnego: po otwarciu okna CO₂ spada, ogrzewanie podnosi temperaturę, a żaluzje zmniejszają natężenie światła.

```bash
npm run simulate -- --key <api_key> [--url http://localhost:3000] [--interval 3] [--scenario normal]
```

| Scenariusz | Co pokazuje |
|---|---|
| `normal` | spokojna lekcja, CO₂ powoli rośnie |
| `stuffy` | duszno, wysokie CO₂, automat otwiera okno |
| `hot` | za gorąco, otwarte okno i przysłonięte żaluzje |
| `cold` | za zimno, ogrzewanie się włącza |
| `noisy` | hałas i dużo ruchu |
| `sunny` | ostre słońce, żaluzje przysłaniają się krokowo co 25% |

**Cała szkoła naraz.** Podaj kilka kluczy i scenariuszy po przecinku. Scenariusze są przypisywane salom po kolei:

```bash
npm run simulate -- --key k1,k2,k3,k4,k5 --scenario normal,stuffy,hot,cold,sunny
```

Pomysł na demo: uruchom `--scenario stuffy` i obserwuj, jak waga przechyla się w prawo, automat otwiera okno, a CO₂ wraca do złotego środka. Potem kliknij w panelu „Zamknięte” przy oknie. Symulator odbierze ręczną komendę przy kolejnym odczycie, a znacznik w nagłówku pokaże „Ręcznie do HH:MM”.

> Sygnał przerwy włącza się po `break_after_min` minutach bez ruchu. Na demo ustaw w panelu np. 1 min.

### Pogoda i wentylator (Open-Meteo)

Backend pobiera pogodę na zewnątrz z [Open-Meteo](https://open-meteo.com) (bez klucza API). Wynik trzyma w pamięci przez 10 minut, więc Arduino Nano może pytać często. Domyślna lokalizacja to Warszawa; inną ustawisz przez `WEATHER_LAT` / `WEATHER_LON`.

Automat używa pogody tak:

| W sali | Na zewnątrz | Okno | Wentylator |
| --- | --- | --- | --- |
| za gorąco | chłodniej o ≥ 1 °C | otwiera | włącza |
| za gorąco | cieplej | zamyka (albo nie otwiera) | włącza |
| za dużo CO₂ | dowolnie | otwiera (świeże powietrze ważniejsze) | włącza, żeby przyspieszyć wymianę |
| za zimno | dowolnie | zamyka | wyłącza |

Wentylator gaśnie dopiero poniżej progów z histerezą (`temperature_max − temperature_hyst` i `co2_max − co2_hyst`). Gdy Open-Meteo nie odpowiada, automat działa jak wcześniej, tylko bez danych z zewnątrz.

**Migracja:** wklej `supabase/migrations/20261212010000_wentylator.sql` w SQL Editorze. Dodaje kolumnę `fan_on`. Bez niej reszta działa, ale stan wentylatora się nie zapisuje, a ręczne sterowanie zwraca 409.

**Endpointy dla Arduino Nano** (wszystkie z nagłówkiem `x-device-key`):

| Metoda i ścieżka | Do czego |
| --- | --- |
| `POST /api/ingest` | wysyła odczyt, w odpowiedzi dostaje polecenia (`actuators.fan_on`) i `weather` |
| `GET /api/commands` | tylko pyta o polecenia, bez wysyłania odczytu (np. moduł z samym przekaźnikiem wentylatora) |
| `GET /api/weather` | pogoda na zewnątrz i prognoza temperatury na 12 h |

```bash
curl http://<IP-komputera>:3000/api/commands -H "x-device-key: <klucz>"
# {"ok":true,"actuators":{"window_open":false,"heating_on":false,"blinds_pct":0,"fan_on":true},
#  "signals":{...},"weather":{"temperature":0.2,"humidity":81,"observed_at":"..."},"next_in_s":5}
```

Na Arduino Nano wentylator steruje się jednym pinem przekaźnika:

```cpp
digitalWrite(PIN_FAN, doc["actuators"]["fan_on"] ? HIGH : LOW);
```

W odczycie możesz też wysłać faktyczny stan wentylatora (`"fan_on": true`). Panel ma przełącznik „Wentylator”, a temperaturę na zewnątrz pokazuje w nagłówku. W makiecie 3D wiatrak pod sufitem kręci się, gdy jest włączony.

### Widok szkoły (3D)

Po zalogowaniu (`/dashboard`) ekran „Wybierz klasę” pokazuje izometryczny model 3D szkoły w stylu planu technicznego (`SchoolModel` → `src/components/school/SchoolScene.tsx`, three.js + react-three-fiber, kamera ortograficzna). Kolory z Blendera są zastąpione paletą „blueprint”: bryły w odcieniach granatu tła, krawędzie kreślone białą linią (długie mocno, drobiazgi cienko), uczniowie jako białe figurki. Każda klasa to makieta sali, która reaguje na dane na żywo:

- podłoga ma kolor stanu: złoty to równowaga, niebieski przechył w stronę „za mało”, czerwony w stronę „za dużo”. Przy indeksie poniżej 60% podłoga pulsuje. Sala offline pokazuje ostatni znany stan, przygaszony, a sala bez żadnych danych jest samym przerywanym konturem;
- okno otwiera się, kaloryfer świeci przy włączonym ogrzewaniu, wiatrak kręci się przy `fan_on`, a żaluzje zewnętrzne opadają według `blinds_pct`;
- przy ostrym świetle na podłodze pojawia się plama słońca, przy dusznym powietrzu w sali unosi się mgiełka, a przy hałasie rozchodzą się białe fale;
- uczniów w ławkach jest tylu, ile wynika z `occupancy`. Przy złej postawie garbią się nad ławką albo odchylają, przy chaosie kręcą się i rozglądają.

Kliknięcie sali (albo jej etykiety) przybliża kamerę i otwiera panel tej klasy. Obok modelu jest lista klas, która działa też na telefonie i z czytnikiem ekranu. Układ sal dobiera się do proporcji panelu: w szerokim zwykła siatka, w węższym „szachownica” rzędami w głąb ekranu. Wygrywa ten, w którym makieta wychodzi największa.

**Model sali** (`public/models/classroom.glb`, ok. 840 KB, kompresja meshopt) jest generowany w Blenderze skryptem `blender/classroom.py`: parkiet w jodełkę, boazeria, tablica z rysunkami kredą, okno w stalowych ramach z żaluzją zewnętrzną, regał z książkami, biurko nauczyciela, ławki, krzesła i rośliny. Strona steruje tylko nazwanymi węzłami: `Sash_L`/`Sash_R`, `Blind_0…8`, `Radiator`, `Fan_Rotor` i wzorem ucznia `Student` → `Student_Torso` → `Student_Head` (materiały rozpoznawane są po nazwach: `Floor*` to podłoga, `Glass` to szyba, `Chalkboard` to tablica itd.). Po zmianie skryptu uruchom go w Blenderze 5.x (konsola Pythona):

```python
exec(open("/ścieżka/do/freeschool/blender/classroom.py").read())
```

Skrypt czyści scenę, buduje salę i nadpisuje plik `.glb`. Wymiary i pozycje ławek muszą się zgadzać ze stałymi w `SchoolScene.tsx` (`DESK_X`, `DESK_Z`, `CHAIR_DX`, `SEAT_DZ`).

## 5. Deploy na Vercel

1. Wypchnij repo na GitHub i zaimportuj je w Vercel (**Add New → Project**). Jako **Root Directory** ustaw `freeschool`.
2. W **Settings → Environment Variables** dodaj wszystkie zmienne z `.env.example`. `APP_URL` ustaw na adres produkcyjny, a `CRON_SECRET` na losowy ciąg (np. `openssl rand -hex 32`).
3. Zrób deploy. Plik [`vercel.json`](vercel.json) uruchamia `GET /api/report` w dni robocze o 13:00 UTC (`0 13 * * 1-5`). Plan Hobby pozwala na jedno uruchomienie dziennie. Vercel sam dołącza nagłówek `Authorization: Bearer $CRON_SECRET`.
4. W firmware Arduino Nano zmień adres na `https://<twoja-domena>/api/ingest`.

---

## 6. Kontrakt dla firmware Arduino Nano

### Request

```http
POST /api/ingest HTTP/1.1
Host: twoja-domena.vercel.app
Content-Type: application/json
x-device-key: 3f9a…(64 znaki hex)

{ "temperature": 23.4, "humidity": 45, "co2": 870, "noise_db": 58, "lux": 420,
  "motion_level": 35, "distance_cm": 42, "occupancy": 22,
  "window_open": false, "heating_on": true, "blinds_pct": 0, "fan_on": false }
```

- Wszystkie pola są **opcjonalne**. Wysyłaj tylko te, które mierzysz, bo brak pola oznacza „brak danych”, a nie zero.
- `window_open`, `heating_on`, `blinds_pct` i `fan_on` to stan raportowany przez urządzenie (zapisywany do historii).
- `motion_level` to 0–100: odsetek czasu z ruchem od ostatniego odczytu (PIR). Jeśli go nie wysyłasz, sygnał przerwy się nie włączy.

### Odpowiedź `200`

```json
{
  "ok": true,
  "actuators": { "window_open": true, "heating_on": false, "blinds_pct": 50, "fan_on": true },
  "signals": {
    "break": false,
    "posture": "low",
    "led": "yellow",
    "balance": 75,
    "manual": false,
    "status": { "temperature": "ok", "humidity": "ok", "co2": "high", "noise_db": "ok",
                "lux": "ok", "motion_level": "ok", "distance_cm": "low", "occupancy": "ok" }
  },
  "weather": { "temperature": 0.2, "humidity": 81, "observed_at": "2026-12-12T12:00:00.000Z" },
  "next_in_s": 10
}
```

- **`actuators`** to docelowy stan, który Arduino Nano ma ustawić: przekaźnik okna (siłownik), przekaźnik ogrzewania, serwo żaluzji (0 = odsłonięte, 100 = zasłonięte) i przekaźnik wentylatora (`fan_on`). Komendy wracają w odpowiedzi na ten sam request, bez MQTT. Ręczne sterowanie z panelu dotrze więc przy następnym odczycie.
- **`signals.led`** przyjmuje wartości `green`, `yellow` (1 metryka poza normą) lub `red` (2 i więcej). Pasuje np. do diody RGB albo WS2812.
- **`signals.break`**: zabrzęcz buzzerem lub mrugnij diodą, bo czas na przerwę.
- **`signals.posture`** przyjmuje `low` (garbienie się), `ok`, `high` albo `null`.
- **`signals.balance`** to indeks równowagi 0–100 (`null`, gdy brak danych). Można go pokazać np. na pierścieniu LED.
- **`signals.status`** podaje status każdej wagi: `low`, `ok`, `high` albo `null`.
- **`weather`** to pogoda na zewnątrz z Open-Meteo (`null`, gdy serwis nie odpowiada). Można ją np. pokazać na wyświetlaczu.
- **`next_in_s`**: po tylu sekundach wyślij kolejny odczyt.

Błędy: `401` (brak lub zły `x-device-key`), `400` (niepoprawne body, opis w polu `error`), `503` (serwer bez konfiguracji).

### Wskazówki

- **HTTPS** obsłuż przez `WiFiClientSecure`. Na hackathonie wystarczy `client.setInsecure()` (bez weryfikacji certyfikatu). W produkcji wgraj certyfikat root CA (`setCACert`).
- **JSON** buduj i parsuj biblioteką **ArduinoJson** (v7).
- **Częstotliwość**: wysyłka co 10 s (`next_in_s`). Między wysyłkami uśredniaj pomiary, np. hałas jako średnie dB, a ruch jako % czasu z aktywnym PIR.
- Po zerwaniu Wi-Fi zostaw ostatni znany stan elementów wykonawczych i próbuj dalej.

```cpp
#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const char* WIFI_SSID = "…";
const char* WIFI_PASS = "…";
const char* API_URL   = "https://twoja-domena.vercel.app/api/ingest";
const char* API_KEY   = "…64 znaki hex…";

const int PIN_FAN = 26;               // przekaźnik wentylatora

bool windowOpen = false, heatingOn = false, fanOn = false;
int blindsPct = 0;
uint32_t nextInMs = 10000;

void setup() {
  Serial.begin(115200);
  pinMode(PIN_FAN, OUTPUT);
  WiFi.begin(WIFI_SSID, WIFI_PASS);
  while (WiFi.status() != WL_CONNECTED) delay(300);
}

void loop() {
  JsonDocument req;
  req["temperature"] = 23.4;          // ← odczyty z czujników
  req["humidity"]    = 45;
  req["co2"]         = 870;
  req["lux"]         = 420;
  req["window_open"] = windowOpen;    // stan raportowany
  req["heating_on"]  = heatingOn;
  req["blinds_pct"]  = blindsPct;
  req["fan_on"]      = fanOn;
  String body;
  serializeJson(req, body);

  WiFiClientSecure client;
  client.setInsecure();               // hackathon: bez weryfikacji certyfikatu
  HTTPClient http;
  http.begin(client, API_URL);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-device-key", API_KEY);
  int code = http.POST(body);

  if (code == 200) {
    JsonDocument res;
    if (!deserializeJson(res, http.getString())) {
      windowOpen = res["actuators"]["window_open"];
      heatingOn  = res["actuators"]["heating_on"];
      blindsPct  = res["actuators"]["blinds_pct"];
      fanOn      = res["actuators"]["fan_on"];
      digitalWrite(PIN_FAN, fanOn ? HIGH : LOW);     // przekaźnik wentylatora
      float outside = res["weather"]["temperature"] | NAN;
      const char* led = res["signals"]["led"];       // "green" | "yellow" | "red"
      bool takeBreak  = res["signals"]["break"];
      nextInMs = (res["next_in_s"] | 10) * 1000;
      // TODO: ustaw przekaźniki, serwo żaluzji, diodę LED i buzzer
    }
  } else {
    Serial.printf("HTTP %d\n", code);
  }
  http.end();
  delay(nextInMs);
}
```

---

## 7. Jak automat podejmuje decyzje (`src/lib/balance.ts`)

`decide()` jest czystą funkcją, bez bazy i bez sieci, pokrytą testami w `src/lib/balance.test.ts`.

- **Tryb ręczny**: gdy `auto_mode` jest wyłączone albo trwa `override_until` (ręczne sterowanie z panelu), automat niczego nie przestawia, tylko liczy statusy i sygnały.
- **Okno** działa z histerezą, żeby nie „mrugało”:
  - otwiera się, gdy `co2 > co2_max` lub `temperatura > temperature_max`;
  - zamyka się, gdy CO₂ spadnie poniżej `co2_max − co2_hyst` **i** temperatura poniżej `temperature_max − temperature_hyst`, albo gdy jest za zimno, a CO₂ nie jest za wysokie.
- **Deszcz i smog** mają pierwszeństwo, tak jak w stacji (deszcz > smog > zimno > duszno). Przy deszczu (Open-Meteo albo czujnik stacji) lub smogu (PM2.5 > 25 µg/m³ albo PM10 > 50 µg/m³, albo symulacja) okno zostaje zamknięte, a wietrzenie przejmuje wentylator.
- **Ogrzewanie** nigdy nie działa przy otwartym oknie. Włącza się poniżej `temperature_min`, a wyłącza powyżej `temperature_min + temperature_hyst`.
- **Żaluzje** przesuwają się krokowo co 25%: przysłaniają się przy `lux > lux_max` i odsłaniają przy `lux < lux_min`.
- **Przerwa** włącza się, gdy liczba minut bez ruchu osiągnie `break_after_min`. **Postawa** to status `distance_cm`.
- **Indeks równowagi** to odsetek wag (z danymi) w złotym środku. **LED**: 0 wag poza normą daje 🟢, 1 daje 🟡, 2 i więcej 🔴.

## 8. API (skrót)

| Endpoint | Dostęp | Opis |
|---|---|---|
| `POST /api/ingest` | `x-device-key` | odczyt z Arduino Nano, zwraca komendy |
| `GET /api/commands` | `x-device-key` | same komendy, bez odczytu (JSON) |
| `POST /api/pomiary` | `x-device-key` albo `?key=` | płytki zespołu sprzętowego: linie `S,…`/`O,…` albo JSON stacji, zwraca `K,…` |
| `GET /api/wykonawca` | `x-device-key` albo `?key=` | wykonawca ESP8266 przez HTTP: `K,<grzanie>,<okno>,<wentylator>,<przerwa>` |
| `GET /api/zewnatrz` | publiczne | smog, deszcz i temperatura za oknem (płaski JSON < 500 B) |
| `POST /api/zewnatrz` | panel | `{ symuluj_smog: true/false }`: pokaz dla jury, gaśnie sam po 15 min |
| `POST /api/control` | panel | `{ room_id, window_open?, heating_on?, blinds_pct?, resume_auto? }` |
| `PUT /api/settings` | panel | `{ room_id, ...progi }` (walidacja min < max) |
| `GET /api/devices?room_id=` | panel | urządzenia z kluczami API |
| `POST /api/rooms` | panel | `{ name }` tworzy salę i urządzenie, zwraca `api_key` |
| `GET /api/report` | Bearer `CRON_SECRET` lub panel | raport 24 h dla wszystkich sal na Slacka |
| `POST /api/report` | panel | `{ room_id, hours }` raport jednej sali na Slacka |
| `POST /api/login`, `/api/logout` | publiczne | cookie `rw_auth` (httpOnly) |
| `GET /api/health` | panel | co jest skonfigurowane po stronie serwera |

## 9. Sprzęt zespołu sprzętowego (UNO R4, Nano 33 BLE, ESP8266)

Kod płytek: [Jakub-Sie/Hackathon-12.12.2026-hardware](https://github.com/Jakub-Sie/Hackathon-12.12.2026-hardware), gałąź `main` (stacja, most, ekran) i gałąź `jakub` (wykonawca).

```
opaska Nano 33 BLE ──BLE──► stacja Nano 33 BLE ──UART──► most ESP8266 ──UDP──► UNO R4 + TFT (sieć RownowagaKlasy, bez internetu)
                                                                               │ USB
wykonawca ESP8266 ──UDP „E”──► UNO R4 ──► „K,…”                                 ▼
(nagrzewnica D1, silnik okna D2/D3)                                  scripts/most.mjs na laptopie ──HTTP──► /api/pomiary
```

UNO tworzy własną sieć bez internetu, więc z serwerem łączy się **kablem USB** (ten sam, który je zasila). Ekran już teraz wypisuje na USB każdą linię `S,…`/`O,…`. Most na laptopie co 5 s wysyła ostatnie linie na serwer i odsyła do UNO odpowiedź serwera `K,<grzanie>,<okno>,<wentylator>,<przerwa>`. Kiedy wykonawca pyta UNO (`E`), dostaje tę linię. Wykonawca czyta dwa pierwsze pola, tak jak dotąd, a dalsze pola pomija.

```bash
# 1. klucz urządzenia: panel → sala → Podłącz urządzenie (albo GET /api/devices?room_id=…)
npm run most -- --list                                   # znajdź port UNO, np. /dev/cu.usbmodem1101
npm run most -- --serial /dev/cu.usbmodem1101 --key <klucz>
# laptop w sieci RownowagaKlasy (internet np. z telefonu po USB) zamiast kabla do UNO:
npm run most -- --udp --key <klucz> --url http://localhost:3000
```

**Na płytki wgrywa się kod z `main` repo sprzętowego** (wykonawca: gałąź `jakub`); szczegóły i lista środowisk PlatformIO są w `firmware/README.md`. Bez nowego ekranu pomiary i tak trafiają na serwer, ale wykonawca nie dostanie poleceń.

Co robi ekran:
- odbiór linii `K` z USB oraz z UDP;
- odpowiedź na `E` wykonawcy;
- zieloną kropkę w nagłówku, gdy przychodzą polecenia z serwera;
- linię „okno” na ekranie, która pokazuje to, co faktycznie robi wykonawca.

Gdy serwer milczy dłużej niż 15 s, UNO steruje samo: okno tak, jak zdecydowała stacja, a nagrzewnica poniżej 19 °C (wyłącza się powyżej 20,5 °C).

**Jak serwer czyta dane płytek** (`src/lib/hardware.ts`, testy w `hardware.test.ts`):

| Płytka | Backend |
|---|---|
| `S`: temperatura ×10, wilgotność (`-999`/`-1` = brak) | `temperature`, `humidity` |
| waga gwaru −100…+100 (stacja mierzy % czasu z dźwiękiem, nie dB) | `noise_db` przeskalowany do progów sali: ±35 to granice złotego środka, więc „OK” na ekranie UNO i „w normie” w panelu znaczą to samo |
| JSON: `gaz_wzrost` (centrala z czujnikiem gazu) | ekwiwalent `co2`: próg gazu 80 odpowiada `co2_max` |
| `O`: aktywność % opasek | `motion_level` (średnia) |
| `O`: sekundy bezruchu | minuty bez ruchu, z których bierze się sygnał przerwy |
| JSON: `deszcz` | okno zostaje zamknięte |

Linie przekłamane na przewodzie (np. `O,,-90,…`) są odrzucane. Płytki nadają co sekundę, a serwer zapisuje co najwyżej jeden odczyt na 3 s. Częstsze zapytania dostają same polecenia.

**Bez sprzętu:** symulator zespołu sprzętowego działa bez zmian: `python3 narzedzia/symulator_stacji.py --url "http://localhost:3000/api/pomiary?key=<klucz>"` (sprawdza też `GET /api/zewnatrz`).

```bash
# szybki test ręczny
printf 'S,262,45,250,-70,60,1,duszno\nO,1,40,70,0,500,90,32000\n' | \
  curl -s -X POST -H "x-device-key: $KEY" --data-binary @- localhost:3000/api/pomiary   # → K,0,1,1,0
curl -s localhost:3000/api/zewnatrz
curl -s -X POST -H 'content-type: application/json' -d '{"symuluj_smog":true}' localhost:3000/api/zewnatrz
```

## 10. Struktura

```
supabase/migrations/…_rownowaga.sql   schemat, RLS, RPC, Realtime, seed
scripts/simulate.mjs                  symulator Arduino Nano
scripts/most.mjs                      most UNO R4 (USB albo UDP) ↔ /api/pomiary
firmware/README.md                    które płytki z którego repo/gałęzi wgrać, protokół z serwerem
src/lib/hardware.ts                   linie S/O i JSON stacji → odczyty, linia K
src/proxy.ts                          ochrona panelu (Google lub hasło) (Next 16: proxy zamiast middleware)
src/app/api/*/route.ts                API
src/app/(dashboard)/dashboard/page.tsx  widok szkoły (makieta 3D)
src/app/(dashboard)/sala/[id], login/  dashboard sali i logowanie
src/components/SchoolModel.tsx        model szkoły na ekranie wyboru klasy
src/components/school/SchoolScene.tsx  scena three.js (sale z Blendera, etykiety, kamera)
blender/classroom.py                  generator modelu sali → public/models/classroom.glb
src/components/                       BalanceScale (waga SVG), MetricCard, HistoryChart, Controls, EventLog, SettingsPanel…
src/hooks/useRoomData.ts              Realtime + polling 15 s
src/lib/metrics.ts                    metadane wag (jedno źródło prawdy)
src/lib/balance.ts                    decide()
src/lib/slack.ts, report.ts, events.ts
```

## Aplikacja na iPhone'a

W `ios/` jest natywna aplikacja SwiftUI. Pokazuje stan szkoły i sal, daje sterowanie, wysyła powiadomienia o alertach i ma widżet. Uruchomienie: `cd ios && ./scripts/configure.sh && xcodegen generate && open Freeschool.xcodeproj`. Szczegóły są w [ios/README.md](ios/README.md).
