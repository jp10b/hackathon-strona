# Pliki dla Jakuba: wykonawca ESP8266 + ekran UNO R4

Baza: gałąź `poprawki-komunikacji` (commit `8144d36`) repo
[Jakub-Sie/Hackathon-12.12.2026-hardware](https://github.com/Jakub-Sie/Hackathon-12.12.2026-hardware).

| Plik | Wstawić jako | Co zmienione |
|---|---|---|
| `wykonawca/main.cpp` | `src/wykonawca/main.cpp` | kod z gałęzi `jakub` + Wi-Fi jak w moście: bez usypiania radia, ponowne łączenie po 15 s, sprawdzanie wysyłki UDP, log stanu co 5 s |
| `uno_r4_ekran/main.cpp` | `src/ekran/main.cpp` | ekran z `poprawki-komunikacji` + odpowiedź na pytanie „E” wykonawcy |

**Ekran trzeba podmienić.** Bez tego UNO nie odpowiada wykonawcy, a ten po 10 s wszystko wyłącza.

## platformio.ini (gałąź poprawki-komunikacji nie ma wykonawcy): dopisać

```ini
[env:esp8266_wykonawca]
; WYKONAWCA: nagrzewnica (D1) + silnik okna (D2, D3) na przekaźnikach
platform = espressif8266
board = nodemcuv2
build_src_filter = +<wykonawca/>
lib_deps =
```

Wgranie: `pio run -e esp8266_wykonawca -t upload` oraz `pio run -e uno_r4_ekran -t upload`.
Stacja, most i opaska: bez zmian (z `poprawki-komunikacji`).

## Jak to gada

| Kto | Wysyła | Odpowiedź |
|---|---|---|
| wykonawca → UNO (UDP 4210, co 1 s) | `E` | `K,<grzanie>,<okno>,<wentylator>,<przerwa>` |
| serwer → UNO (opcjonalnie, USB albo UDP) | `K,…` | — |

UNO bez serwera decyduje samo:
- okno: tak, jak zdecydowała stacja (pole `okno` w linii `S`);
- nagrzewnica: włącza się poniżej 19 °C, wyłącza powyżej 20,5 °C, nigdy przy otwartym oknie.

Gdy działa serwer (`npm run most` w repo web), przez 15 s od ostatniego `K` liczy się polecenie serwera.

## Diagnostyka

- **Monitor portu wykonawcy (115200):** co 5 s `[Wi-Fi OK | pytania N, odpowiedzi N | AUTO, UNO odpowiada]`.
  Jeśli `odpowiedzi 0`, na UNO jest stary ekran.
- **Linia `[diag]` ekranu:** `wykonawca_pytania=N` rośnie co sekundę, gdy wykonawca jest w sieci.
- **Tryb ręczny wykonawcy:** litery w monitorze portu (`?` pomoc); `a` wraca do AUTO.

Ekran skompilowany w PlatformIO. Wykonawcy nie dało się skompilować na Macu z Apple Silicon (brak toolchaina ESP8266):
pierwsze `pio run` u Jakuba to sprawdzi.
