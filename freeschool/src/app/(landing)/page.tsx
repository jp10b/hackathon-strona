import type { CSSProperties, ReactNode } from "react";
import { Arrow, Logo, nav } from "./components/brand";
import { RevealObserver } from "./components/reveal-observer";
import { SiteHeader } from "./components/site-header";
import {
  BreakCard,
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
  card: ReactNode;
  scale?: { lo?: string; hi: string; from: number; to: number; at: number; alert?: boolean };
};

const weights: Weight[] = [
  { title: "Temperatura", body: "Komfort cieplny między zimnem a przegrzaniem.", card: <TemperatureCard />, scale: { lo: "za zimno", hi: "za gorąco", from: 36, to: 64, at: 52 } },
  { title: "Jakość powietrza", body: "Gdy CO₂ rośnie, okno otwiera się samo.", card: <Co2Card />, scale: { hi: "duszno", from: 0, to: 55, at: 38 } },
  { title: "Hałas", body: "Spokojna praca, a przy przekroczeniu progu alert na Slacku.", card: <NoiseCard />, scale: { hi: "za głośno", from: 0, to: 62, at: 74, alert: true } },
  { title: "Światło", body: "Żaluzje przysłaniają ostre słońce i odblaski.", card: <LightCard />, scale: { lo: "za ciemno", hi: "ostre słońce", from: 34, to: 68, at: 58 } },
  { title: "Wilgotność", body: "Powietrze ani suche, ani ciężkie od wilgoci.", card: <HumidityCard />, scale: { lo: "za sucho", hi: "za wilgotno", from: 40, to: 60, at: 46 } },
  { title: "Ruch i przerwy", body: "Rytm praca–przerwa zamiast siedzenia bez końca.", card: <BreakCard />, scale: { lo: "za długo bez ruchu", hi: "chaos", from: 38, to: 66, at: 42 } },
  { title: "Postawa przy ławce", body: "Dobra odległość od blatu, bez garbienia się.", card: <PostureCard />, scale: { lo: "garbienie się", hi: "odchylenie", from: 35, to: 65, at: 52 } },
  { title: "Zatłoczenie sali", body: "Właściwa liczba osób, liczona w drzwiach.", card: <OccupancyCard />, scale: { lo: "pusto", hi: "tłok", from: 40, to: 85, at: 78 } },
  { title: "Indeks równowagi", body: "Odsetek wag w złotym środku. Jedna liczba dla całej sali.", card: <IndexCard /> },
];

const problems = [
  ["Duszno", "CO₂ rośnie z każdą minutą lekcji, a razem z nim spada koncentracja."],
  ["Głośno", "Hałas męczy uczniów i nauczyciela, ale nikt nie wie, kiedy przekracza normę."],
  ["Grzeje na pusto", "Ogrzewanie pracuje przy otwartym oknie. Tego nikt nie widzi."],
  ["Po fakcie", "Nauczyciel zauważa problem dopiero wtedy, gdy jest już źle."],
];

const rows = [
  ["Temperatura", "21,4 °C", "20–23 °C", "w normie"],
  ["CO₂", "640 ppm", "≤ 1000 ppm", "w normie"],
  ["Hałas", "68 dB", "≤ 65 dB", "za głośno"],
  ["Światło", "820 lx", "300–1000 lx", "w normie"],
  ["Wilgotność", "46%", "40–60%", "w normie"],
];

const code = [
  ["export function ", "decide", "(reading, settings, state) {"],
  ["  const commands = { ...state };", "", ""],
  ["", "", ""],
  ["  // histereza: osobny próg otwarcia i zamknięcia", "", ""],
  ["  if (reading.co2 > settings.co2_max) commands.window = ", '"open"', ";"],
  ["  if (reading.co2 < settings.co2_max - settings.co2_hysteresis)", "", ""],
  ["    commands.window = ", '"closed"', ";"],
  ["", "", ""],
  ["  // nie grzejemy przy otwartym oknie", "", ""],
  ["  if (commands.window === ", '"open"', ") commands.heating = false;"],
  ["  return commands;", "", ""],
  ["}", "", ""],
];

const primary = "inline-flex h-12 items-center gap-2 rounded-lg bg-ink px-5 font-medium text-white transition-opacity hover:opacity-85";
const secondary = "inline-flex h-12 items-center rounded-lg border border-line bg-white px-5 font-medium shadow-[0_1px_2px_rgb(23_24_26/0.05)] transition-colors hover:border-faint";
const h2 = "text-[38px] font-medium leading-[1.08] tracking-[-0.03em] sm:text-5xl";
const frame = "overflow-hidden rounded-xl border border-line bg-white shadow-[0_1px_2px_rgb(23_24_26/0.04)]";

