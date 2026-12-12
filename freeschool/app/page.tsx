import type { CSSProperties, ReactNode } from "react";
import { HowItWorks } from "./components/how-it-works";
import { RevealObserver } from "./components/reveal-observer";
import { Logo, nav } from "./components/brand";
import { SiteHeader } from "./components/site-header";
import {
  BreakCard,
  Chip,
  Co2Card,
  HumidityCard,
  IndexCard,
  LightCard,
  NoiseCard,
  OccupancyCard,
  PostureCard,
  Scale,
  TemperatureCard,
} from "./components/widgets";

type Weight = {
  title: string;
  body: string;
  sensor: string;
  reaction: string;
  card: ReactNode;
  scale: { lo?: string; hi: string; from: number; to: number; at: number; alert?: boolean };
};

const weights: Weight[] = [
  {
    title: "Temperatura.",
    body: "Komfort cieplny między zimnem a przegrzaniem.",
    sensor: "SHT31 / BME280",
    reaction: "okno, ogrzewanie",
    card: <TemperatureCard />,
    scale: { lo: "za zimno", hi: "za gorąco", from: 36, to: 64, at: 52 },
  },
  {
    title: "Wilgotność.",
    body: "Powietrze ani suche, ani ciężkie od wilgoci.",
    sensor: "SHT31 / BME280",
    reaction: "wskazówka",
    card: <HumidityCard />,
    scale: { lo: "za sucho", hi: "za wilgotno", from: 40, to: 60, at: 46 },
  },
  {
    title: "Jakość powietrza.",
    body: "Gdy CO₂ rośnie, okno otwiera się samo.",
    sensor: "SCD40 / SCD41",
    reaction: "okno",
    card: <Co2Card />,
    scale: { hi: "duszno", from: 0, to: 55, at: 38 },
  },
  {
    title: "Hałas.",
    body: "Spokojna praca, a przy przekroczeniu progu alert.",
    sensor: "INMP441",
    reaction: "statystyki, Slack",
    card: <NoiseCard />,
    scale: { hi: "za głośno", from: 0, to: 62, at: 74, alert: true },
  },
  {
    title: "Światło.",
    body: "Żaluzje przysłaniają ostre słońce i odblaski.",
    sensor: "BH1750 / fotorezystor",
    reaction: "serwo żaluzji",
    card: <LightCard />,
    scale: { lo: "za ciemno", hi: "ostre słońce", from: 34, to: 68, at: 58 },
  },
  {
    title: "Ruch i przerwy.",
    body: "Rytm praca–przerwa zamiast siedzenia bez końca.",
    sensor: "PIR i zegar",
    reaction: "sygnał przerwy",
    card: <BreakCard />,
    scale: { lo: "za długo bez ruchu", hi: "chaos", from: 38, to: 66, at: 42 },
  },
  {
    title: "Postawa przy ławce.",
    body: "Dobra odległość od blatu, bez garbienia się.",
    sensor: "HC-SR04",
    reaction: "dioda, wskazówka",
    card: <PostureCard />,
    scale: { lo: "garbienie się", hi: "odchylenie", from: 35, to: 65, at: 52 },
  },
  {
    title: "Zatłoczenie sali.",
    body: "Właściwa liczba osób, liczona w drzwiach.",
    sensor: "2 czujniki w drzwiach",
    reaction: "wskazówka, alert",
    card: <OccupancyCard />,
    scale: { lo: "pusto", hi: "tłok", from: 40, to: 85, at: 78 },
  },
];

const problems = [
  ["Duszno i gorąco.", "CO₂ i temperatura rosną z każdą minutą lekcji, a razem z nimi spada koncentracja."],
  ["Grzejnik przy otwartym oknie.", "Ogrzewanie pracuje, kiedy sala się wietrzy. Nikt tego nie widzi."],
  ["Reakcja po fakcie.", "Nauczyciel zauważa problem dopiero wtedy, gdy jest już źle."],
];

const facts = [
  ["Komendy w odpowiedzi.", "Bez MQTT i osobnego kanału. Działa za NAT-em w szkolnej sieci i na serverless."],
  ["Decyzje w backendzie.", "Jedna czysta funkcja decide(). ESP32 tylko mierzy i wykonuje polecenia."],
  ["Histereza.", "Osobne progi włączenia i wyłączenia dla okna i ogrzewania."],
  ["Ręczne sterowanie.", "Nauczyciel ma priorytet przez ustalony czas, potem wraca automat."],
];

const stack = [
  ["Sprzęt", "ESP32, serwa SG90, przekaźnik, LED WS2812, buzzer"],
  ["Firmware", "PlatformIO, Arduino, ArduinoJson, ESP32Servo"],
  ["Backend", "Next.js App Router, route handlers, zod"],
  ["Baza", "Supabase: Postgres, Realtime, RLS"],
  ["Frontend", "Next.js, Tailwind CSS, Recharts"],
  ["Integracje", "Slack Incoming Webhook, Vercel Cron"],
];

