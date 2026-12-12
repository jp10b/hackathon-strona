import type { CSSProperties, ReactNode } from "react";
import { Co2Chart, NoiseChart, TemperatureChart } from "./charts";

export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-medium text-mute">
      {children}
    </span>
  );
}

type Tone = "ok" | "warn" | "gold";

const tones: Record<Tone, string> = {
  ok: "bg-ok",
  warn: "bg-warn",
  gold: "bg-gold",
};

/** Nagłówek karty: etykieta, bieżąca wartość i status wagi. */
function Stat({
  label,
  value,
  unit,
  status,
  tone = "ok",
}: {
  label: string;
  value: string;
  unit?: string;
  status: string;
  tone?: Tone;
}) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div>
        <div className="text-xs text-mute">{label}</div>
        <div className="mt-0.5 text-[26px] font-semibold leading-none tracking-tight tabular-nums">
          {value}
          {unit && <span className="ml-1 text-sm font-medium tracking-normal text-mute">{unit}</span>}
        </div>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-2 py-1 text-[11px] font-medium text-ink/80">
        <span className={`size-1.5 rounded-full ${tones[tone]}`} />
        {status}
      </span>
    </div>
  );
}

export function Scale({
  lo,
  hi,
  from,
  to,
  at,
  alert = false,
}: {
  lo?: string;
  hi: string;
  from: number;
  to: number;
  at: number;
  alert?: boolean;
}) {
  return (
    <div className="mt-5">
      <div className="relative h-1.5 rounded-full bg-line">
        <div
          className="zone absolute inset-y-0 rounded-full bg-gold"
          style={{ left: `${from}%`, width: `${to - from}%` }}
        />
        <div
          className="marker absolute top-1/2 -translate-x-1/2 -translate-y-1/2"
          style={{ "--at": `${at}%` } as CSSProperties}
        >
          <div
            className={`sway size-3 rounded-full border-2 border-white shadow ${alert ? "bg-warn" : "bg-ink"}`}
          />
        </div>
      </div>
      <div className="relative mt-2 h-4 text-[11px] text-faint">
        {lo && <span className="absolute left-0">{lo}</span>}
        <span
          className={`absolute font-medium text-gold-ink ${lo ? "-translate-x-1/2" : ""}`}
          style={{ left: lo ? `${(from + to) / 2}%` : 0 }}
        >
          złoty środek
        </span>
        <span className="absolute right-0">{hi}</span>
      </div>
    </div>
  );
}

const well =
  "relative flex h-60 flex-col justify-between overflow-hidden rounded-xl border border-line bg-white p-5 shadow-[0_1px_2px_rgb(23_24_26/0.04)]";

export function TemperatureCard() {
  return (
    <div className={well}>
      <Stat label="Temperatura" value="21,4" unit="°C" status="w normie" />
      <TemperatureChart />
    </div>
  );
}

export function HumidityCard() {
  return (
    <div className={well}>
      <Stat label="Wilgotność" value="46" unit="%" status="w normie" />
      <div className="flex justify-center">
        <svg viewBox="0 0 200 108" className="w-52">
          <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="var(--color-accent-pale)" strokeWidth="10" strokeLinecap="round" />
          <path d="M75.3 23.9 A80 80 0 0 1 124.7 23.9" fill="none" stroke="var(--color-gold)" strokeWidth="10" pathLength={1} className="draw" />
          <circle cx="90" cy="20.6" r="7" className="fade-late" fill="var(--color-ink)" stroke="#fff" strokeWidth="2.5" />
          <text x="100" y="82" textAnchor="middle" fontSize="11" fill="var(--color-mute)">komfort</text>
          <text x="100" y="98" textAnchor="middle" fontSize="13" fontWeight="600" fill="var(--color-ink)">40–60%</text>
          <text x="20" y="108" textAnchor="middle" fontSize="9" fill="var(--color-faint)">0</text>
          <text x="180" y="108" textAnchor="middle" fontSize="9" fill="var(--color-faint)">100</text>
        </svg>
      </div>
    </div>
  );
}

export function Co2Card() {
  return (
    <div className={well}>
      <Stat label="CO₂" value="640" unit="ppm" status="w normie" />
      <Co2Chart />
    </div>
  );
}

export function NoiseCard() {
  return (
    <div className={well}>
      <Stat label="Hałas" value="68" unit="dB" status="alert na Slacku" tone="warn" />
      <NoiseChart />
    </div>
  );
}

