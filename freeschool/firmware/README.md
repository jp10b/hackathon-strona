# Kod płytek: polecenia z serwera

Kod płytek jest w repo sprzętowym [Jakub-Sie/Hackathon-12.12.2026-hardware](https://github.com/Jakub-Sie/Hackathon-12.12.2026-hardware).
Na gałęzi `main` są obsługa serwera w ekranie UNO R4 i poprawki komunikacji stacja → most → ekran
(Wi-Fi bez usypiania, suma kontrolna na przewodzie, timeout 15 s).

| Płytka | Gałąź | Wgranie |
|---|---|---|
| UNO R4 + TFT (ekran) | `main` | `pio run -e uno_r4_ekran -t upload` |
| stacja Nano 33 BLE | `main` | `pio run -e nano33ble_stacja -t upload` |
| most ESP8266 | `main` | `pio run -e esp8266_most -t upload` |
| opaska Nano 33 BLE | `main` | `pio run -e nano33ble -t upload` |
| wykonawca ESP8266 | `jakub` | `pio run -e esp8266 -t upload` |

Stacja i most muszą mieć wgraną tę samą wersję: przewód działa teraz na 9600 bodów z sumą kontrolną.

## Protokół z serwerem

| Kierunek | Wiadomość | Uwagi |
|---|---|---|
| UNO → USB | `S,…` / `O,…` | każda linia ze stacji (UDP z mostu, już bez sumy kontrolnej) |
| USB → UNO | `K,<grzanie>,<okno>,<wentylator>,<przerwa>` | co 2 s z `scripts/most.mjs --serial` |
| UDP → UNO | `K,…` | to samo z `scripts/most.mjs --udp` (laptop w sieci `RownowagaKlasy`) |
| wykonawca → UNO (UDP 4210) | `E` | pytanie co sekundę |
| UNO → wykonawca | `K,…` | polecenie serwera; gdy serwer milczy > 15 s, decyzja lokalna |

Decyzja lokalna: okno tak, jak zdecydowała stacja; nagrzewnica poniżej 19 °C (wyłączona powyżej 20,5 °C,
nigdy przy otwartym oknie). Zielona kropka w nagłówku ekranu oznacza, że przychodzą polecenia z serwera.
