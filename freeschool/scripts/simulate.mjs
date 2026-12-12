#!/usr/bin/env node
/**
 * Symulator Arduino Nano dla „Równowagi w sali”.
 *
 *   npm run simulate -- --key <api_key> [--url http://localhost:3000] [--interval 3] [--scenario normal]
 *
 * Scenariusze: normal | stuffy | hot | cold | noisy | sunny
 *
 * Cała szkoła naraz – kilka kluczy i scenariuszy po przecinku (scenariusze przypisywane po kolei):
 *   npm run simulate -- --key k1,k2,k3,k4,k5 --scenario normal,stuffy,hot,cold,sunny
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
  console.log(`Użycie: npm run simulate -- --key <api_key> [--url http://localhost:3000] [--interval 3] [--scenario normal|stuffy|hot|cold|noisy|sunny] [--count N]
Kilka sal naraz: --key k1,k2,k3 --scenario normal,stuffy,hot`);
  process.exit(0);
}

const KEYS = String(args.key || process.env.SIM_KEY || "")
  .split(",")
  .map((k) => k.trim())
  .filter(Boolean);
const URL_BASE = String(args.url || process.env.SIM_URL || "http://localhost:3000").replace(/\/$/, "");
const INTERVAL = Math.max(0.5, Number(args.interval || 3));
const SCENARIO_LIST = String(args.scenario || "normal")
  .split(",")
  .map((x) => x.trim())
  .filter(Boolean);
const COUNT = args.count ? Number(args.count) : Infinity;

if (!KEYS.length) {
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

for (const name of SCENARIO_LIST) {
  if (!SCENARIOS[name]) {
    console.error(`Nieznany scenariusz „${name}”. Dostępne: ${Object.keys(SCENARIOS).join(", ")}`);
    process.exit(1);
  }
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

function createRoom(key, scenario, label) {
  const sc = SCENARIOS[scenario];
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
    fan_on: false,
  };

  let tick = 0;

  function step() {
    tick++;
    const people = room.occupancy;

    // Temperatura: ogrzewanie grzeje, otwarte okno wychładza w stronę temperatury zewnętrznej, ludzie grzeją
    let dT = people * 0.002 + gauss() * 0.03;
    if (room.heating_on) dT += 0.18;
    if (room.fan_on) dT -= 0.05; // wentylator miesza powietrze i lekko chłodzi
    if (room.window_open) dT += (sc.outside - room.temperature) * 0.02;
    else dT += (sc.temp - room.temperature) * 0.01;
    room.temperature = clamp(room.temperature + dT, -10, 45);

    // CO₂: rośnie przy zamkniętym oknie (proporcjonalnie do liczby osób), spada przy otwartym
    if (room.window_open) room.co2 = approach(room.co2, 430, room.fan_on ? 0.2 : 0.12); // wentylator przyspiesza wymianę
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
      fan_on: room.fan_on,
    };
  }

  return { key, scenario, label, room, step, payload, sent: 0, failures: 0 };
}

// ---------- log -------------------------------------------------------------

const tty = process.stdout.isTTY;
const c = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : String(s));
const dim = (s) => c(2, s);
const bold = (s) => c(1, s);
const COLORS = { low: 36, ok: 33, high: 31 }; // niebieski / złoty / czerwony
const st = (status, s) => (status ? c(COLORS[status], s) : s);
const LED = { green: c(32, "● zielony"), yellow: c(33, "● żółty"), red: c(31, "● czerwony") };

function logLine(sim, sent, res) {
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
  const tag = SIMS.length > 1 ? `${c(33, sim.label.padEnd(10))} ` : "";
  console.log(`${dim(time)}  ${tag}${bold("→")} ${values}`);

  if (!res) return;
  const a = res.actuators;
  const sig = res.signals;
  const parts = [
    `okno ${a.window_open ? bold("OTWARTE") : "zamknięte"}`,
    `grzanie ${a.heating_on ? bold("WŁ") : "wył"}`,
    `żaluzje ${a.blinds_pct}%`,
    `wentylator ${a.fan_on ? bold("WŁ") : "wył"}`,
    `LED ${LED[sig.led] ?? sig.led}`,
    `równowaga ${sig.balance ?? "–"}%`,
  ];
  if (sig.break) parts.push(c(35, "PRZERWA!"));
  if (sig.posture && sig.posture !== "ok") parts.push(c(36, `postawa: ${sig.posture}`));
  if (sig.manual) parts.push(c(35, "tryb ręczny"));
  if (res.weather) parts.push(dim(`na zewnątrz ${res.weather.temperature}°C`));
  console.log(`          ${SIMS.length > 1 ? " ".repeat(11) : ""}${bold("←")} ${parts.join(dim("  ·  "))}`);
}

// ---------- pętla -----------------------------------------------------------

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function send(key, body) {
  const res = await fetch(`${URL_BASE}/api/ingest`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-device-key": key },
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

const SIMS = KEYS.map((key, i) => {
  const scenario = SCENARIO_LIST[i % SCENARIO_LIST.length];
  return createRoom(key, scenario, KEYS.length > 1 ? `sala ${i + 1}` : "sala");
});

console.log(bold(`freeschool – symulator Arduino Nano`));
console.log(
  dim(
    `URL: ${URL_BASE}/api/ingest · co ${INTERVAL} s · ${SIMS.map((x) => (SIMS.length > 1 ? `${x.label}: ${x.scenario}` : `scenariusz: ${x.scenario}`)).join(", ")} · Ctrl+C kończy`,
  ),
);
console.log(dim(`Kolory: ${c(36, "skrajność low")} · ${c(33, "złoty środek")} · ${c(31, "skrajność high")}\n`));

let rounds = 0;
process.on("SIGINT", () => {
  console.log(dim(`\nWysłano ${SIMS.reduce((n, x) => n + x.sent, 0)} odczytów. Do zobaczenia!`));
  process.exit(0);
});

async function tickRoom(sim) {
  sim.step();
  const body = sim.payload();
  const room = sim.room;
  try {
    const res = await send(sim.key, body);
    sim.failures = 0;
    sim.sent++;
    const prev = { window_open: room.window_open, heating_on: room.heating_on, blinds_pct: room.blinds_pct, fan_on: room.fan_on };
    // Pętla sprzężenia zwrotnego: stosujemy komendy z odpowiedzi
    Object.assign(room, res.actuators);
    logLine(sim, body, res);
    for (const k of Object.keys(prev)) {
      if (prev[k] !== room[k]) console.log(c(33, `          ⚙ ${sim.label}: ${k}: ${prev[k]} → ${room[k]}`));
    }
  } catch (err) {
    sim.failures++;
    logLine(sim, body, null);
    console.error(c(31, `          ✖ ${sim.label}: ${err.message}`));
    if (err.status === 401) {
      console.error(`Sprawdź klucz urządzenia (--key) dla ${sim.label}.`);
      process.exit(1);
    }
    if (err.status === 503) {
      console.error("Serwer nie ma pełnej konfiguracji – uzupełnij .env.local i zrestartuj `npm run dev`.");
      process.exit(1);
    }
    if (sim.failures >= 5) console.error(dim("          (serwer nie odpowiada – próbuję dalej)"));
  }
}

while (rounds < COUNT) {
  await Promise.all(SIMS.map(tickRoom));
  rounds++;
  if (rounds < COUNT) await sleep(INTERVAL * 1000);
}
