// ===================================================================
//  SYSTEM RÓWNOWAGI KLASY – UNO R4 WiFi + ekran TFT: STEROWANIE Z TELEFONU
//  - UNO tworzy sieć Wi-Fi WIFI_SSID / WIFI_PASS (include/config.h), adres 192.168.4.1
//  - telefon łączy się z siecią i otwiera http://192.168.4.1 : formularz z danymi sali
//  - każda zmiana z telefonu od razu pojawia się na ekranie TFT
//  - strona na telefonie co 10 s pobiera aktualny stan (/stan)
//  - wykonawca ESP8266 pyta "E" (UDP 4210) i dostaje "K,<grzanie>,<okno>,<wentylator>,<przerwa>"
//  Wgranie: pio run -e uno_r4_telefon -t upload
// ===================================================================
#include <Arduino.h>
#include <WiFiS3.h>
#include <EEPROM.h>
#include <Adafruit_GFX.h>
#include <MCUFRIEND_kbv.h>
#include "config.h"

MCUFRIEND_kbv tft;
WiFiServer serwer(80);
WiFiUDP udp;

// Sieć z internetem zapisana z telefonu (EEPROM). Brak albo nie łączy się → własna sieć WIFI_SSID.
struct Siec { uint8_t znak; char ssid[33]; char haslo[64]; } siec;
const uint8_t ZNAK_SIECI = 0x5A;
bool trybKlient = false;   // true = UNO w cudzej sieci (z internetem), false = własna sieć
char adres[16] = "192.168.4.1";

// ----------------------------- DANE --------------------------------
struct Sala {
  float temp = 22.0;    // °C
  int wilg = 45;        // %
  int gwar = 40;        // % (0 cisza ... 100 chaos)
  int ruch = 40;        // % aktywności (0 bezruch ... 100 chaos)
  int okno = 0, grzanie = 0, wentylator = 0;
} sala;

unsigned long zmiana = 0;        // millis() ostatniej zmiany z telefonu (0 = jeszcze nie było)
unsigned long kontakt = 0;       // millis() ostatniego zapytania telefonu (strona pyta co 10 s)
const unsigned long TELEFON_MS = 15000;
unsigned long zmian = 0, pytaniaWykonawcy = 0;
bool przerysuj = true;

// ----------------------------- EKRAN -------------------------------
const uint16_t TLO = TFT_BLACK;

void tekst(int x, int y, const char *s, uint16_t kolor, uint8_t rozmiar = 2) {
  tft.setTextSize(rozmiar);
  tft.setTextColor(kolor, TLO);
  tft.setCursor(x, y);
  tft.print(s);
}

// Kolor i opis strefy: poniżej / złoty środek / powyżej
uint16_t kolorStrefy(float v, float lo, float hi) { return v < lo ? TFT_CYAN : v > hi ? TFT_RED : TFT_GREEN; }

void pasek(int y, float v, float min, float max, float lo, float hi) {
  const int X = 150, W = 160, H = 10;
  tft.fillRect(X, y, W, H, TFT_DARKGREY);
  int xlo = X + (int)((lo - min) / (max - min) * W), xhi = X + (int)((hi - min) / (max - min) * W);
  tft.drawRect(xlo, y - 2, xhi - xlo, H + 4, TFT_WHITE);           // złoty środek
  int dl = constrain((int)((v - min) / (max - min) * W), 2, W);
  tft.fillRect(X, y + 2, dl, H - 4, kolorStrefy(v, lo, hi));
}

void wiersz(int y, const char *nazwa, const char *wartosc, float v, float min, float max, float lo, float hi) {
  char s[24];
  snprintf(s, sizeof(s), "%-5s%6s", nazwa, wartosc);
  tekst(0, y, s, kolorStrefy(v, lo, hi));
  pasek(y + 3, v, min, max, lo, hi);
}

// Piny nakładki TFT jako zwykłe wyjścia (D2–D9 dane, A0 RD, A1 WR, A2 RS, A3 CS, A4 RST).
// Moduł Wi-Fi potrafi przestawić funkcję pinów: bez tego ekran rysuje się tylko przy starcie.
void przygotujPiny() {
  for (int i = 2; i <= 9; i++) pinMode(i, OUTPUT);
  for (int i = A0; i <= A4; i++) pinMode(i, OUTPUT);
  digitalWrite(A0, HIGH);   // RD nieaktywne
  digitalWrite(A1, HIGH);   // WR nieaktywne
  digitalWrite(A3, HIGH);   // CS nieaktywne
  digitalWrite(A4, HIGH);   // RST nieaktywny
}

