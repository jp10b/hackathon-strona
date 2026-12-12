"use client";
import { METRICS, METRIC_KEYS, formatNumber, isNum, statusText, type MetricKey } from "@/lib/metrics";
import type { MetricStatuses, Reading, Settings } from "@/lib/types";
import { METRIC_ICONS } from "./icons";
import { Card, cx } from "./ui";

const COLS =
  "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-5 gap-y-1 text-left md:grid-cols-[minmax(0,1.15fr)_7rem_minmax(0,1.5fr)_6.5rem_minmax(0,1.25fr)]";

const PILL = {
  low: "border-low/30 bg-low-wash text-low",
  ok: "border-line bg-card text-ink-soft",
  high: "border-high/30 bg-high-wash text-high",
} as const;
const DOT = { low: "bg-low", ok: "bg-[#22a55b]", high: "bg-high" } as const;

/** Osiem wag w jednej tabeli. Kliknięcie wiersza pokazuje historię tej wagi na wykresie. */
export function WeightsTable({
  reading,
  settings,
  status,
  selected,
  onSelect,
}: {
  reading: Reading | null;
  settings: Settings;
  status: MetricStatuses;
  selected: MetricKey;
  onSelect: (k: MetricKey) => void;
}) {
  return (
    <Card className="overflow-hidden">
      <div className="flex flex-wrap items-baseline justify-between gap-2 px-5 py-4">
        <h2 className="text-lg font-medium">Wagi</h2>
        <span className="text-sm text-ink-faint">Kliknij wagę, żeby zobaczyć jej historię</span>
      </div>
      <div className={cx(COLS, "border-y border-line bg-paper px-5 py-2 text-xs text-ink-faint")}>
        <span>Waga</span>
        <span className="text-right">Teraz</span>
        <span className="hidden md:flex md:justify-between">
          <span>za mało</span>
          <span>za dużo</span>
        </span>
        <span className="hidden text-right md:block">Złoty środek</span>
        <span className="hidden md:block">Stan</span>
      </div>
      <ul className="divide-y divide-line">
        {METRIC_KEYS.map((k) => {
          const meta = METRICS[k];
          const Icon = METRIC_ICONS[k];
          const value = reading?.[k];
          const min = settings[`${k}_min`];
          const max = settings[`${k}_max`];
          const [a, b] = meta.scale;
          const pos = (v: number) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
          const st = status[k];
          const off = st === "low" || st === "high";
          return (
            <li key={k}>
              <button
                type="button"
                onClick={() => onSelect(k)}
                aria-pressed={selected === k}
                className={cx(
                  COLS,
                  "relative px-5 py-3.5 transition-colors hover:bg-paper",
                  off && (st === "low" ? "bg-low-wash/60" : "bg-high-wash/60"),
                  selected === k && "shadow-[inset_3px_0_0_var(--color-ink)]",
                )}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg border border-line bg-card text-ink-soft">
                    <Icon aria-hidden className="size-4" strokeWidth={1.8} />
                  </span>
                  <span className="truncate font-medium">{meta.label}</span>
                </span>
                <span className="text-right tabular">
                  <span className={cx("text-xl font-medium tracking-tight", !isNum(value) && "text-ink-faint")}>{formatNumber(k, value)}</span>
                  <span className="ml-1 text-sm text-ink-faint">{meta.unit}</span>
                </span>
                <span className="relative hidden h-2 rounded-full bg-paper-deep md:block" aria-hidden>
                  <span className="absolute inset-y-0 rounded-full bg-gold" style={{ left: `${pos(min)}%`, width: `${pos(max) - pos(min)}%` }} />
                  {isNum(value) && (
                    <span
                      className={cx(
                        "absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_0_2px_var(--color-card)] transition-[left] duration-700",
                        st === "low" ? "bg-low" : st === "high" ? "bg-high" : "bg-ink",
                      )}
                      style={{ left: `${pos(value)}%` }}
                    />
                  )}
                </span>
                <span className="hidden text-right text-sm tabular text-ink-soft md:block">
                  {meta.low ? `${formatNumber(k, min)}–${formatNumber(k, max)}` : `≤ ${formatNumber(k, max)}`}
                </span>
                <span className="col-span-2 md:col-span-1">
                  <span className={cx("inline-flex max-w-full items-center gap-2 rounded-lg border px-2.5 py-1 text-sm", st ? PILL[st] : "border-line text-ink-faint")}>
                    <span className={cx("size-2 shrink-0 rounded-full", st ? DOT[st] : "bg-ink-faint")} />
                    <span className="truncate">{statusText(k, st).split(",")[0]}</span>
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}
