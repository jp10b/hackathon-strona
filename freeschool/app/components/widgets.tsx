import type { CSSProperties, ReactNode } from "react";

export function Chip({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-md border border-line bg-white px-1.5 py-0.5 text-[10px] font-medium text-mute">
      {children}
    </span>
  );
}

function Tip({
  title,
  label,
  value,
  tone = "bg-accent",
  className = "",
}: {
  title: string;
  label: string;
  value: string;
  tone?: string;
  className?: string;
}) {
  return (
    <div
      className={`tip pop absolute flex gap-2 rounded-lg border border-line bg-white px-2.5 py-2 shadow-[0_4px_16px_rgb(23_24_26/0.08)] ${className}`}
    >
      <span className={`w-0.5 rounded-full ${tone}`} />
      <div>
        <div className="text-xs font-medium">{title}</div>
        <div className="mt-1 flex items-center gap-1.5 text-xs text-mute">
          {label} <Chip>{value}</Chip>
        </div>
      </div>
    </div>
  );
}

function Head({ title, chip }: { title: string; chip: string }) {
  return (
    <div className="flex items-center justify-between">
      <span className="text-xs font-medium">{title}</span>
      <Chip>
        <span className="size-1.5 rounded-sm bg-accent" />
        {chip}
      </Chip>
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
  "relative h-56 overflow-hidden rounded-2xl bg-well px-7 py-6 flex flex-col justify-center";

export function TemperatureCard() {
  return (
    <div className={well}>
      <Head title="Temperatura" chip="Sala 12" />
      <svg viewBox="0 0 300 110" className="mt-3 w-full">
        <rect x="0" y="38" width="300" height="34" fill="var(--color-gold-pale)" />
        <g stroke="var(--color-line)" strokeDasharray="3 3">
          <line x1="0" y1="14" x2="300" y2="14" />
          <line x1="0" y1="96" x2="300" y2="96" />
        </g>
        <polyline
          pathLength={1}
          className="draw"
          points="0,84 40,76 80,66 120,60 160,50 200,55 240,58 300,56"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="160" cy="50" r="3.5" className="fade-late" fill="var(--color-accent)" stroke="#fff" strokeWidth="1.5" />
      </svg>
      <div className="flex justify-between text-[10px] text-faint">
        <span>8:00</span><span>9:00</span><span>10:00</span><span>11:00</span><span>12:00</span>
      </div>
      <Tip title="10:40" label="Odczyt" value="21,4 °C" className="left-[56%] top-[30%]" />
    </div>
  );
}

export function HumidityCard() {
  return (
    <div className={`${well} items-center`}>
      <svg viewBox="0 0 200 112" className="w-52">
        <path d="M20 100 A80 80 0 0 1 180 100" fill="none" stroke="var(--color-accent-pale)" strokeWidth="10" strokeLinecap="round" />
        <path d="M75.3 23.9 A80 80 0 0 1 124.7 23.9" fill="none" stroke="var(--color-gold)" strokeWidth="10" pathLength={1} className="draw" />
        <circle cx="90" cy="20.6" r="7" className="fade-late" fill="var(--color-ink)" stroke="#fff" strokeWidth="2.5" />
        <text x="100" y="86" textAnchor="middle" fontSize="30" fontWeight="600" fill="var(--color-ink)">46%</text>
        <text x="100" y="104" textAnchor="middle" fontSize="10" fill="var(--color-mute)">wilgotność względna</text>
      </svg>
      <div className="mt-2 flex w-52 justify-between text-[10px] text-faint">
        <span>0%</span><span>100%</span>
      </div>
    </div>
  );
}

export function Co2Card() {
  return (
    <div className={well}>
      <Head title="CO₂ w powietrzu" chip="ppm" />
      <svg viewBox="0 0 300 110" className="mt-3 w-full">
        <line x1="0" y1="36" x2="300" y2="36" stroke="var(--color-gold)" strokeDasharray="4 3" />
        <path
          d="M0,96 L40,88 80,72 120,52 150,34 190,56 230,76 300,88 L300,110 0,110 Z"
          fill="var(--color-accent-pale)"
          className="fade-late"
        />
        <polyline
          pathLength={1}
          className="draw"
          points="0,96 40,88 80,72 120,52 150,34 190,56 230,76 300,88"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <line x1="150" y1="6" x2="150" y2="110" stroke="var(--color-faint)" strokeDasharray="2 3" />
        <circle cx="150" cy="34" r="3.5" className="fade-late" fill="var(--color-accent)" stroke="#fff" strokeWidth="1.5" />
      </svg>
      <Tip title="Okno otwarte" label="Szczyt" value="1 040 ppm" className="left-[55%] top-[31%]" />
    </div>
  );
}

const noise = [34, 46, 40, 58, 52, 66, 88, 96, 74, 60, 82, 56, 44, 50, 38, 42];

export function NoiseCard() {
  return (
    <div className={well}>
      <span className="text-xs font-medium">Poziom hałasu</span>
      <div className="relative mt-6 flex h-28 items-end gap-1.5">
        <div className="absolute inset-x-0 top-[30%] border-t border-dashed border-gold" />
        <span className="absolute left-0 top-[30%] -translate-y-full pb-0.5 text-[10px] text-gold-ink">
          próg 65 dB
        </span>
        {noise.map((h, i) => (
          <div
            key={i}
            className={`pulse-bar flex-1 rounded-sm ${h > 70 ? "bg-warn" : h > 55 ? "bg-accent" : "bg-accent-soft"}`}
            style={{ height: `${h}%`, animationDelay: `${(i % 5) * -0.28}s` }}
          />
        ))}
      </div>
      <Tip title="Alert na Slacku" label="Teraz" value="68 dB" tone="bg-warn" className="right-[7%] top-[9%]" />
    </div>
  );
}

export function LightCard() {
  return (
    <div className={`${well} items-center`}>
      <div className="relative">
        <div className="absolute -right-9 -top-5 size-14 rounded-full bg-gold-pale ring-8 ring-gold-pale/50" />
        <div className="relative h-32 w-44 overflow-hidden rounded-lg border border-line bg-white shadow-[0_2px_8px_rgb(23_24_26/0.05)]">
          <div className="slats h-[60%] border-b border-accent-soft" />
          <div className="h-[40%] bg-gradient-to-b from-gold-pale to-white" />
          <div className="absolute inset-y-0 left-1/2 w-px bg-line" />
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2 text-xs text-mute">
        Żaluzje <Chip>60%</Chip> Natężenie <Chip>820 lx</Chip>
      </div>
    </div>
  );
}

export function BreakCard() {
  return (
    <div className={well}>
      <Head title="Lekcja 3" chip="45 min" />
      <div className="mt-20 flex h-3 gap-1">
        <div className="w-[38%] rounded-sm bg-accent" />
        <div className="w-[7%] rounded-sm bg-gold" />
        <div className="w-[40%] rounded-sm bg-accent" />
        <div className="flex-1 rounded-sm bg-accent-pale" />
      </div>
      <div className="mt-2 flex items-center gap-3 text-[10px] text-mute">
        <span className="flex items-center gap-1"><i className="size-1.5 rounded-full bg-accent" />praca</span>
        <span className="flex items-center gap-1"><i className="size-1.5 rounded-full bg-gold" />przerwa</span>
      </div>
      <Tip title="Czas na przerwę" label="Bez ruchu" value="18 min" tone="bg-gold" className="left-[40%] top-[36%]" />
    </div>
  );
}

export function PostureCard() {
  return (
    <div className={well}>
      <Head title="Odległość od ławki" chip="HC-SR04" />
      <div className="relative mt-12">
        <div className="absolute inset-y-0 left-[35%] w-[30%] bg-gold-pale" />
        <div className="ruler relative h-5" />
        <div className="relative border-t border-faint" />
        <div className="absolute -top-8 left-[52%] flex -translate-x-1/2 flex-col items-center">
          <Chip>42 cm</Chip>
          <span className="h-9 w-px bg-ink" />
        </div>
      </div>
      <div className="mt-3 flex justify-between text-[10px] text-faint">
        <span>20 cm</span><span>40</span><span>60</span><span>80 cm</span>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-xs text-mute">
        <span className="size-2 rounded-full bg-ok shadow-[0_0_0_3px_rgb(16_185_129/0.2)]" />
        Dioda: dobra postawa
      </div>
    </div>
  );
}

export function OccupancyCard() {
  return (
    <div className={`${well} items-center text-center`}>
      <div className="rings absolute inset-0" />
      <div className="relative">
        <div className="flex items-center justify-center gap-1.5 text-xs text-mute">
          <span className="size-2 rounded-sm bg-accent" /> Osoby w sali
        </div>
        <div className="mt-2 text-4xl font-semibold tracking-tight">
          24 <span className="text-faint">/ 30</span>
        </div>
        <div className="mt-2 text-xs text-mute">
          Drzwi <span className="text-faint">›</span> weszło 26 <span className="text-faint">·</span> wyszło 2
        </div>
      </div>
    </div>
  );
}

export function IndexCard() {
  const c = 2 * Math.PI * 52;
  return (
    <div className={`${well} items-center`}>
      <div className="relative">
        <svg viewBox="0 0 128 128" className="size-36 -rotate-90">
          <circle cx="64" cy="64" r="52" fill="none" stroke="var(--color-accent-pale)" strokeWidth="9" />
          <circle
            cx="64"
            cy="64"
            r="52"
            fill="none"
            stroke="var(--color-accent)"
            strokeWidth="9"
            strokeLinecap="round"
            className="ring"
            strokeDasharray={c}
            style={{ "--c": c, "--o": c * 0.125 } as CSSProperties}
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-semibold tracking-tight">87,5%</span>
          <span className="text-[10px] text-mute">indeks równowagi</span>
        </div>
      </div>
      <div className="mt-3 text-xs text-mute">7 z 8 wag w normie</div>
    </div>
  );
}
