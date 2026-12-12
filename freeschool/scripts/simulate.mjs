#!/usr/bin/env node
/**
 * Symulator ESP32 dla „Równowagi w sali”.
 *
 *   npm run simulate -- --key <api_key> [--url http://localhost:3000] [--interval 3] [--scenario normal]
 *
 * Scenariusze: normal | stuffy | hot | cold | noisy | sunny
 *
 * Generuje płynnie dryfujące odczyty, wysyła je na /api/ingest i STOSUJE
 * komendy z odpowiedzi (okno, ogrzewanie, żaluzje) – widać pętlę sprzężenia.
 * Bez zależności (Node 18+).
 */

// ---------- argumenty -------------------------------------------------------

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const [k, inline] = a.slice(2).split("=");
    if (inline !== undefined) out[k] = inline;
    else if (argv[i + 1] && !argv[i + 1].startsWith("--")) out[k] = argv[++i];
    else out[k] = true;
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

if (args.help || args.h) {
  console.log(`Użycie: npm run simulate -- --key <api_key> [--url http://localhost:3000] [--interval 3] [--scenario normal|stuffy|hot|cold|noisy|sunny] [--count N]`);
  process.exit(0);
}

const KEY = args.key || process.env.SIM_KEY;
const URL_BASE = String(args.url || process.env.SIM_URL || "http://localhost:3000").replace(/\/$/, "");
const INTERVAL = Math.max(0.5, Number(args.interval || 3));
const SCENARIO = String(args.scenario || "normal");
const COUNT = args.count ? Number(args.count) : Infinity;

if (!KEY) {
  console.error("Podaj klucz urządzenia: npm run simulate -- --key <api_key>");
  console.error("Klucz znajdziesz w panelu (Ustawienia → Urządzenia) albo w SQL: select name, api_key from devices;");
  process.exit(1);
}

// ---------- scenariusze -----------------------------------------------------

const SCENARIOS = {
  normal: { temp: 21.5, hum: 45, co2: 650, noise: 48, sun: 700, people: 24, outside: 6, motion: 30 },
  stuffy: { temp: 23, hum: 55, co2: 1350, noise: 55, sun: 600, people: 31, outside: 6, motion: 15, co2Rate: 1.8 },
  hot: { temp: 26.5, hum: 50, co2: 800, noise: 52, sun: 1500, people: 26, outside: 24, motion: 25 },
  cold: { temp: 17.5, hum: 38, co2: 600, noise: 45, sun: 400, people: 20, outside: -2, motion: 25 },
  noisy: { temp: 22, hum: 46, co2: 750, noise: 78, sun: 700, people: 28, outside: 6, motion: 75 },
  sunny: { temp: 23, hum: 42, co2: 700, noise: 50, sun: 2600, people: 24, outside: 12, motion: 30 },
};

const sc = SCENARIOS[SCENARIO];
if (!sc) {
  console.error(`Nieznany scenariusz „${SCENARIO}”. Dostępne: ${Object.keys(SCENARIOS).join(", ")}`);
  process.exit(1);
}

// ---------- model sali ------------------------------------------------------