export function LightCard() {
  return (
    <div className={well}>
      <Stat label="Światło" value="820" unit="lx" status="w normie" />
      <div className="flex items-end justify-between gap-4">
        <div className="relative">
          <div className="absolute -right-5 -top-4 size-12 rounded-full bg-gold-pale ring-8 ring-gold-pale/50" />
          <div className="relative h-[104px] w-40 overflow-hidden rounded-lg border border-line bg-white shadow-[0_2px_8px_rgb(23_24_26/0.05)]">
            <div className="slats h-[60%] border-b border-accent-soft" />
            <div className="h-[40%] bg-gradient-to-b from-gold-pale to-white" />
            <div className="absolute inset-y-0 left-1/2 w-px bg-line" />
          </div>
        </div>
        <div className="pb-1 text-right text-xs text-mute">
          Żaluzje
          <div className="text-lg font-semibold tabular-nums text-ink">60%</div>
          przysłonięte
        </div>
      </div>
    </div>
  );
}

export function BreakCard() {
  return (
    <div className={well}>
      <Stat label="Bez ruchu" value="18" unit="min" status="czas na przerwę" tone="gold" />
      <div>
        <div className="flex justify-between text-[10px] text-faint">
          <span>Lekcja 3</span>
          <span>45 min</span>
        </div>
        <div className="mt-2 flex h-3 gap-1">
          <div className="w-[38%] rounded-sm bg-accent" />
          <div className="w-[7%] rounded-sm bg-gold" />
          <div className="w-[40%] rounded-sm bg-accent" />
          <div className="flex-1 rounded-sm bg-accent-pale" />
        </div>
        <div className="mt-3 flex items-center gap-4 text-[11px] text-mute">
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-[3px] bg-accent" />praca</span>
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-[3px] bg-gold" />przerwa</span>
          <span className="flex items-center gap-1.5"><i className="size-2 rounded-[3px] bg-accent-pale" />do dzwonka</span>
        </div>
      </div>
    </div>
  );
}

export function PostureCard() {
  return (
    <div className={well}>
      <Stat label="Odległość od ławki" value="42" unit="cm" status="dobra postawa" />
      <div>
        <div className="relative mt-8">
          <div className="absolute inset-y-0 left-[35%] w-[30%] rounded-sm bg-gold-pale" />
          <div className="ruler relative h-5" />
          <div className="relative border-t border-faint" />
          <div className="absolute -top-7 left-[52%] flex -translate-x-1/2 flex-col items-center">
            <Chip>42 cm</Chip>
            <span className="h-8 w-px bg-ink" />
          </div>
        </div>
        <div className="mt-2 flex justify-between text-[10px] text-faint">
          <span>20 cm</span><span>40</span><span>60</span><span>80 cm</span>
        </div>
      </div>
    </div>
  );
}

export function OccupancyCard() {
  return (
    <div className={well}>
      <Stat label="Osoby w sali" value="24" unit="/ 30" status="w normie" />
      <div>
        <div className="grid grid-cols-10 gap-1.5">
          {Array.from({ length: 30 }, (_, i) => (
            <span key={i} className={`aspect-square rounded-[5px] ${i < 24 ? "bg-accent" : "bg-accent-pale"}`} style={{ opacity: i < 24 ? 0.55 + (i % 10) * 0.045 : 1 }} />
          ))}
        </div>
        <div className="mt-3 text-[11px] text-mute">
          Czujniki w drzwiach <span className="text-faint">·</span> weszło 26 <span className="text-faint">·</span> wyszło 2
        </div>
      </div>
    </div>
  );
}

const indexWeights = ["temperatura", "wilgotność", "CO₂", "hałas", "światło", "ruch", "postawa", "zatłoczenie"];

export function IndexCard() {
  return (
    <div className={well}>
      <Stat label="Indeks równowagi" value="87,5" unit="%" status="7 z 8 wag w normie" />
      <div className="grid grid-cols-4 gap-x-2 gap-y-3">
        {indexWeights.map((name) => {
          const off = name === "hałas";
          return (
            <div key={name}>
              <div className={`h-1.5 rounded-full ${off ? "bg-warn" : "bg-gold"}`} />
              <div className={`mt-1.5 truncate text-[10px] ${off ? "font-medium text-ink" : "text-mute"}`}>{name}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