const roadmap = [
  ["Ranking sal", "Która sala w szkole najdłużej trzyma równowagę."],
  ["Korelacje", "CO₂ i hałas zestawione z planem lekcji i wynikami kartkówek."],
  ["Integracje", "MS Teams i dziennik elektroniczny."],
  ["Przerwy śródlekcyjne", "Automatyczne przypomnienia dla nauczycieli."],
];

function Lead({ strong, children }: { strong: string; children: ReactNode }) {
  return (
    <h2 data-reveal className="max-w-3xl text-3xl font-medium leading-[1.15] tracking-[-0.02em] md:text-[40px]">
      {strong} <span className="text-mute">{children}</span>
    </h2>
  );
}

function Button({ href, children, solid = false }: { href: string; children: ReactNode; solid?: boolean }) {
  return (
    <a
      href={href}
      className={`inline-flex h-9 items-center rounded-[10px] px-3.5 text-sm font-medium transition-colors ${
        solid ? "bg-ink text-white hover:bg-black" : "border border-line bg-white text-ink hover:bg-well"
      }`}
    >
      {children}
    </a>
  );
}

function Floating({
  label,
  value,
  className,
  order,
  children,
}: {
  label: string;
  value: string;
  className: string;
  order: number;
  children: ReactNode;
}) {
  return (
    <div
      className={`hero-card absolute hidden w-48 rounded-xl border border-line bg-white p-3.5 text-left shadow-[0_6px_24px_rgb(23_24_26/0.06)] transition-shadow hover:shadow-[0_10px_32px_rgb(23_24_26/0.1)] lg:block ${className}`}
      style={{ "--pd": `${500 + order * 140}ms`, "--fd": `${-order * 1.7}s` } as CSSProperties}
    >
      <div className="text-xs text-mute">{label}</div>
      <div className="mt-0.5 text-base font-semibold tracking-tight">{value}</div>
      <div className="mt-3">{children}</div>
    </div>
  );
}

function Bars({ values, tone }: { values: number[]; tone: string }) {
  return (
    <div className="flex h-10 items-end gap-1">
      {values.map((v, i) => (
        <div key={i} className={`flex-1 rounded-sm ${tone}`} style={{ height: `${v}%`, opacity: 0.45 + (i / values.length) * 0.55 }} />
      ))}
    </div>
  );
}

function Node({ title, sub, children }: { title: string; sub: string; children?: ReactNode }) {
  return (
    <div className="flex-1 rounded-xl border border-line bg-white p-4 shadow-[0_2px_8px_rgb(23_24_26/0.04)]">
      <div className="text-sm font-medium">{title}</div>
      <div className="mt-1 text-xs leading-snug text-mute">{sub}</div>
      {children && <div className="mt-3 flex flex-wrap gap-1.5">{children}</div>}
    </div>
  );
}

function Wire({ top, bottom }: { top: string; bottom?: string }) {
  return (
    <div className="flex shrink-0 flex-col items-center justify-center gap-1 py-1 text-center text-[11px] text-mute lg:w-36">
      <span>{top}</span>
      <span className="hidden w-full items-center lg:flex">
        <span className="h-px flex-1 bg-faint" />
        <span className="-ml-1 text-faint">›</span>
      </span>
      <span className="text-faint lg:hidden">↓</span>
      {bottom && <span className="text-accent">{bottom}</span>}
    </div>
  );
}