const gauss = () => {
  const u = 1 - Math.random();
  const v = Math.random();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const approach = (v, target, k) => v + (target - v) * k;
const round = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;

const room = {
  temperature: sc.temp,
  humidity: sc.hum,
  co2: sc.co2,
  noise_db: sc.noise,
  lux: 0,
  motion_level: sc.motion,
  distance_cm: 42,
  occupancy: sc.people,
  // elementy wykonawcze – sterowane przez serwer
  window_open: false,
  heating_on: false,
  blinds_pct: 0,
};

let tick = 0;

function step() {
  tick++;
  const people = room.occupancy;

  // Temperatura: ogrzewanie grzeje, otwarte okno wychładza w stronę temperatury zewnętrznej, ludzie grzeją
  let dT = people * 0.002 + gauss() * 0.03;
  if (room.heating_on) dT += 0.18;
  if (room.window_open) dT += (sc.outside - room.temperature) * 0.02;
  else dT += (sc.temp - room.temperature) * 0.01;
  room.temperature = clamp(room.temperature + dT, -10, 45);

  // CO₂: rośnie przy zamkniętym oknie (proporcjonalnie do liczby osób), spada przy otwartym
  if (room.window_open) room.co2 = approach(room.co2, 430, 0.12);
  else room.co2 += people * (sc.co2Rate ?? 1) * 0.9;
  room.co2 = clamp(room.co2 + gauss() * 8, 400, 5000);

  // Wilgotność: ludzie dokładają, okno (zimowe powietrze) osusza
  room.humidity = approach(room.humidity, room.window_open ? 35 : sc.hum + people * 0.1, 0.05);
  room.humidity = clamp(room.humidity + gauss() * 0.4, 5, 95);

  // Światło: słońce przez żaluzje + sztuczne oświetlenie
  const sun = sc.sun * (1 + 0.08 * Math.sin(tick / 15)) * (1 - (room.blinds_pct / 100) * 0.9);
  room.lux = clamp(approach(room.lux || sun + 200, sun + 200, 0.5) + gauss() * 15, 0, 100000);

  // Hałas i ruch
  room.noise_db = clamp(approach(room.noise_db, sc.noise, 0.2) + gauss() * 2.5, 25, 110);
  const breakTime = tick % 40 > 35; // co jakiś czas krótka „przerwa” z ruchem
  room.motion_level = clamp(approach(room.motion_level, breakTime ? 70 : sc.motion, 0.3) + gauss() * 4, 0, 100);

  // Postawa: wolny dryf odległości od ławki
  room.distance_cm = clamp(room.distance_cm + gauss() * 2 + (42 - room.distance_cm) * 0.05, 8, 95);

  // Zatłoczenie: czasem ktoś wejdzie/wyjdzie
  if (Math.random() < 0.08) room.occupancy = clamp(room.occupancy + (Math.random() < 0.5 ? -1 : 1), 0, 40);
}

function payload() {
  return {
    temperature: round(room.temperature, 1),
    humidity: round(room.humidity),
    co2: round(room.co2),
    noise_db: round(room.noise_db),
    lux: round(room.lux),
    motion_level: round(room.motion_level),
    distance_cm: round(room.distance_cm),
    occupancy: room.occupancy,
    window_open: room.window_open,
    heating_on: room.heating_on,
    blinds_pct: room.blinds_pct,
  };
}

// ---------- log -------------------------------------------------------------

const tty = process.stdout.isTTY;
const c = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const dim = (s) => c(2, s);
const bold = (s) => c(1, s);
const COLORS = { low: 36, ok: 33, high: 31 }; // niebieski / złoty / czerwony
const st = (status, s) => (status ? c(COLORS[status], s) : s);
const LED = { green: c(32, "● zielony"), yellow: c(33, "● żółty"), red: c(31, "● czerwony") };

function logLine(sent, res) {
  const s = res?.signals?.status ?? {};
  const time = new Date().toLocaleTimeString("pl-PL");
  const values = [
    st(s.temperature, `${sent.temperature.toFixed(1)}°C`),
    st(s.humidity, `${sent.humidity}%RH`),
    st(s.co2, `CO₂ ${sent.co2}`),
    st(s.noise_db, `${sent.noise_db}dB`),
    st(s.lux, `${sent.lux}lx`),
    st(s.motion_level, `ruch ${sent.motion_level}%`),
    st(s.distance_cm, `${sent.distance_cm}cm`),
    st(s.occupancy, `${sent.occupancy}os.`),
  ].join("  ");
  console.log(`${dim(time)}  ${bold("→")} ${values}`);

  if (!res) return;
  const a = res.actuators;
  const sig = res.signals;
  const parts = [
    `okno ${a.window_open ? bold("OTWARTE") : "zamknięte"}`,
    `grzanie ${a.heating_on ? bold("WŁ") : "wył"}`,
    `żaluzje ${a.blinds_pct}%`,
    `LED ${LED[sig.led] ?? sig.led}`,
    `równowaga ${sig.balance ?? "–"}%`,
  ];
  if (sig.break) parts.push(c(35, "PRZERWA!"));
  if (sig.posture && sig.posture !== "ok") parts.push(c(36, `postawa: ${sig.posture}`));
  if (sig.manual) parts.push(c(35, "tryb ręczny"));
  console.log(`          ${bold("←")} ${parts.join(dim("  ·  "))}`);
}

// ---------- pętla -----------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function send(body) {
  const res = await fetch(`${URL_BASE}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-device-key": KEY },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(json.error || `HTTP ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return json;
}

console.log(bold(`freeschool – symulator ESP32`));
console.log(dim(`URL: ${URL_BASE}/api/ingest · co ${INTERVAL} s · scenariusz: ${SCENARIO} · Ctrl+C kończy`));
console.log(dim(`Kolory: ${c(36, "skrajność low")} · ${c(33, "złoty środek")} · ${c(31, "skrajność high")}\n`));

let sent = 0;
let failures = 0;
process.on("SIGINT", () => {
  console.log(dim(`\nWysłano ${sent} odczytów. Do zobaczenia!`));
  process.exit(0);
});

while (sent < COUNT) {
  step();
  const body = payload();
  try {
    const res = await send(body);
    failures = 0;
    sent++;
    const prev = { window_open: room.window_open, heating_on: room.heating_on, blinds_pct: room.blinds_pct };
    // Pętla sprzężenia zwrotnego: stosujemy komendy z odpowiedzi
    Object.assign(room, res.actuators);
    logLine(body, res);
    for (const k of Object.keys(prev)) {
      if (prev[k] !== room[k]) console.log(c(33, `          ⚙ ${k}: ${prev[k]} → ${room[k]}`));
    }
  } catch (err) {
    failures++;
    logLine(body, null);
    console.error(c(31, `          ✖ ${err.message}`));
    if (err.status === 401) {
      console.error("Sprawdź klucz urządzenia (--key).");
      process.exit(1);
    }
    if (err.status === 503) {
      console.error("Serwer nie ma pełnej konfiguracji – uzupełnij .env.local i zrestartuj `npm run dev`.");
      process.exit(1);
    }
    if (failures >= 5) console.error(dim("          (serwer nie odpowiada – próbuję dalej)"));
  }
  if (sent < COUNT) await sleep(INTERVAL * 1000);
}
