#!/usr/bin/env node
/**
 * MOST PŁYTKI → SERWER (bez zależności, Node 20+).
 *
 * Łączy sprzęt zespołu sprzętowego z backendem freeschool:
 *   stacja Nano 33 BLE → most ESP8266 → UNO R4 (ekran, sieć „RownowagaKlasy”, bez internetu)
 *   UNO R4 ──USB──► ten skrypt na laptopie ──HTTP──► POST /api/pomiary
 *   UNO R4 ◄──USB── „K,<grzanie>,<okno>,<wentylator>,<przerwa>” ◄── odpowiedź serwera
 *   wykonawca ESP8266 ──UDP „E”──► UNO R4 ──► „K,…” (UNO odpowiada tym, co przyszło z serwera)
 *
 * Tryby:
 *   --serial /dev/cu.usbmodemXXXX   UNO R4 na kablu USB (ekran wypisuje na USB każdą linię S/O)
 *   --wifi [ip]                     UNO R4 z firmware/uno_r4_telefon w tej samej sieci Wi-Fi
 *                                   (sieć UNO albo np. hotspot telefonu): GET /linie co 2 s, GET /k
 *   --udp                           laptop w sieci RownowagaKlasy: słucha UDP 4210 (linie S/O,
 *                                   pytania „E” wykonawcy) i wysyła „K,…” do UNO (--hub)
 *
 * Przykład:
 *   node scripts/most.mjs --serial /dev/cu.usbmodem1101 --key <klucz urządzenia z panelu>
 *   node scripts/most.mjs --udp --key <klucz> --url http://localhost:3000
 *   node scripts/most.mjs --list            # pokaż porty szeregowe
 */
import { execFileSync } from "node:child_process";
import dgram from "node:dgram";
import fs from "node:fs";
import process from "node:process";

const HELP = `Użycie: node scripts/most.mjs (--serial <port> | --wifi [ip UNO] | --udp) --key <klucz> [opcje]
  --wifi [ip]        UNO R4 z firmware/uno_r4_telefon w tej samej sieci Wi-Fi co komputer
                     (bez adresu: szuka płytki sam – rozgłoszenie UDP 4210)
  --url <adres>      serwer (domyślnie http://localhost:3000)
  --co <s>           co ile sekund pytać serwer / wysyłać pomiary (domyślnie 2)
  --baud <n>         prędkość portu USB (domyślnie 115200)
  --port <n>         port UDP (domyślnie 4210)
  --hub <ip>         adres UNO R4 w trybie UDP (domyślnie 192.168.4.1)
  --list             lista portów szeregowych
  Klucz można też podać w zmiennej FREESCHOOL_DEVICE_KEY.`;

function parseArgs(argv) {
  const a = { url: "http://localhost:3000", co: 2, baud: 115200, port: 4210, hub: "192.168.4.1" };
  for (let i = 0; i < argv.length; i++) {
    const k = argv[i];
    const next = () => argv[++i];
    if (k === "--serial") a.serial = next();
    else if (k === "--udp") a.udp = true;
    else if (k === "--wifi") {
      a.wifi = true;
      if (argv[i + 1] && !argv[i + 1].startsWith("--")) a.uno = next();
    }
    else if (k === "--key") a.key = next();
    else if (k === "--url") a.url = next();
    else if (k === "--co") a.co = Number(next());
    else if (k === "--baud") a.baud = Number(next());
    else if (k === "--port") a.port = Number(next());
    else if (k === "--hub") a.hub = next();
    else if (k === "--list") a.list = true;
    else if (k === "--help" || k === "-h") a.help = true;
    else throw new Error(`Nieznana opcja: ${k}`);
  }
  a.key ??= process.env.FREESCHOOL_DEVICE_KEY;
  return a;
}

const ts = () => new Date().toLocaleTimeString("pl-PL");
const log = (...m) => console.log(ts(), ...m);

// ---------------------------------------------------------------------------
// Zbieranie linii: ostatnia S + ostatnia O dla każdej opaski (z ostatnich 10 s)
// ---------------------------------------------------------------------------
const S_RE = /^S,-?\d+,-?\d+,-?\d+,-?\d+,-?\d+,[01](,[A-Za-z0-9_-]{0,15})?$/;
const O_RE = /^O,[1-9]\d*,-?\d+,\d+,\d+,\d+,\d+,\d+$/;
const T_RE = /^T,-?\d+,\d+,\d+,\d+$/; // UNO sterowane telefonem: stan sali
const R_RE = /^R,[01],[01],[01]$/; // UNO sterowane telefonem: ręczna zmiana
const FRESH_MS = 10_000;
const manual = []; // linie R do wysłania (każda raz)

let lastS = null;
const lastO = new Map();
let linesIn = 0;
let linesBad = 0;