export default function Home() {
  return (
    <div id="top">
      <SiteHeader />

      <main className="mx-auto max-w-[1280px] border-x border-line">
        <section className="relative overflow-hidden px-6 py-24 text-center sm:py-36">
          <svg
            viewBox="0 0 1200 700"
            className="pointer-events-none absolute left-1/2 top-0 h-full w-[1200px] -translate-x-1/2"
            fill="none"
            aria-hidden
          >
            <defs>
              <linearGradient id="arc" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--color-accent-soft)" />
                <stop offset="0.55" stopColor="var(--color-line)" stopOpacity="0" />
              </linearGradient>
            </defs>
            {[260, 360, 470, 590].map((r, i) => (
              <circle key={r} cx="600" cy="430" r={r} stroke="url(#arc)" className="arc" style={{ animationDelay: `${i * 140}ms` }} />
            ))}
          </svg>

          <Floating label="Temperatura" value="21,4 °C" className="left-[5%] top-16" order={0}>
            <svg viewBox="0 0 160 40" className="w-full">
              <rect y="10" width="160" height="16" fill="var(--color-gold-pale)" />
              <polyline points="0,30 30,26 60,20 90,16 120,19 160,17" fill="none" stroke="var(--color-accent)" strokeWidth="2" />
            </svg>
          </Floating>
          <Floating label="CO₂" value="640 ppm" className="right-[5%] top-24" order={1}>
            <Bars values={[90, 78, 64, 52, 46, 40, 38, 36]} tone="bg-accent" />
          </Floating>
          <Floating label="Hałas" value="68 dB" className="bottom-14 left-[7%]" order={2}>
            <Bars values={[40, 48, 44, 58, 66, 80, 92, 100]} tone="bg-warn" />
          </Floating>
          <Floating label="Indeks równowagi" value="87,5%" className="bottom-20 right-[7%]" order={3}>
            <svg viewBox="0 0 160 40" className="w-full">
              <path d="M0,34 30,30 60,31 90,22 120,18 160,8 160,40 0,40Z" fill="var(--color-ok)" opacity="0.18" />
              <polyline points="0,34 30,30 60,31 90,22 120,18 160,8" fill="none" stroke="var(--color-ok)" strokeWidth="2" />
            </svg>
          </Floating>

          <div className="relative">
            <span className="rise inline-flex rounded-lg border border-line bg-white px-2.5 py-1 text-xs font-medium">
              Równowaga w sali
            </span>
            <h1 style={{ animationDelay: "90ms" }} className="rise mx-auto mt-6 max-w-2xl text-[42px] font-semibold leading-[1.05] tracking-[-0.03em] sm:text-6xl">
              Sala lekcyjna w złotym środku.
            </h1>
            <p style={{ animationDelay: "180ms" }} className="rise mx-auto mt-5 max-w-md text-lg leading-snug text-ink/80">
              Czujniki mierzą warunki w sali, a system sam przywraca równowagę: otwiera okno, przysłania żaluzje, ogłasza przerwę.
            </p>
            <div style={{ animationDelay: "270ms" }} className="rise mt-7 flex justify-center gap-2">
              <Button href="#wagi" solid>
                Poznaj wagi
              </Button>
              <Button href="#jak-dziala">Jak to działa</Button>
            </div>
          </div>
        </section>

        <section className="border-t border-line">
          <div className="bg-well px-6 py-3 text-center text-xs text-mute">Zbudowane na</div>
          <div className="grid grid-cols-2 gap-px border-t border-line bg-line sm:grid-cols-5">
            {["ESP32", "Next.js", "Supabase", "Slack", "Vercel"].map((name, i) => (
              <div
                key={name}
                className={`bg-white py-7 text-center text-lg font-semibold tracking-tight text-ink/85 ${i === 4 ? "col-span-2 sm:col-span-1" : ""}`}
              >
                <span data-reveal style={{ "--d": `${i * 70}ms` } as CSSProperties} className="block">
                  {name}
                </span>
              </div>
            ))}
          </div>
        </section>

        <section id="problem" className="border-t border-line">
          <div className="px-6 py-16 sm:px-14 sm:py-24">
            <Lead strong="Nikt tego nie mierzy.">
              W szkolnych salach bywa duszno, za gorąco, za głośno albo za ciemno. Cierpi na tym koncentracja i samopoczucie uczniów.
            </Lead>
          </div>
          <div className="grid gap-px border-t border-line bg-line md:grid-cols-3">
            {problems.map(([title, body], i) => (
              <div key={title} className="bg-white px-6 py-10 sm:px-9">
                <div data-reveal style={{ "--d": `${i * 90}ms` } as CSSProperties}>
                  <h3 className="text-lg font-medium">{title}</h3>
                  <p className="mt-1.5 leading-snug text-mute">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="wagi" className="border-t border-line">
          <div className="px-6 py-16 sm:px-14 sm:py-24">
            <Lead strong="Każdy parametr to waga.">
              Dwie skrajności, a między nimi złoty środek. System pilnuje ośmiu wag naraz i sprowadza je do jednej liczby.
            </Lead>
          </div>
          <div className="grid gap-px border-t border-line bg-line md:grid-cols-2 lg:grid-cols-3">
            {weights.map((w, i) => (
              <article key={w.title} className="cell bg-white p-6 sm:p-9">
                <div data-reveal style={{ "--d": `${(i % 3) * 90}ms` } as CSSProperties}>
                {w.card}
                <Scale {...w.scale} />
                <h3 className="mt-8 text-lg font-medium">{w.title}</h3>
                <p className="mt-1 leading-snug text-mute">{w.body}</p>
                <div className="mt-4 flex flex-wrap gap-1.5">
                  <Chip>{w.sensor}</Chip>
                  <Chip>→ {w.reaction}</Chip>
                </div>
                </div>
              </article>
            ))}
            <article className="cell bg-white p-6 sm:p-9 md:col-span-2 lg:col-span-1">
              <div data-reveal style={{ "--d": "180ms" } as CSSProperties}>
              <IndexCard />
              <h3 className="mt-8 text-lg font-medium">Indeks równowagi.</h3>
              <p className="mt-1 leading-snug text-mute">
                Odsetek wag w złotym środku. Jedna liczba, która mówi, jak się ma sala.
              </p>
              <div className="mt-4 flex flex-wrap gap-1.5">
                <Chip>dashboard na żywo</Chip>
                <Chip>raport dzienny</Chip>
              </div>
              </div>
            </article>
          </div>
        </section>

        <section id="jak-dziala" className="border-t border-line">
          <div data-reveal>
            <HowItWorks />
          </div>
        </section>

        <section id="architektura" className="border-t border-line">
          <div className="px-6 py-16 sm:px-14 sm:py-24">
            <Lead strong="Prosta architektura.">
              ESP32 pyta, backend odpowiada. Wszystko działa też z symulatorem, gdyby sprzęt zawiódł na scenie.
            </Lead>
          </div>
          <div className="border-t border-line bg-well p-6 sm:p-12">
            <div data-reveal className="flex flex-col gap-2 lg:flex-row lg:items-stretch">
              <Node title="ESP32" sub="czujniki, serwa, przekaźnik, LED" />
              <Wire top="POST /api/ingest" bottom="‹ komendy" />
              <Node title="Next.js API" sub="route handlers, decide()">
                <Chip>→ Slack: alerty, raporty</Chip>
                <Chip>← Vercel Cron: raport dzienny</Chip>
              </Node>
              <Wire top="odczyty, zdarzenia" />
              <Node title="Supabase Postgres" sub="readings, events, settings, room_state" />
              <Wire top="Realtime" />
              <Node title="Dashboard nauczyciela" sub="wagi na żywo, progi, sterowanie ręczne" />
            </div>
          </div>
          <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {facts.map(([title, body], i) => (
              <div key={title} className="bg-white px-6 py-9 sm:px-9">
                <div data-reveal style={{ "--d": `${i * 80}ms` } as CSSProperties}>
                  <h3 className="font-medium">{title}</h3>
                  <p className="mt-1.5 text-[15px] leading-snug text-mute">{body}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-3">
            {stack.map(([layer, tech]) => (
              <div key={layer} className="flex gap-4 bg-white px-6 py-5 text-sm sm:px-9">
                <span className="w-20 shrink-0 text-faint">{layer}</span>
                <span>{tech}</span>
              </div>
            ))}
          </div>
        </section>

        <section id="rozwoj" className="border-t border-line">
          <div className="px-6 py-16 sm:px-14 sm:py-24">
            <Lead strong="Co dalej.">Jedna sala to początek. Te pomysły czekają na kolejną iterację.</Lead>
          </div>
          <div className="grid gap-px border-t border-line bg-line sm:grid-cols-2 lg:grid-cols-4">
            {roadmap.map(([title, body], i) => (
              <div key={title} className="bg-white px-6 pb-14 pt-8 sm:px-9">
                <div data-reveal style={{ "--d": `${i * 80}ms` } as CSSProperties}>
                  <div className="font-mono text-xs text-faint">0{i + 1}</div>
                  <h3 className="mt-6 font-medium">{title}</h3>
                  <p className="mt-1.5 text-[15px] leading-snug text-mute">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </main>

      <section className="relative overflow-hidden bg-night px-6 py-28 text-center text-white">
        <div className="stripes absolute inset-0" />
        <div data-reveal className="relative">
          <h2 className="mx-auto max-w-xl text-4xl font-semibold leading-[1.1] tracking-[-0.02em] sm:text-5xl">
            Równowaga zaczyna się od pomiaru.
          </h2>
          <div className="mt-8 flex justify-center gap-2">
            <a href="#wagi" className="inline-flex h-9 items-center rounded-[10px] bg-white px-3.5 text-sm font-medium text-ink hover:bg-white/90">
              Poznaj wagi
            </a>
            <a href="#architektura" className="inline-flex h-9 items-center rounded-[10px] border border-white/20 px-3.5 text-sm font-medium hover:bg-white/10">
              Zobacz architekturę
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-white/10 bg-night px-6 py-10 text-sm text-white/50">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <Logo dark />
          <nav className="flex flex-wrap gap-x-6 gap-y-2">
            {nav.map(([label, id]) => (
              <a key={id} href={`#${id}`} className="hover:text-white">
                {label}
              </a>
            ))}
          </nav>
          <span>Projekt hackathonowy · 2026</span>
        </div>
      </footer>
      <RevealObserver />
    </div>
  );
}
