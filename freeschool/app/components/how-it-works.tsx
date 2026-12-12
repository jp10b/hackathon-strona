"use client";

import { useEffect, useState } from "react";

const STEP_MS = 6000;

const steps = [
  {
    title: "Mierzy.",
    body: "ESP32 co około 10 sekund wysyła odczyty z czujników jednym żądaniem HTTPS.",
  },
  {
    title: "Decyduje.",
    body: "Backend porównuje odczyty z progami złotego środka. Histereza pilnuje, żeby urządzenia nie przełączały się co chwilę.",
  },
  {
    title: "Reaguje.",
    body: "Komendy wracają w odpowiedzi na odczyt, a nauczyciel dostaje alert na Slacku.",
  },
];

function Code({ title, badge, children }: { title: string; badge: string; children: string }) {
  return (
    <div className="w-full max-w-md overflow-hidden rounded-xl border border-line bg-white shadow-[0_8px_30px_rgb(23_24_26/0.06)]">
      <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <span className="font-mono text-xs">{title}</span>
        <span className="rounded-md bg-accent-pale px-1.5 py-0.5 text-[10px] font-medium text-accent">
          {badge}
        </span>
      </div>
      <pre className="overflow-x-auto px-4 py-3.5 font-mono text-xs leading-relaxed text-mute">
        {children}
      </pre>
    </div>
  );
}

function Measure() {
  return (
    <Code title="POST /api/ingest" badge="co ~10 s">
      {`x-device-key: ••••••••

{
  "temperature": 21.4,
  "humidity": 46,
  "co2": 1040,
  "noise_db": 68,
  "lux": 820,
  "motion_level": 0.2,
  "distance_cm": 42,
  "occupancy": 24
}`}
    </Code>
  );
}

function Decide() {
  return (
    <div className="w-full max-w-md rounded-xl border border-line bg-white p-5 shadow-[0_8px_30px_rgb(23_24_26/0.06)]">
      <div className="flex items-center justify-between">
        <span className="font-mono text-xs">decide()</span>
        <span className="text-xs text-mute">CO₂ · sala 12</span>
      </div>
      <svg viewBox="0 0 360 170" className="mt-4 w-full">
        <rect x="0" y="50" width="360" height="50" fill="var(--color-gold-pale)" opacity="0.6" />
        <line x1="0" y1="50" x2="360" y2="50" stroke="var(--color-gold)" strokeDasharray="4 3" />
        <line x1="0" y1="100" x2="360" y2="100" stroke="var(--color-gold)" strokeDasharray="4 3" />
        <text x="4" y="44" fontSize="10" fill="var(--color-gold-ink)">otwórz okno · 1000 ppm</text>
        <text x="4" y="114" fontSize="10" fill="var(--color-gold-ink)">zamknij okno · 800 ppm</text>
        <polyline
          points="0,140 50,118 100,86 140,50 170,40 210,62 250,84 285,100 320,112 360,118"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="2.5"
          strokeLinejoin="round"
        />
        <circle cx="140" cy="50" r="4.5" fill="var(--color-accent)" stroke="#fff" strokeWidth="2" />
        <circle cx="285" cy="100" r="4.5" fill="var(--color-accent)" stroke="#fff" strokeWidth="2" />
        <rect x="0" y="154" width="140" height="8" rx="2" fill="var(--color-line)" />
        <rect x="140" y="154" width="145" height="8" rx="2" fill="var(--color-accent)" />
        <rect x="285" y="154" width="75" height="8" rx="2" fill="var(--color-line)" />
      </svg>
      <div className="mt-2 flex items-center gap-4 text-[11px] text-mute">
        <span className="flex items-center gap-1.5"><i className="h-2 w-3 rounded-sm bg-accent" />okno otwarte</span>
        <span className="flex items-center gap-1.5"><i className="h-2 w-3 rounded-sm bg-line" />okno zamknięte</span>
      </div>
    </div>
  );
}

function React_() {
  return (
    <div className="flex w-full max-w-md flex-col gap-3">
      <Code title="200 OK" badge="komendy">
        {`{
  "window": "open",
  "heating": "off",
  "blinds": 60,
  "break": false,
  "led": "green"
}`}
      </Code>
      <div className="ml-auto flex w-[88%] gap-3 rounded-xl border border-line bg-white p-4 shadow-[0_8px_30px_rgb(23_24_26/0.06)]">
        <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg bg-ink text-xs font-semibold text-white">
          R
        </span>
        <div className="text-xs leading-relaxed">
          <div>
            <span className="font-semibold">Równowaga</span>{" "}
            <span className="text-faint">#sala-12 · 10:42</span>
          </div>
          <p className="mt-0.5 text-mute">
            Hałas powyżej progu od 5 minut (68 dB). CO₂ wróciło do normy, okno otwarte.
          </p>
        </div>
      </div>
    </div>
  );
}

const panels = [Measure, Decide, React_];

export function HowItWorks() {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const id = setTimeout(() => setActive((active + 1) % steps.length), STEP_MS);
    return () => clearTimeout(id);
  }, [active]);

  const Panel = panels[active];

  return (
    <div className="grid lg:grid-cols-2">
      <div className="px-6 py-14 sm:px-14 lg:py-20">
        <h2 className="max-w-md text-3xl font-medium leading-[1.15] tracking-[-0.02em] md:text-[40px]">
          Od odczytu do reakcji.{" "}
          <span className="text-mute">Jedno żądanie, jedna odpowiedź, bez MQTT.</span>
        </h2>
        <div className="mt-14 flex max-w-sm flex-col gap-6">
          {steps.map((step, i) => (
            <button
              key={step.title}
              type="button"
              onClick={() => setActive(i)}
              aria-pressed={i === active}
              className={`cursor-pointer text-left transition-colors ${i === active ? "text-ink" : "text-faint hover:text-mute"}`}
            >
              <div className="text-lg font-medium">{step.title}</div>
              <p className={`mt-1 text-[15px] leading-snug ${i === active ? "text-mute" : ""}`}>
                {step.body}
              </p>
              {i === active && (
                <div className="mt-4 h-px bg-line">
                  <div key={active} className="fill h-px bg-ink" />
                </div>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="flex min-h-[420px] items-center justify-center border-t border-line bg-well p-6 sm:p-12 lg:border-l lg:border-t-0">
        <div key={active} className="rise flex w-full justify-center">
          <Panel />
        </div>
      </div>
    </div>
  );
}