function onLine(raw) {
  const line = raw.trim();
  if (!line) return;
  if (line.startsWith("R,")) {
    if (!R_RE.test(line)) return void linesBad++;
    manual.push(line);
    linesIn++;
    log(`Telefon zmienił sterowanie: ${line}`);
  } else if (line.startsWith("S,") || line.startsWith("T,")) {
    if (!(line.startsWith("S,") ? S_RE : T_RE).test(line)) return void linesBad++;
    lastS = { line, at: Date.now() };
    linesIn++;
  } else if (line.startsWith("O,")) {
    if (!O_RE.test(line)) return void linesBad++;
    lastO.set(line.split(",")[1], { line, at: Date.now() });
    linesIn++;
  }
}

function batch() {
  const now = Date.now();
  const out = [];
  if (lastS && now - lastS.at < FRESH_MS) out.push(lastS.line);
  out.push(...manual.splice(0));
  for (const [id, o] of lastO) {
    if (now - o.at < FRESH_MS) out.push(o.line);
    else lastO.delete(id);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Serwer
// ---------------------------------------------------------------------------
let lastK = null; // ostatnia linia K z serwera
let lastKAt = 0;

async function post(args, lines) {
  const res = await fetch(new URL("/api/pomiary", args.url), {
    method: "POST",
    headers: { "content-type": "text/plain", "x-device-key": args.key },
    body: `${lines.join("\n")}\n`,
    signal: AbortSignal.timeout(8000),
  });
  const text = (await res.text()).trim();
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
  if (!/^K,[01],[01]/.test(text)) throw new Error(`nieoczekiwana odpowiedź: ${text.slice(0, 80)}`);
  return text;
}

async function poll(args) {
  const res = await fetch(new URL("/api/wykonawca", args.url), {
    headers: { "x-device-key": args.key },
    signal: AbortSignal.timeout(8000),
  });
  const text = (await res.text()).trim();
  if (!res.ok || !text.startsWith("K,")) throw new Error(`HTTP ${res.status}: ${text.slice(0, 120)}`);
  return text;
}

function describeK(k) {
  const [, g, o, w, p] = k.split(",");
  return `grzanie ${g === "1" ? "WŁ" : "wył"} · okno ${o === "1" ? "OTWARTE" : "zamknięte"} · wentylator ${w === "1" ? "WŁ" : "wył"}${p === "1" ? " · PRZERWA" : ""}`;
}

// ---------------------------------------------------------------------------
// Port szeregowy bez bibliotek: stty + strumienie pliku urządzenia (macOS / Linux)
// ---------------------------------------------------------------------------
function listPorts() {
  const dev = fs.readdirSync("/dev");
  const ports = dev.filter((d) => /^(cu\.usb|ttyACM|ttyUSB)/.test(d)).map((d) => `/dev/${d}`);
  console.log(ports.length ? ports.join("\n") : "Brak portów USB – podłącz UNO R4 kablem z danymi.");
}

function openSerial(path, baud, onData) {
  const flag = process.platform === "darwin" ? "-f" : "-F";
  // najpierw otwieramy port: macOS przywraca domyślne ustawienia, gdy port nie jest nigdzie otwarty
  const fd = fs.openSync(path, fs.constants.O_RDWR | fs.constants.O_NOCTTY);
  execFileSync("stty", [flag, path, String(baud), "raw", "-echo", "-hupcl", "clocal"]);
  const input = fs.createReadStream(null, { fd, autoClose: false, highWaterMark: 256 });
  let buf = "";
  input.on("data", (chunk) => {
    buf += chunk.toString("latin1");
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      onData(buf.slice(0, i));
      buf = buf.slice(i + 1);
    }
    if (buf.length > 512) buf = ""; // śmieci bez końca linii
  });
  input.on("error", (err) => {
    log(`Port ${path}: ${err.message} – zamykam (uruchom ponownie po podłączeniu płytki)`);
    process.exit(2);
  });
  return {
    write: (text) => fs.write(fd, text, (err) => err && log("Zapis do portu:", err.message)),
  };
}

// ---------------------------------------------------------------------------
// Wi-Fi: UNO R4 z firmware/uno_r4_telefon – GET /linie (stan + ręczne zmiany), GET /k (polecenia)
// ---------------------------------------------------------------------------
/** Szuka UNO w sieci: wysyła „E” (pytanie wykonawcy) na rozgłoszenie i pod 192.168.4.1, UNO odpowiada „K,…” */
function findUno(port) {
  return new Promise((resolve) => {
    const sock = dgram.createSocket("udp4");
    const done = (ip) => {
      clearInterval(again);
      clearTimeout(stop);
      sock.close();
      resolve(ip);
    };
    sock.on("message", (msg, rinfo) => msg.toString().startsWith("K,") && done(rinfo.address));
    sock.on("error", () => done(null));
    const ask = () => {
      for (const ip of ["255.255.255.255", "192.168.4.1"]) sock.send("E", port, ip, () => {});
    };
    sock.bind(0, () => {
      sock.setBroadcast(true);
      ask();
    });
    const again = setInterval(ask, 1000);
    const stop = setTimeout(() => done(null), 5000);
  });
}

async function openWifi(args) {
  let uno = args.uno ?? null;
  let failures = 0;
  const get = async (path) => {
    const res = await fetch(`http://${uno}${path}`, { signal: AbortSignal.timeout(3000), cache: "no-store" });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.text();
  };
  const locate = async () => {
    while (!uno) {
      log("Szukam UNO w sieci Wi-Fi…");
      uno = await findUno(args.port);
      if (!uno) log("Nie znalazłem UNO – sprawdź, czy komputer jest w tej samej sieci co płytka (adres jest na ekranie UNO). Można podać go wprost: --wifi <ip>");
    }
    log(`UNO: http://${uno}`);
  };
  await locate();

  let polling = false;
  setInterval(async () => {
    if (polling) return;
    polling = true;
    try {
      for (const line of (await get("/linie")).split(/\r?\n/)) onLine(line);
      if (failures >= 3) log("UNO znów odpowiada");
      failures = 0;
    } catch (err) {
      failures++;
      if (failures === 3) log(`UNO nie odpowiada (${err.message})`);
      if (failures >= 5 && !args.uno) {
        uno = null; // adres mógł się zmienić (restart, inna sieć)
        await locate();
        failures = 0;
      }
    } finally {
      polling = false;
    }
  }, 2000);

  return (k) => {
    const [, g, o, w] = k.split(",");
    if (uno) get(`/k?g=${g}&o=${o}&w=${w ?? 0}`).catch(() => {});
  };
}

// ---------------------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) return console.log(HELP);
  if (args.list) return listPorts();
  if ([args.serial, args.udp, args.wifi].filter(Boolean).length !== 1)
    throw new Error(`Wybierz dokładnie jeden tryb: --serial <port>, --wifi albo --udp\n\n${HELP}`);
  if (!/^[0-9a-f]{64}$/i.test(args.key ?? "")) throw new Error("Podaj --key: 64-znakowy klucz urządzenia (panel → sala → Podłącz urządzenie)");
  if (!(args.co >= 1)) throw new Error("--co musi być ≥ 1 s");

  /** Wysyła K do płytki (USB albo UDP do UNO) */
  let sendK = () => {};
  /** Odpowiedź na pytanie „E” wykonawcy (tylko UDP) */
  let udp = null;

  if (args.wifi) {
    sendK = await openWifi(args);
  } else if (args.serial) {
    const port = openSerial(args.serial, args.baud, onLine);
    sendK = (k) => port.write(`${k}\n`);
    log(`USB ${args.serial} @ ${args.baud} → ${args.url}`);
  } else {
    udp = dgram.createSocket({ type: "udp4", reuseAddr: true });
    udp.on("message", (msg, rinfo) => {
      const text = msg.toString("latin1");
      if (text.trim() === "E") {
        // wykonawca pyta laptop bezpośrednio (gdy HUB_IP wskazuje na laptop)
        if (lastK) udp.send(lastK, rinfo.port, rinfo.address);
        return;
      }
      for (const line of text.split(/\r?\n/)) onLine(line);
    });
    udp.on("error", (err) => {
      log("UDP:", err.message);
      process.exit(2);
    });
    await new Promise((ok) => udp.bind(args.port, ok));
    udp.setBroadcast(true);
    sendK = (k) => udp.send(k, args.port, args.hub);
    log(`UDP :${args.port} (UNO ${args.hub}) → ${args.url}`);
  }

  let busy = false;
  let failures = 0;
  const tick = async () => {
    if (busy) return;
    busy = true;
    const lines = batch();
    try {
      const k = lines.length ? await post(args, lines) : await poll(args);
      if (k !== lastK) log(`Serwer: ${describeK(k)}  (${k})`);
      lastK = k;
      lastKAt = Date.now();
      if (failures) log("Połączenie z serwerem wróciło");
      failures = 0;
      if (lines.length) log(`↑ ${lines.join(" | ")}`);
    } catch (err) {
      failures++;
      if (failures === 1 || failures % 6 === 0) log(`Serwer nie odpowiada (${err.message}) – UNO po 15 s wróci do sterowania lokalnego`);
    } finally {
      busy = false;
    }
  };

  // Polecenia odświeżamy co --co sekund; K do płytki co 2 s (wykonawca wyłącza wszystko po 10 s ciszy)
  setInterval(tick, args.co * 1000);
  setInterval(() => {
    if (lastK && Date.now() - lastKAt < 15_000) sendK(lastK);
  }, 2000);
  setInterval(() => log(`linii S/O: ${linesIn}, odrzuconych: ${linesBad}, opasek: ${lastO.size}`), 60_000);
  tick();

  const stop = () => {
    log("Koniec");
    process.exit(0);
  };
  process.on("SIGINT", stop);
  process.on("SIGTERM", stop);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
