"use client";
import { useSpring } from "@/hooks/useSpring";
import { METRICS, type MetricKey } from "@/lib/metrics";
import { METRIC_ICONS } from "./icons";

export interface Weight {
  key: MetricKey;
  /** 0–1: jak daleko poza złotym środkiem */
  severity: number;
}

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

/**
 * Animowana waga – główny motyw „Równowagi”.
 * Lewa szalka: skrajność „low” (chłodny błękit), prawa: „high” (ciepła czerwień),
 * podpora: złoty środek. Każda metryka poza normą to odważnik na szalce.
 */
export function BalanceScale({ low, high, empty }: Props) {
  const angle = useSpring(empty ? 0 : tiltFor(low, high));
  const balanced = !empty && low.length === 0 && high.length === 0;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-auto w-full select-none"
      role="img"
      aria-label={
        empty
          ? "Waga: brak danych"
          : balanced
            ? "Waga w równowadze – wszystkie metryki w złotym środku"
            : `Waga przechylona: ${low.length} za mało, ${high.length} za dużo`
      }
    >
      <defs>
        <linearGradient id="rw-gold" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#d9ae52" />
          <stop offset="1" stopColor="#9b7020" />
        </linearGradient>
        <linearGradient id="rw-beam" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="#3a3228" />
          <stop offset="1" stopColor="#1e1a15" />
        </linearGradient>
      </defs>

      {/* cień pod podstawą */}
      <ellipse cx={PX} cy={H - 18} rx={120} ry={8} fill="#1e1a15" opacity={0.08} />

      {/* słup i podstawa */}
      <rect x={PX - 5} y={PY} width={10} height={H - PY - 44} rx={3} fill="url(#rw-beam)" />
      <path
        d={`M ${PX - 70} ${H - 24} L ${PX + 70} ${H - 24} L ${PX + 46} ${H - 48} L ${PX - 46} ${H - 48} Z`}
        fill="url(#rw-gold)"
      />
      <text
        x={PX}
        y={H - 2}
        textAnchor="middle"
        className="fill-gold-deep font-serif"
        style={{ fontSize: 15, fontStyle: "italic" }}
      >
        złoty środek
      </text>

      {/* wskaźnik pionu */}
      <g transform={`rotate(${angle} ${PX} ${PY})`}>
        <path d={`M ${PX} ${PY + 10} L ${PX - 7} ${PY + 54} L ${PX + 7} ${PY + 54} Z`} fill="#1e1a15" opacity={0.85} />
      </g>
      <path
        d={`M ${PX - 34} ${PY + 66} A 60 60 0 0 1 ${PX + 34} ${PY + 66}`}
        fill="none"
        stroke="#b8892b"
        strokeWidth={2}
        opacity={0.5}
      />

      {/* belka z szalkami */}
      <g transform={`rotate(${angle} ${PX} ${PY})`}>
        <rect x={PX - ARM} y={PY - 5} width={ARM * 2} height={10} rx={5} fill="url(#rw-beam)" />
        <circle cx={PX - ARM} cy={PY} r={7} fill="url(#rw-gold)" />
        <circle cx={PX + ARM} cy={PY} r={7} fill="url(#rw-gold)" />
        <Pan x={PX - ARM} y={PY} angle={angle} side="low" weights={low} empty={empty} />
        <Pan x={PX + ARM} y={PY} angle={angle} side="high" weights={high} empty={empty} />
      </g>

      {/* oś obrotu */}
      <circle cx={PX} cy={PY} r={13} fill="url(#rw-gold)" stroke="#86621a" strokeWidth={2} />
      <circle cx={PX} cy={PY} r={4} fill="#fbf8f1" />
    </svg>
  );
}

function Pan({
  x,
  y,
  angle,
  side,
  weights,
  empty,
}: {
  x: number;
  y: number;
  angle: number;
  side: "low" | "high";
  weights: Weight[];
  empty?: boolean;
}) {
  const color = side === "low" ? "#36668f" : "#c24a26";
  const wash = side === "low" ? "#d3e1ec" : "#f2d3c4";
  const label = side === "low" ? "za mało" : "za dużo";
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
      <line x1={0} y1={0} x2={-R + 8} y2={DROP} stroke="#5a5246" strokeWidth={1.5} />
      <line x1={0} y1={0} x2={R - 8} y2={DROP} stroke="#5a5246" strokeWidth={1.5} />

      {blocks.map((b) => {
        const Icon = METRIC_ICONS[b.key];
        return (
          <g key={b.key} className="animate-rise">
            <title>{METRICS[b.key].label}</title>
            <rect x={b.bx} y={b.by} width={30} height={23} rx={4} fill={color} opacity={0.55 + 0.45 * b.severity} />
            <Icon x={b.bx + 7} y={b.by + 3.5} width={16} height={16} color="#fbf8f1" strokeWidth={2.2} />
          </g>
        );
      })}

      <path
        d={`M ${-R} ${DROP} Q 0 ${DROP + 34} ${R} ${DROP} Z`}
        fill={weights.length && !empty ? wash : "#ebe4d4"}
        stroke={empty ? "#8c8373" : color}
        strokeWidth={2.5}
        strokeLinejoin="round"
      />
      <text
        x={0}
        y={DROP + 40}
        textAnchor="middle"
        className="font-serif"
        style={{ fontSize: 14, fontStyle: "italic" }}
        fill={empty ? "#8c8373" : color}
      >
        {label}
      </text>
    </g>
  );
}
