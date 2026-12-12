"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

const ACCENT = "var(--color-accent)";
const GOLD = "var(--color-gold)";
const GOLD_INK = "var(--color-gold-ink)";
const FAINT = "var(--color-faint)";
const LINE = "var(--color-line)";

const hours = ["8:00", "9:00", "10:00", "11:00", "12:00"];
const axisTick = { fontSize: 10, fill: FAINT };
const margin = { top: 8, right: 14, bottom: 0, left: 14 };

function times(values: number[]): { t: string; v: number }[] {
  return values.map((v, i) => ({ t: `${8 + Math.floor(i / 3)}:${["00", "20", "40"][i % 3]}`, v }));
}

const temperature = times([19.1, 19.6, 20.2, 20.6, 20.9, 21.1, 21.3, 21.5, 21.4, 21.3, 21.5, 21.6, 21.4]);
const co2 = times([520, 600, 710, 830, 950, 1010, 1040, 900, 780, 700, 660, 645, 640]);
const noise = [46, 49, 47, 52, 55, 58, 63, 69, 72, 70, 66, 61, 68, 71, 69, 68].map((v, i) => ({
  t: `10:${String(27 + i).padStart(2, "0")}`,
  v,
  fill: v > 65 ? "var(--color-warn)" : v > 56 ? ACCENT : "var(--color-accent-soft)",
}));

type TipPayload = { active?: boolean; label?: string | number; payload?: { value?: number; payload?: { fill?: string } }[] };

/** Tooltip w stylu shadcn/ui charts. */
function ChartTip({ tip, name, unit, color = ACCENT }: { tip: unknown; name: string; unit: string; color?: string }) {
  const { active, label, payload } = tip as TipPayload;
  const item = payload?.[0];
  if (!active || item?.value === undefined) return null;
  return (
    <div className="rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs shadow-[0_8px_24px_rgb(23_24_26/0.12)]">
      <div className="font-medium">{label}</div>
      <div className="mt-1 flex items-center gap-2 text-mute">
        <span className="size-2.5 rounded-[3px]" style={{ background: item.payload?.fill ?? color }} />
        {name}
        <span className="ml-3 font-mono font-medium tabular-nums text-ink">
          {item.value.toLocaleString("pl-PL")} {unit}
        </span>
      </div>
    </div>
  );
}

/** Montuje wykres dopiero, gdy wjedzie w ekran, żeby animacja rysowania była widoczna. */
function InView({ children }: { children: (animate: boolean) => ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ seen: boolean; animate: boolean }>({ seen: false, animate: true });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        setState({ seen: true, animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches });
        io.disconnect();
      },
      { threshold: 0.3 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className="h-[124px] w-full">
      {state.seen && (
        <ResponsiveContainer width="100%" height="100%">
          {children(state.animate)}
        </ResponsiveContainer>
      )}
    </div>
  );
}

export function TemperatureChart() {
  return (
    <InView>
      {(animate) => (
        <LineChart data={temperature} margin={margin}>
          <CartesianGrid vertical={false} stroke={LINE} strokeDasharray="3 4" />
          <ReferenceArea y1={20} y2={23} fill={GOLD} fillOpacity={0.16} stroke="none" />
          <XAxis dataKey="t" ticks={hours} interval={0} tickLine={false} axisLine={false} tick={axisTick} height={18} />
          <YAxis hide domain={[18, 24]} />
          <Tooltip cursor={{ stroke: FAINT, strokeDasharray: "3 3" }} content={(tip) => <ChartTip tip={tip} name="Odczyt" unit="°C" />} />
          <Line
            dataKey="v"
            type="monotone"
            stroke={ACCENT}
            strokeWidth={2}
            dot={false}
            activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={animate}
            animationDuration={1400}
          />
        </LineChart>
      )}
    </InView>
  );
}

export function Co2Chart() {
  return (
    <InView>
      {(animate) => (
        <AreaChart data={co2} margin={margin}>
          <defs>
            <linearGradient id="co2-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={ACCENT} stopOpacity={0.32} />
              <stop offset="100%" stopColor={ACCENT} stopOpacity={0.02} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={LINE} strokeDasharray="3 4" />
          <XAxis dataKey="t" ticks={hours} interval={0} tickLine={false} axisLine={false} tick={axisTick} height={18} />
          <YAxis hide domain={[400, 1150]} />
          <ReferenceLine
            y={1000}
            stroke={GOLD}
            strokeDasharray="4 3"
            label={{ value: "próg 1000 ppm", position: "insideTopLeft", fontSize: 10, fill: GOLD_INK }}
          />
          <ReferenceLine
            x="10:00"
            stroke={FAINT}
            strokeDasharray="2 3"
            label={{ value: "okno otwarte", position: "insideBottomRight", fontSize: 10, fill: "var(--color-mute)" }}
          />
          <Tooltip cursor={{ stroke: FAINT, strokeDasharray: "3 3" }} content={(tip) => <ChartTip tip={tip} name="CO₂" unit="ppm" />} />
          <Area
            dataKey="v"
            type="monotone"
            stroke={ACCENT}
            strokeWidth={2}
            fill="url(#co2-fill)"
            activeDot={{ r: 4, stroke: "#fff", strokeWidth: 2 }}
            isAnimationActive={animate}
            animationDuration={1400}
          />
        </AreaChart>
      )}
    </InView>
  );
}

export function NoiseChart() {
  return (
    <InView>
      {(animate) => (
        <BarChart data={noise} margin={margin} barCategoryGap="18%">
          <CartesianGrid vertical={false} stroke={LINE} strokeDasharray="3 4" />
          <XAxis dataKey="t" ticks={["10:27", "10:32", "10:37", "10:42"]} interval={0} tickLine={false} axisLine={false} tick={axisTick} height={18} />
          <YAxis hide domain={[30, 78]} />
          <Tooltip cursor={{ fill: "rgb(23 24 26 / 0.05)" }} content={(tip) => <ChartTip tip={tip} name="Hałas" unit="dB" />} />
          <Bar dataKey="v" radius={[3, 3, 0, 0]} isAnimationActive={animate} animationDuration={900} />
          <ReferenceLine
            y={65}
            stroke={GOLD}
            strokeDasharray="4 3"
            label={{ value: "próg 65 dB", position: "insideTopLeft", fontSize: 10, fill: GOLD_INK }}
          />
        </BarChart>
      )}
    </InView>
  );
}