// Nagłówek: czy telefon jest połączony (pyta co 10 s) i kiedy była ostatnia zmiana
void odswiezNaglowek() {
  char s[24];
  przygotujPiny();
  bool polaczony = kontakt && millis() - kontakt < TELEFON_MS;
  tft.setTextSize(1);
  tft.setTextColor(polaczony ? TFT_GREEN : kontakt ? TFT_YELLOW : TFT_LIGHTGREY, TFT_NAVY);
  tft.setCursor(200, 4);
  if (polaczony) snprintf(s, sizeof(s), "siec OK           ");
  else if (kontakt) snprintf(s, sizeof(s), "telefon: brak %3lus", (millis() - kontakt) / 1000);
  else snprintf(s, sizeof(s), "czekam na telefon ");
  tft.print(s);
  tft.setTextColor(TFT_LIGHTGREY, TFT_NAVY);
  tft.setCursor(200, 15);
  if (zmiana) snprintf(s, sizeof(s), "zmiana %4lus temu ", (millis() - zmiana) / 1000);
  else snprintf(s, sizeof(s), "jeszcze bez zmian ");
  tft.print(s);
}

void odswiezEkran() {
  char s[40], w[12];
  przygotujPiny();
  if (przerysuj) {
    tft.fillScreen(TLO);
    tft.fillRect(0, 0, 320, 26, TFT_NAVY);
    tft.setTextSize(2);
    tft.setTextColor(TFT_WHITE, TFT_NAVY);
    tft.setCursor(6, 5);
    tft.print("Rownowaga Klasy");
    przerysuj = false;
  }
  odswiezNaglowek();

  dtostrf(sala.temp, 5, 1, w); strcat(w, "C");
  wiersz(36, "Temp", w, sala.temp, 15, 30, 20, 24);
  snprintf(w, sizeof(w), "%d%%", sala.wilg);
  wiersz(64, "Wilg", w, sala.wilg, 0, 100, 40, 60);
  snprintf(w, sizeof(w), "%d%%", sala.gwar);
  wiersz(92, "Gwar", w, sala.gwar, 0, 100, 20, 70);
  snprintf(w, sizeof(w), "%d%%", sala.ruch);
  wiersz(120, "Ruch", w, sala.ruch, 0, 100, 10, 70);

  snprintf(s, sizeof(s), "Okno:       %-9s", sala.okno ? "OTWARTE" : "zamkniete");
  tekst(0, 156, s, sala.okno ? TFT_YELLOW : TFT_WHITE);
  snprintf(s, sizeof(s), "Grzanie:    %-9s", sala.grzanie ? "WLACZONE" : "wylaczone");
  tekst(0, 180, s, sala.grzanie ? TFT_ORANGE : TFT_WHITE);
  snprintf(s, sizeof(s), "Wentylator: %-9s", sala.wentylator ? "WLACZONY" : "wylaczony");
  tekst(0, 204, s, sala.wentylator ? TFT_CYAN : TFT_WHITE);

  char st[60];
  if (trybKlient) snprintf(st, sizeof(st), "Wi-Fi %s  ->  http://%s          ", siec.ssid, adres);
  else snprintf(st, sizeof(st), "Wi-Fi %s  haslo %s  ->  http://%s   ", WIFI_SSID, WIFI_PASS, adres);
  tekst(0, 228, st, TFT_LIGHTGREY, 1);
}

