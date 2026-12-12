# Poprawka ekranu UNO R4: polecenia z serwera

Dotyczy repo sprzętowego [Jakub-Sie/Hackathon-12.12.2026-hardware](https://github.com/Jakub-Sie/Hackathon-12.12.2026-hardware), `src/ekran/main.cpp` (gałąź `main`, commit `cc14ecd`).

- `uno_r4_ekran/main.cpp`: cały plik, wgrywa się w miejsce `src/ekran/main.cpp`.
- `ekran-serwer.patch`: ta sama zmiana jako łatka (`git apply ekran-serwer.patch` w repo sprzętowym).

Kompilacja sprawdzona w PlatformIO (`uno_r4_ekran`): RAM 25,3%, Flash 26,9%. Na sprzęcie jeszcze nie była testowana.

## Co robi

| Kierunek | Wiadomość | Uwagi |
|---|---|---|
| UNO → USB | `S,…` / `O,…` | bez zmian, każda linia ze stacji (UDP z mostu albo przewód D0) |
| USB → UNO | `K,<grzanie>,<okno>,<wentylator>,<przerwa>` | co 2 s z `scripts/most.mjs --serial` |
| UDP → UNO | `K,…` | to samo z `scripts/most.mjs --udp` (laptop w sieci `RownowagaKlasy`) |
| wykonawca → UNO (UDP 4210) | `E` | pytanie co sekundę (gałąź `jakub`, `src/wykonawca`) |
| UNO → wykonawca | `K,…` | polecenie serwera; gdy serwer milczy > 15 s, decyzja lokalna |

Decyzja lokalna działa jak w centrali:
- okno: tak, jak zdecydowała stacja;
- nagrzewnica: włącza się poniżej 19 °C i wyłącza powyżej 20,5 °C, nigdy przy otwartym oknie.

Na ekranie:
- zielona kropka obok „Rownowaga Klasy” oznacza, że przychodzą polecenia z serwera;
- linia „okno” pokazuje, co robi wykonawca (powód „serwer”, gdy steruje serwer).

Wykonawca ESP8266 nie wymaga zmian: czyta `K,%d,%d`, a dalsze pola pomija. Wentylator z linii K jest
na przyszłość (przekaźnik). Dziś silnik na D3 wykonawcy robi za okno.