function Check() {
  return (
    <svg viewBox="0 0 16 16" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <circle cx="8" cy="8" r="6.2" />
      <path d="M5.4 8.2l1.8 1.8 3.4-3.8" />
    </svg>
  );
}

/** Makieta panelu: te same karty co niżej, obok dziennik zdarzeń. */
function ProductWindow() {
  return (
    <div className="relative mx-auto mt-16 max-w-[1150px] text-left">
      <div className="halftone pointer-events-none absolute -inset-x-28 -inset-y-20" aria-hidden />
      <div className="relative grid overflow-hidden rounded-2xl border border-line bg-white shadow-[0_30px_80px_-30px_rgb(23_24_26/0.25)] lg:grid-cols-[1fr_330px]">
        <div className="min-w-0 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-lg font-medium">
              <span className="grid size-7 place-items-center rounded-md bg-gold-pale text-gold-ink">
                <svg viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden>
                  <rect x="2" y="2" width="5" height="5" rx="1" /><rect x="9" y="2" width="5" height="5" rx="1" />
                  <rect x="2" y="9" width="5" height="5" rx="1" /><rect x="9" y="9" width="5" height="5" rx="1" />
                </svg>
              </span>
              Sala 12
            </div>
            <div className="flex items-center gap-2 text-xs">
              <div className="flex rounded-lg bg-well p-0.5 ring-1 ring-line">
                <span className="px-2.5 py-1.5 text-mute">Dziś</span>
                <span className="rounded-md bg-white px-2.5 py-1.5 shadow-sm ring-1 ring-line">Tydzień</span>
              </div>
              <span className="rounded-lg border border-line px-3 py-1.5 text-sm">Automat</span>
            </div>
          </div>

          <div className="mt-4 grid gap-3 md:grid-cols-[1fr_1.6fr]">
            <IndexCard />
            <Co2Card />
          </div>

          <div className={`mt-3 ${frame}`}>
            <div className="flex items-center justify-between px-4 py-3 text-sm">
              <span className="font-medium">Wagi</span>
              <span className="flex items-center gap-1.5 text-xs text-ok"><Check /> na żywo</span>
            </div>
            <table className="w-full border-t border-line text-sm">
              <thead className="text-xs text-mute">
                <tr className="[&>th]:px-4 [&>th]:py-2 [&>th]:font-normal">
                  <th className="text-left">Waga</th>
                  <th className="text-right">Odczyt</th>
                  <th className="hidden text-right sm:table-cell">Złoty środek</th>
                  <th className="text-right">Stan</th>
                </tr>
              </thead>
              <tbody>
                {rows.map(([name, value, range, state]) => (
                  <tr key={name} className="border-t border-line [&>td]:px-4 [&>td]:py-2">
                    <td>{name}</td>
                    <td className="text-right tabular-nums">{value}</td>
                    <td className="hidden text-right tabular-nums text-mute sm:table-cell">{range}</td>
                    <td className={`text-right ${state === "w normie" ? "text-ok" : "text-warn"}`}>{state}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <aside className="flex flex-col border-t border-line bg-well text-sm lg:border-l lg:border-t-0">
          <div className="border-b border-line px-5 py-4 font-medium">Zdarzenia</div>
          <div className="flex flex-1 flex-col gap-4 p-5">
            <p className="ml-auto max-w-[240px] rounded-2xl rounded-br-md bg-accent px-3.5 py-2.5 leading-snug text-white">
              CO₂ 1 040 ppm, powyżej progu 1 000 ppm
            </p>
            <p className="text-mute">Reakcja po 4 s</p>
            <p className="leading-relaxed">Otworzyłem okno i wyłączyłem ogrzewanie na czas wietrzenia.</p>
            <p className="leading-relaxed">Po 6 minutach CO₂ wróciło do 640 ppm. Okno jest znów zamknięte.</p>
            <div className="flex flex-col items-start gap-2 text-xs text-mute">
              <span className="flex items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1"><Check /> okno · zamknięte</span>
              <span className="flex items-center gap-1.5 rounded-md border border-line bg-white px-2 py-1"><Check /> alert · wysłany na Slacka</span>
            </div>
            <div className="mt-auto flex items-center justify-between rounded-xl border border-line bg-white px-3.5 py-3 text-mute shadow-[0_1px_2px_rgb(23_24_26/0.05)]">
              Następny odczyt za 10 s
              <span className="size-2 rounded-full bg-ok shadow-[0_0_0_3px_rgb(16_185_129/0.2)]" />
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}

export default function Home() {
  return (
    <div id="top">
      <SiteHeader />

      <main>
        <section className="overflow-hidden px-5 pb-24 pt-16 text-center sm:pt-20">
          <h1 className="rise mx-auto max-w-4xl text-[44px] font-medium leading-[1.05] tracking-[-0.035em] sm:text-[58px]">
            Sala lekcyjna w złotym środku
          </h1>
          <p className="rise mx-auto mt-6 max-w-[680px] text-lg leading-relaxed text-mute sm:text-xl" style={{ animationDelay: "80ms" }}>
            Czujniki mierzą temperaturę, powietrze, hałas i światło. System sam otwiera okno, przysłania żaluzje i ogłasza przerwę, zanim zrobi się źle.
          </p>
          <div className="rise mt-9 flex flex-wrap justify-center gap-3" style={{ animationDelay: "160ms" }}>
            <a href="/dashboard" className={primary}>Otwórz panel</a>
            <a href="#jak-dziala" className={secondary}>Jak to działa</a>
          </div>
          <div className="rise" style={{ animationDelay: "260ms" }}>
            <ProductWindow />
          </div>
        </section>

        <section id="wagi" className="mx-auto max-w-[1100px] px-5 py-24">
          <div className="text-center">
            <h2 data-reveal className={h2}>Każdy parametr to waga</h2>
            <p data-reveal className="mx-auto mt-4 max-w-xl text-lg text-mute">Dwie skrajności i złoty środek pomiędzy nimi. System pilnuje, żeby żadna nie przeważyła.</p>
          </div>
          <div className="mt-14 grid gap-x-6 gap-y-12 sm:grid-cols-2 lg:grid-cols-3">
            {weights.map((w, i) => (
              <article key={w.title} data-reveal style={{ "--d": `${(i % 3) * 80}ms` } as CSSProperties}>
                {w.card}
                {w.scale ? <Scale {...w.scale} /> : <div className="mt-5 h-[26px] text-[11px] text-faint">suma wszystkich wag</div>}
                <h3 className="mt-4 font-medium">{w.title}</h3>
                <p className="mt-1 text-[15px] leading-snug text-mute">{w.body}</p>
              </article>
            ))}
          </div>
        </section>

        <section id="jak-dziala" className="border-t border-line bg-well">
          <div className="mx-auto max-w-[1100px] px-5 py-24">
            <div className="text-center">
              <h2 data-reveal className={h2}>Od odczytu do reakcji</h2>
              <p data-reveal className="mx-auto mt-4 max-w-xl text-lg text-mute">Jedno żądanie, jedna odpowiedź. Bez MQTT i bez grzebania w szkolnej sieci.</p>
            </div>

            <div className="mt-14 grid grid-cols-1 gap-x-6 gap-y-12 md:grid-cols-3 [&>div]:min-w-0">
              <div data-reveal>
                <div className={`relative h-[200px] ${frame}`}>
                  <p className="whitespace-nowrap px-6 pt-8 text-[84px] font-medium leading-none tracking-[-0.05em]">1 040 ppm</p>
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-between p-3 text-mute">
                    <span className="font-mono text-xs">POST /api/ingest</span>
                    <span className="grid size-9 place-items-center rounded-lg bg-ink text-white"><Arrow className="size-4 -rotate-90" /></span>
                  </div>
                </div>
                <p className="mt-6 text-sm font-medium text-gold-ink">Krok 1</p>
                <h3 className="mt-1 text-xl font-medium tracking-tight">Mierzy</h3>
                <p className="mt-2 text-[15px] leading-snug text-mute">Arduino Nano co około 10 sekund wysyła odczyty z czujników jednym żądaniem HTTPS.</p>
              </div>

              <div data-reveal style={{ "--d": "100ms" } as CSSProperties}>
                <div className="h-[200px] overflow-hidden rounded-xl bg-[#1b1c1e] p-3 font-mono text-[9.5px] leading-[1.55] text-[#9aa4b2]">
                  {code.map(([a, b, c], i) => (
                    <div key={i} className="flex whitespace-pre">
                      <span className="w-6 shrink-0 text-[#4c535d]">{i + 1}</span>
                      <span className={a.trimStart().startsWith("//") ? "text-[#5f6b7a]" : ""}>
                        {a}
                        <span className="text-[#e7b65c]">{b}</span>
                        {c}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="mt-6 text-sm font-medium text-gold-ink">Krok 2</p>
                <h3 className="mt-1 text-xl font-medium tracking-tight">Decyduje</h3>
                <p className="mt-2 text-[15px] leading-snug text-mute">Backend porównuje odczyty z progami złotego środka. Histereza pilnuje, żeby nic nie migało.</p>
              </div>

              <div data-reveal style={{ "--d": "200ms" } as CSSProperties}>
                <div className={`flex h-[200px] flex-col justify-between p-4 text-sm ${frame}`}>
                  {[
                    ["Okno", "otwarte", true],
                    ["Ogrzewanie", "wyłączone", false],
                    ["Żaluzje", "60%", true],
                  ].map(([name, state, on]) => (
                    <div key={name as string} className="flex items-center justify-between border-b border-line pb-2.5">
                      <span>{name}</span>
                      <span className="flex items-center gap-2.5 text-mute">
                        {state}
                        <span className={`flex h-5 w-9 items-center rounded-full p-0.5 ${on ? "justify-end bg-ink" : "bg-line"}`}>
                          <span className="size-4 rounded-full bg-white" />
                        </span>
                      </span>
                    </div>
                  ))}
                  <div className="flex items-center gap-2 text-xs text-mute">
                    <span className="grid size-5 place-items-center rounded bg-ink text-[10px] font-semibold text-white">f</span>
                    <span><b className="font-medium text-ink">freeschool</b> #sala-12 · CO₂ wróciło do normy</span>
                  </div>
                </div>
                <p className="mt-6 text-sm font-medium text-gold-ink">Krok 3</p>
                <h3 className="mt-1 text-xl font-medium tracking-tight">Reaguje</h3>
                <p className="mt-2 text-[15px] leading-snug text-mute">Komendy wracają w odpowiedzi na odczyt, a nauczyciel dostaje alert na Slacku.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="po-co" className="border-t border-line">
          <div className="mx-auto max-w-[1100px] px-5 py-24">
            <h2 data-reveal className={`max-w-2xl ${h2}`}>W szkolnych salach nikt tego nie mierzy</h2>
            <div className="mt-14 grid sm:grid-cols-2 lg:grid-cols-4 lg:divide-x lg:divide-line">
              {problems.map(([title, body], i) => (
                <div key={title} data-reveal style={{ "--d": `${i * 80}ms` } as CSSProperties} className="py-5 lg:px-6 lg:py-0 lg:first:pl-0 lg:last:pr-0">
                  <span className="font-mono text-xs text-faint">0{i + 1}</span>
                  <h3 className="mt-3 text-lg font-medium">{title}</h3>
                  <p className="mt-2 text-[15px] leading-snug text-mute">{body}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="relative overflow-hidden border-t border-line px-5 py-28 text-center">
          <h2 data-reveal className={`relative ${h2}`}>Równowaga zaczyna się od pomiaru</h2>
          <div data-reveal className="relative mt-9 flex flex-wrap justify-center gap-3">
            <a href="/dashboard" className={primary}>Otwórz panel</a>
            <a href="#wagi" className={secondary}>Poznaj wagi</a>
          </div>
        </section>
      </main>

      <footer className="relative overflow-hidden bg-[#f1f1f3] px-5 pb-8 pt-[300px] sm:px-8 sm:pt-[380px]">
        {/* zdjęcie sali: lekko rozmyte, wtapia się w biel u góry i w szarość stopki u dołu */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-[300px] scale-105 bg-[url(/classroom.jpg)] bg-cover bg-[center_88%] blur-[3px] [mask-image:linear-gradient(to_bottom,transparent,#000_30%,#000_55%,transparent)] sm:h-[380px]"
        />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-white to-transparent" />
        <div className="relative flex flex-wrap justify-center gap-3">
          {[
            ["/dashboard", "Panel nauczyciela", "Otwórz panel"],
            ["/login", "Konto Google", "Zaloguj się"],
          ].map(([href, caption, label]) => (
            <a
              key={href}
              href={href}
              className="flex h-11 items-center gap-2.5 rounded-xl border border-line bg-[#f6f6f9] pl-3 pr-4 shadow-[inset_0_1px_0_#fff,0_1px_2px_rgb(23_24_26/0.06)] transition-colors hover:bg-white"
            >
              <svg viewBox="0 0 32 32" className="size-6 text-[#62708c]" fill="none" stroke="currentColor" strokeWidth="3.4" aria-hidden>
                <circle cx="11" cy="16" r="5.6" />
                <circle cx="21" cy="16" r="5.6" />
              </svg>
              <span className="leading-none">
                <span className="block text-[9px] text-mute">{caption}</span>
                <span className="mt-0.5 block text-sm font-medium">{label}</span>
              </span>
            </a>
          ))}
        </div>

        <div className="relative mt-8 grid items-end gap-6 text-[15px] text-mute sm:grid-cols-[1fr_auto_1fr]">
          <nav className="flex flex-wrap justify-center gap-7 sm:justify-start">
            {nav.map(([label, id]) => (
              <a key={id} href={`#${id}`} className="transition-colors hover:text-ink">{label}</a>
            ))}
          </nav>
          <div className="flex justify-center">
            <Logo muted />
          </div>
          <p className="text-center leading-tight sm:text-right">
            Sala w złotym środku
            <span className="mt-1 block text-xs text-ink">2026 © freeschool</span>
          </p>
        </div>
      </footer>
      <RevealObserver />
    </div>
  );
}