// ----------------------------- STRONA ------------------------------
const char STRONA[] = R"HTML(<!doctype html><html lang="pl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Rownowaga Klasy</title>
<style>body{font-family:system-ui,sans-serif;margin:0;background:#14418f;color:#fff}
main{max-width:420px;margin:auto;padding:16px}h1{font-size:22px;margin:4px 0 2px}
p{margin:0 0 14px;opacity:.8;font-size:14px}label{display:flex;justify-content:space-between;
align-items:center;background:#fff;color:#111;border-radius:12px;padding:10px 14px;margin:8px 0;font-size:17px}
input,select{font-size:17px;width:110px;padding:6px;border:1px solid #ccc;border-radius:8px;text-align:right}
button{width:100%;margin-top:12px;padding:14px;font-size:18px;font-weight:600;border:0;border-radius:12px;
background:#e5a50f;color:#111}#ok{text-align:center;margin-top:10px;font-size:14px;min-height:18px}
#cz{background:#fff;margin-top:18px}#czi{font-size:14px;opacity:.9;margin-top:8px;line-height:1.4}
.mier{display:flex;gap:8px;margin-top:8px}.mier div{flex:1;background:#0e3375;border-radius:10px;padding:8px;text-align:center}
.mier b{display:block;font-size:24px}</style></head>
<body><main><h1>Rownowaga Klasy</h1><p id="info">Zmiany od razu trafiaja na ekran UNO. Stan odswiezany co 10 s.</p>
<form id="f">
<label>Temperatura [&deg;C]<input name="t" type="number" step="0.1" min="-20" max="50" inputmode="decimal"></label>
<label>Wilgotnosc [%]<input name="h" type="number" min="0" max="100"></label>
<label>Gwar [%]<input name="g" type="number" min="0" max="100"></label>
<label>Ruch [%]<input name="r" type="number" min="0" max="100"></label>
<label>Okno<select name="o"><option value="0">zamkniete</option><option value="1">otwarte</option></select></label>
<label>Grzanie<select name="gr"><option value="0">wylaczone</option><option value="1">wlaczone</option></select></label>
<label>Wentylator<select name="w"><option value="0">wylaczony</option><option value="1">wlaczony</option></select></label>
<button>Wyslij do UNO</button><div id="ok"></div></form>
<button id="cz" type="button">Mikrofon i ruch telefonu: WLACZ</button>
<div class="mier"><div>Gwar<b id="mg">-</b></div><div>Ruch<b id="mr">-</b></div></div>
<div id="czi">Telefon mierzy glosnosc (mikrofon) i ruch (zyroskop) i co sekunde wysyla je do UNO jako Gwar i Ruch.</div>
<h1 style="margin-top:26px">Siec z internetem</h1><p>UNO polaczy sie z ta siecia (np. hotspot telefonu). Wtedy komputer w tej samej sieci ma internet i dane z UNO. Nowy adres strony pokaze ekran UNO.</p>
<form id="sf"><label>Nazwa sieci<input name="s" style="width:170px;text-align:left"></label>
<label>Haslo<input name="p" type="password" style="width:170px;text-align:left"></label>
<button>Polacz UNO z ta siecia</button><button type="button" id="wl" style="background:#fff">Wroc do sieci UNO (RownowagaKlasy)</button></form></main>
<script>
const f=document.getElementById('f'),ok=document.getElementById('ok');let edytuje=false;
f.addEventListener('input',()=>edytuje=true);
function pokaz(s){if(edytuje)return;for(const k in s){const e=f.elements[k];if(e)e.value=s[k];}}
let polaczono=false;
async function stan(){try{const r=await fetch('/stan',{cache:'no-store'});pokaz(await r.json());
ok.textContent='stan z UNO: '+new Date().toLocaleTimeString();if(!polaczono){polaczono=true;wlacz();}}catch(e){ok.textContent='brak polaczenia z UNO';}}
f.addEventListener('submit',async e=>{e.preventDefault();const q=new URLSearchParams(new FormData(f));
try{const r=await fetch('/ustaw?'+q,{cache:'no-store'});edytuje=false;pokaz(await r.json());
ok.textContent='wyslano '+new Date().toLocaleTimeString();}catch(e){ok.textContent='nie udalo sie wyslac';}});
f.querySelectorAll('select').forEach(s=>s.addEventListener('change',()=>f.requestSubmit()));
stan();setInterval(stan,10000);
const sf=document.getElementById('sf');
function siec(q){fetch('/siec?'+q).catch(()=>{});ok.textContent='UNO sie restartuje. Polacz telefon z ta sama siecia i otworz adres z ekranu UNO.';}
sf.onsubmit=e=>{e.preventDefault();if(!sf.elements.s.value)return;siec(new URLSearchParams(new FormData(sf)).toString());};
document.getElementById('wl').onclick=()=>siec('s=');
const cz=document.getElementById('cz'),czi=document.getElementById('czi'),mg=document.getElementById('mg'),mr=document.getElementById('mr');
let wlaczone=false,an=null,buf=null,ac=null,strumien=null,glos=0,ruch=0,chwila=0,n=0,wysyla=false,petla=null;
function naRuch(e){const r=e.rotationRate||{},a=e.acceleration||{};
const obrot=Math.abs(r.alpha||0)+Math.abs(r.beta||0)+Math.abs(r.gamma||0);
const przysp=Math.hypot(a.x||0,a.y||0,a.z||0);
chwila=Math.max(chwila,Math.min(100,Math.max(obrot/3,przysp*12)));}
function krok(){if(an){an.getFloatTimeDomainData(buf);let s=0;for(let i=0;i<buf.length;i++)s+=buf[i]*buf[i];
const db=20*Math.log10(Math.sqrt(s/buf.length)+1e-9);glos=glos*0.7+Math.min(100,Math.max(0,(db+60)*2))*0.3;}
ruch=Math.max(chwila,ruch*0.9);chwila=0;mg.textContent=an?Math.round(glos)+'%':'-';mr.textContent=Math.round(ruch)+'%';
if(++n%5==0&&!wysyla){wysyla=true;const g=Math.round(glos),r=Math.round(ruch);
if(an)f.elements.g.value=g;f.elements.r.value=r;
fetch('/ustaw?'+(an?'g='+g+'&':'')+'r='+r+'&c=1',{cache:'no-store'}).then(()=>ok.textContent='czujniki wyslane '+new Date().toLocaleTimeString())
.catch(()=>ok.textContent='brak polaczenia z UNO').finally(()=>wysyla=false);}}
function wylacz(){wlaczone=false;clearInterval(petla);window.removeEventListener('devicemotion',naRuch);
if(strumien)strumien.getTracks().forEach(t=>t.stop());if(ac)ac.close();an=null;cz.textContent='Mikrofon i ruch telefonu: WLACZ';}
cz.onclick=()=>wlaczone?wylacz():wlacz();
// Chrome może wstrzymać dźwięk do pierwszego dotknięcia strony – wtedy odblokowujemy przy dowolnym dotyku
function odblokuj(){if(ac&&ac.state==='suspended')ac.resume().then(()=>czi.textContent='Mikrofon i ruch dzialaja. Wysylka co 1 s.');}
['pointerdown','touchstart','keydown'].forEach(t=>document.addEventListener(t,odblokuj,{passive:true}));
async function wlacz(){if(wlaczone)return;
if(!window.isSecureContext){czi.innerHTML='Chrome pozwala na mikrofon i czujniki tylko przez https. Na pokaz: w Chrome wpisz <b>chrome://flags</b>, wyszukaj <b>Insecure origins treated as secure</b>, wpisz <b>http://192.168.4.1</b>, ustaw Enabled i kliknij Relaunch. Potem wroc tutaj.';return;}
let info='';
try{strumien=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:false,autoGainControl:false}});
ac=new AudioContext();an=ac.createAnalyser();an.fftSize=1024;ac.createMediaStreamSource(strumien).connect(an);buf=new Float32Array(an.fftSize);
}catch(e){info+='Mikrofon niedostepny ('+e.name+'). ';}
if(typeof DeviceMotionEvent!=='undefined'&&DeviceMotionEvent.requestPermission){try{await DeviceMotionEvent.requestPermission();}catch(e){}}
window.addEventListener('devicemotion',naRuch);
wlaczone=true;cz.textContent='Mikrofon i ruch telefonu: WYLACZ';petla=setInterval(krok,200);
czi.textContent=info+'Mow albo klaszcz: rosnie Gwar. Ruszaj telefonem: rosnie Ruch. Wysylka co 1 s.';
if(ac){try{await ac.resume();}catch(e){}if(ac.state==='suspended')czi.textContent=info+'Dotknij ekranu, aby wlaczyc mikrofon (ruch juz dziala).';}}
</script></body></html>)HTML";

void stanJson(char *buf, size_t n) {
  char t[10];
  dtostrf(sala.temp, 1, 1, t);
  snprintf(buf, n, "{\"t\":%s,\"h\":%d,\"g\":%d,\"r\":%d,\"o\":%d,\"gr\":%d,\"w\":%d,\"zmian\":%lu}",
           t, sala.wilg, sala.gwar, sala.ruch, sala.okno, sala.grzanie, sala.wentylator, zmian);
}

// Wartość parametru z "?t=22.5&h=40..."; false, gdy go nie ma
bool parametr(const char *zapytanie, const char *nazwa, char *out, size_t n) {
  size_t dl = strlen(nazwa);
  for (const char *p = zapytanie; p && *p;) {
    if (strncmp(p, nazwa, dl) == 0 && p[dl] == '=') {
      p += dl + 1;
      size_t i = 0;
      while (*p && *p != '&' && *p != ' ' && i < n - 1) out[i++] = (*p == ',') ? '.' : *p, p++;
      out[i] = 0;
      return i > 0;
    }
    p = strchr(p, '&');
    if (p) p++;
  }
  return false;
}

char kolejkaR[64] = "";          // ręczne zmiany (linie R) od ostatniego GET /linie
unsigned long recznie = 0;       // millis() ręcznej zmiany z telefonu – wtedy chwilę ignorujemy K z serwera
unsigned long serwerAt = 0;      // millis() ostatniej linii K z serwera (most USB na komputerze)

void ustaw(const char *zapytanie) {
  char v[12];
  int o0 = sala.okno, g0 = sala.grzanie, w0 = sala.wentylator;
  if (parametr(zapytanie, "t", v, sizeof(v)))  sala.temp = constrain(atof(v), -20.0f, 50.0f);
  if (parametr(zapytanie, "h", v, sizeof(v)))  sala.wilg = constrain(atoi(v), 0, 100);
  if (parametr(zapytanie, "g", v, sizeof(v)))  sala.gwar = constrain(atoi(v), 0, 100);
  if (parametr(zapytanie, "r", v, sizeof(v)))  sala.ruch = constrain(atoi(v), 0, 100);
  if (parametr(zapytanie, "o", v, sizeof(v)))  sala.okno = atoi(v) ? 1 : 0;
  if (parametr(zapytanie, "gr", v, sizeof(v))) sala.grzanie = atoi(v) ? 1 : 0;
  if (parametr(zapytanie, "w", v, sizeof(v)))  sala.wentylator = atoi(v) ? 1 : 0;
  if (sala.okno) sala.grzanie = 0;               // nigdy nie grzejemy przy otwartym oknie
  if (sala.okno != o0 || sala.grzanie != g0 || sala.wentylator != w0) {
    recznie = millis();                          // most wyśle to do panelu jako sterowanie ręczne
    Serial.print("R,"); Serial.print(sala.okno); Serial.print(',');
    Serial.print(sala.grzanie); Serial.print(','); Serial.println(sala.wentylator);
    char r[16];
    snprintf(r, sizeof(r), "R,%d,%d,%d\n", sala.okno, sala.grzanie, sala.wentylator);
    if (strlen(kolejkaR) + strlen(r) < sizeof(kolejkaR)) strcat(kolejkaR, r);
  }
  zmiana = millis();
  zmian++;
  if (!parametr(zapytanie, "c", v, sizeof(v))) { Serial.print("Zmiana z telefonu: "); Serial.println(zapytanie); }
  odswiezEkran();
}

// %XX i + z adresu strony (nazwa sieci i hasło mogą mieć spacje i znaki specjalne)
void dekoduj(char *s) {
  char *w = s;
  for (char *r = s; *r; r++) {
    if (*r == '+') *w++ = ' ';
    else if (*r == '%' && isxdigit(r[1]) && isxdigit(r[2])) { char h[3] = {r[1], r[2], 0}; *w++ = (char)strtol(h, nullptr, 16); r += 2; }
    else *w++ = *r;
  }
  *w = 0;
}

// Polecenie z panelu (USB albo sieć): grzanie, okno, wentylator
void polecenie(int g, int o, int w) {
  serwerAt = millis();
  if (millis() - recznie < 8000) return;        // świeża zmiana z telefonu jeszcze nie dotarła do serwera
  g = g ? 1 : 0; o = o ? 1 : 0; w = w ? 1 : 0;
  if (g != sala.grzanie || o != sala.okno || w != sala.wentylator) {
    sala.grzanie = g; sala.okno = o; sala.wentylator = w;
    Serial.println("Zmiana z panelu");
    odswiezEkran();
  }
}

// Linie dla mostu przez sieć (GET /linie): aktualny stan sali
void linieT(char *out, size_t n) {
  snprintf(out, n, "T,%d,%d,%d,%d", (int)lround(sala.temp * 10), sala.wilg, sala.gwar, sala.ruch);
}

void wyslij(WiFiClient &c, const char *typ, const char *tresc) {
  c.print("HTTP/1.1 200 OK\r\nContent-Type: ");
  c.print(typ);
  c.print("\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: ");
  c.print(strlen(tresc));
  c.print("\r\n\r\n");
  c.print(tresc);
}

void obsluzTelefon() {
  WiFiClient c = serwer.available();
  if (!c) return;
  char linia[340];
  int len = 0;
  unsigned long start = millis();
  bool pierwsza = true, pusta = true;
  while (c.connected() && millis() - start < 1500) {
    if (!c.available()) continue;
    char ch = c.read();
    if (ch == '\r') continue;
    if (ch == '\n') {
      if (pierwsza) { linia[len] = 0; pierwsza = false; }
      else if (pusta) break;                     // koniec nagłówków
      pusta = true;
      continue;
    }
    pusta = false;
    if (pierwsza && len < (int)sizeof(linia) - 1) linia[len++] = ch;
  }
  if (pierwsza) linia[len] = 0;
  if (strncmp(linia, "GET /", 5) == 0) {
    bool nowy = !kontakt || millis() - kontakt >= TELEFON_MS;
    kontakt = millis();
    if (nowy) odswiezNaglowek();                 // od razu „telefon polaczony”
  }

  char json[160];
  if (strncmp(linia, "GET /ustaw?", 11) == 0) {
    ustaw(linia + 11);
    stanJson(json, sizeof(json));
    wyslij(c, "application/json", json);
  } else if (strncmp(linia, "GET /stan", 9) == 0) {
    stanJson(json, sizeof(json));
    wyslij(c, "application/json", json);
  } else if (strncmp(linia, "GET /linie", 10) == 0) {
    char t[100], tl[32];
    linieT(tl, sizeof(tl));
    snprintf(t, sizeof(t), "%s%s\n", kolejkaR, tl);
    kolejkaR[0] = 0;
    wyslij(c, "text/plain", t);
  } else if (strncmp(linia, "GET /k?", 7) == 0) {
    char g[4] = "0", o[4] = "0", w[4] = "0";
    parametr(linia + 7, "g", g, sizeof(g)); parametr(linia + 7, "o", o, sizeof(o)); parametr(linia + 7, "w", w, sizeof(w));
    polecenie(atoi(g), atoi(o), atoi(w));
    wyslij(c, "text/plain", "OK\n");
  } else if (strncmp(linia, "GET /siec?", 10) == 0) {
    Siec nowa = {ZNAK_SIECI, "", ""};
    char *sp = strchr(linia + 10, ' ');
    if (sp) *sp = 0;
    char tmp[200];
    if (parametr(linia + 10, "s", tmp, sizeof(tmp))) { dekoduj(tmp); strncpy(nowa.ssid, tmp, sizeof(nowa.ssid) - 1); }
    if (parametr(linia + 10, "p", tmp, sizeof(tmp))) { dekoduj(tmp); strncpy(nowa.haslo, tmp, sizeof(nowa.haslo) - 1); }
    if (!nowa.ssid[0]) nowa.znak = 0;            // pusta nazwa = wróć do własnej sieci
    EEPROM.put(0, nowa);
    wyslij(c, "text/plain", "OK, restart\n");
    delay(50); c.stop(); delay(300);
    NVIC_SystemReset();
  } else if (strncmp(linia, "GET / ", 6) == 0 || strncmp(linia, "GET /?", 6) == 0) {
    wyslij(c, "text/html; charset=utf-8", STRONA);
  } else {
    c.print("HTTP/1.1 404 Not Found\r\nConnection: close\r\nContent-Length: 0\r\n\r\n");
  }
  delay(2);
  c.stop();
}

// Wykonawca ESP8266 pyta "E" – odpowiadamy tym, co ustawił telefon
void obsluzWykonawce() {
  int n = udp.parsePacket();
  if (n <= 0) return;
  char buf[32];
  int len = udp.read(buf, sizeof(buf) - 1);
  if (len <= 0) return;
  buf[len] = 0;
  if (buf[0] != 'E') return;
  char odp[24];
  snprintf(odp, sizeof(odp), "K,%d,%d,%d,0", sala.grzanie, sala.okno, sala.wentylator);
  udp.beginPacket(udp.remoteIP(), udp.remotePort());
  udp.print(odp);
  udp.endPacket();
  pytaniaWykonawcy++;
}

// ===================================================================
void setup() {
  Serial.begin(115200);
  // najpierw Wi-Fi, potem ekran: start modułu radiowego nie rozstroi już pinów nakładki
  bool wifiOk = false;
  EEPROM.get(0, siec);
  if (siec.znak == ZNAK_SIECI && siec.ssid[0]) {
    siec.ssid[32] = 0; siec.haslo[63] = 0;
    Serial.print("Lacze z siecia "); Serial.println(siec.ssid);
    for (int proba = 0; proba < 2 && !wifiOk; proba++) {
      WiFi.begin(siec.ssid, siec.haslo);
      for (int i = 0; i < 20 && WiFi.status() != WL_CONNECTED; i++) delay(500);
      wifiOk = WiFi.status() == WL_CONNECTED;
    }
    if (wifiOk) {
      for (int i = 0; i < 20 && WiFi.localIP() == IPAddress(0, 0, 0, 0); i++) delay(250);  // czekamy na DHCP
      trybKlient = true;
    } else {
      Serial.println("Nie polaczono - wlasna siec");
      WiFi.disconnect();
    }
  }
  if (!wifiOk) wifiOk = WiFi.beginAP(WIFI_SSID, WIFI_PASS) == WL_AP_LISTENING;
  delay(1000);
  IPAddress ip = WiFi.localIP();
  snprintf(adres, sizeof(adres), "%d.%d.%d.%d", ip[0], ip[1], ip[2], ip[3]);

  uint16_t id = tft.readID();
  if (id == 0xD3D3 || id == 0xFFFF || id == 0x0000) id = 0x9341;
  tft.begin(id);
  tft.setRotation(1);
  odswiezEkran();

  if (!wifiOk) {
    Serial.println("Nie udalo sie uruchomic sieci Wi-Fi");
    tekst(0, 228, "BLAD: nie ruszyla siec Wi-Fi                         ", TFT_RED, 1);
    while (true) delay(1000);
  }
  serwer.begin();
  udp.begin(UDP_PORT);
  Serial.print("Siec "); Serial.print(trybKlient ? siec.ssid : WIFI_SSID);
  Serial.print(", strona: http://"); Serial.println(adres);
}

// Polecenia z panelu przez USB (scripts/most.mjs): „K,<grzanie>,<okno>,<wentylator>,<przerwa>”
void odbierzUsb() {
  static char linia[32];
  static uint8_t n = 0;
  while (Serial.available()) {
    char c = Serial.read();
    if (c != '\n' && c != '\r') { if (n < sizeof(linia) - 1) linia[n++] = c; continue; }
    linia[n] = 0; n = 0;
    int g, o, w = 0;
    if (sscanf(linia, "K,%d,%d,%d", &g, &o, &w) < 2) continue;
    polecenie(g, o, w);
  }
}

void loop() {
  odbierzUsb();
  obsluzTelefon();
  obsluzWykonawce();
  static unsigned long tEkran = 0, tLog = 0, tNaglowek = 0;
  if (millis() - tNaglowek > 1000) { tNaglowek = millis(); odswiezNaglowek(); }
  if (millis() - tEkran > 10000) { tEkran = millis(); odswiezEkran(); }   // pełne odświeżenie co 10 s
  static unsigned long tStan = 0;
  if (millis() - tStan > 2000) {                 // stan sali dla panelu (most USB)
    tStan = millis();
    char t[32];
    linieT(t, sizeof(t));
    Serial.println(t);
  }
  if (millis() - tLog > 10000) {
    tLog = millis();
    Serial.print("[stan] zmian z telefonu="); Serial.print(zmian);
    Serial.print(" pytania wykonawcy="); Serial.println(pytaniaWykonawcy);
  }
}
