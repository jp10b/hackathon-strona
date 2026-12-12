"use client";
import { useSpring } from "@/hooks/useSpring";
import { METRICS } from "@/lib/metrics";
import type { Weight } from "@/lib/summary";
import { METRIC_ICONS } from "./icons";

export type { Weight } from "@/lib/summary";

interface Props {
  low: Weight[];
  high: Weight[];
  /** Brak danych – waga stoi pusta i wyszarzona */
  empty?: boolean;
}

const W = 520;
const H = 330;
const PX = W / 2; // oś obrotu
const PY = 92;
const ARM = 188; // pół belki
const MAX_TILT = 20;

/** Kąt przechyłu w stopniach: dodatni = cięższa prawa szalka (skrajność „high”). */
export function tiltFor(low: Weight[], high: Weight[]): number {
  const sum = (ws: Weight[]) => ws.reduce((s, w) => s + 0.6 + 0.4 * w.severity, 0);
  const diff = sum(high) - sum(low);
  return Math.max(-MAX_TILT, Math.min(MAX_TILT, diff * 7));
}

const INK = "#ffffff";
const GOLD = "#ffd166";
const SIDE = { low: "#9bd4ff", high: "#ffb896" } as const;

/**
 * Animowana waga jako rysunek techniczny (biała kreska na niebieskim arkuszu –
 * tło daje klasa `.blueprint` na rodzicu). Lewa szalka: skrajność „low”,
 * prawa: „high”, oś: złoty środek. Każda metryka poza normą to odważnik.
 */
export function BalanceScale({ low, high, empty }: Props) {
  const tilt = empty ? 0 : tiltFor(low, high);
  const angle = useSpring(tilt);
  const balanced = !empty && low.length === 0 && high.length === 0;
  const baseY = H - 34;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full select-none font-mono"
      fill="none"
      stroke={INK}
      strokeWidth={1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={
        empty
          ? "Waga: brak danych"
          : balanced
            ? "Waga w równowadze – wszystkie metryki w złotym środku"
            : `Waga przechylona: ${low.length} za mało, ${high.length} za dużo`
      }
    >
      <g opacity={empty ? 0.45 : 1}>
        {/* oś symetrii */}
        <line x1={PX} y1={34} x2={PX} y2={H - 6} strokeDasharray="12 4 2 4" strokeWidth={0.8} opacity={0.5} />

        {/* podstawa i słup */}
        <line x1={PX - 120} y1={baseY} x2={PX + 120} y2={baseY} />
        {Array.from({ length: 12 }, (_, i) => PX - 110 + i * 20).map((x) => (
          <line key={x} x1={x} y1={baseY} x2={x - 8} y2={baseY + 8} strokeWidth={0.8} opacity={0.5} />
        ))}
        <path d={`M ${PX - 62} ${baseY} L ${PX - 40} ${baseY - 24} L ${PX + 40} ${baseY - 24} L ${PX + 62} ${baseY} Z`} />
        <rect x={PX - 5} y={PY + 11} width={10} height={baseY - 24 - PY - 11} />

        {/* podziałka kąta i wskazówka */}
        <path d={`M ${PX - 31} ${PY + 85} A 90 90 0 0 0 ${PX + 31} ${PY + 85}`} strokeWidth={0.8} opacity={0.6} />
        {[-20, -10, 0, 10, 20].map((d) => (
          <line key={d} x1={PX} y1={PY + 86} x2={PX} y2={PY + (d === 0 ? 98 : 93)} transform={`rotate(${d} ${PX} ${PY})`} strokeWidth={0.8} opacity={0.7} />
        ))}
        <line x1={PX} y1={PY + 14} x2={PX} y2={PY + 82} stroke={GOLD} strokeWidth={1.8} transform={`rotate(${angle} ${PX} ${PY})`} />

        {/* belka z szalkami */}
        <g transform={`rotate(${angle} ${PX} ${PY})`}>
          <rect x={PX - ARM} y={PY - 4} width={ARM * 2} height={8} rx={4} />
          <circle cx={PX - ARM} cy={PY} r={5} />
          <circle cx={PX + ARM} cy={PY} r={5} />
          <Pan x={PX - ARM} y={PY} angle={angle} side="low" weights={low} />
          <Pan x={PX + ARM} y={PY} angle={angle} side="high" weights={high} />
        </g>

        {/* oś obrotu = złoty środek */}
        <circle cx={PX} cy={PY} r={11} stroke={GOLD} strokeWidth={1.8} />
        <path d={`M ${PX - 16} ${PY} H ${PX + 16} M ${PX} ${PY - 16} V ${PY + 16}`} stroke={GOLD} strokeWidth={0.8} />
      </g>

      {/* opisy */}
      <g stroke="none" fill={INK} style={{ fontSize: 11, letterSpacing: "0.08em" }}>
        <text x={PX} y={22} textAnchor="middle" fill={GOLD}>
          ZŁOTY ŚRODEK
        </text>
        <text x={PX} y={H - 8} textAnchor="middle" opacity={0.85}>
          {empty ? "BRAK DANYCH" : `PRZECHYŁ ${tilt > 0 ? "+" : ""}${tilt.toLocaleString("pl-PL", { maximumFractionDigits: 1 })}°`}
        </text>
      </g>
    </svg>
  );
}

function Pan({ x, y, angle, side, weights }: { x: number; y: number; angle: number; side: "low" | "high"; weights: Weight[] }) {
  const color = SIDE[side];
  const DROP = 92; // długość linek
  const R = 70; // promień szalki

  // odważniki: do 4 w rzędzie, układane od dna szalki w górę
  const blocks = weights.slice(0, 8).map((w, i) => {
    const row = Math.floor(i / 4);
    const inRow = Math.min(4, weights.length - row * 4);
    const col = i % 4;
    const bw = 30;
    const gap = 3;
    const rowWidth = inRow * bw + (inRow - 1) * gap;
    return { ...w, bx: -rowWidth / 2 + col * (bw + gap), by: DROP - 26 - row * 25 };
  });

  return (
    // kontr-obrót: szalka zawsze wisi pionowo
    <g transform={`translate(${x} ${y}) rotate(${-angle})`}>
      <line x1={0} y1={0} x2={-R + 8} y2={DROP} strokeWidth={0.9} />
      <line x1={0} y1={0} x2={R - 8} y2={DROP} strokeWidth={0.9} />

      {blocks.map((b) => {
        const Icon = METRIC_ICONS[b.key];
        return (
          <g key={b.key} className="animate-rise">
            <title>{METRICS[b.key].label}</title>
            <rect x={b.bx} y={b.by} width={30} height={23} rx={3} stroke={color} fill={color} fillOpacity={0.2 + 0.3 * b.severity} />
            <Icon x={b.bx + 7} y={b.by + 3.5} width={16} height={16} color={INK} strokeWidth={2} />
          </g>
        );
      })}

      <path
        d={`M ${-R} ${DROP} Q 0 ${DROP + 34} ${R} ${DROP} Z`}
        stroke={weights.length ? color : INK}
        fill={color}
        fillOpacity={weights.length ? 0.14 : 0}
      />
      <text
        x={0}
        y={DROP + 42}
        textAnchor="middle"
        stroke="none"
        fill={weights.length ? color : INK}
        opacity={weights.length ? 1 : 0.75}
        style={{ fontSize: 11, letterSpacing: "0.08em" }}
      >
        {side === "low" ? "ZA MAŁO" : "ZA DUŻO"}
        {weights.length ? ` · ${weights.length}` : ""}
      </text>
    </g>
  );
}
