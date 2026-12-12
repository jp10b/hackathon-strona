"use client";
import { METRICS, formatNumber, isNum, statusText, type MetricKey, type Status } from "@/lib/metrics";
import { METRIC_ICONS } from "./icons";
import { Card, STATUS_TEXT, cx } from "./ui";

interface Props {
  metric: MetricKey;
  value: number | null | undefined;
  min: number | undefined;
  max: number | undefined;
  status: Status | null;
}

export function MetricCard({ metric, value, min, max, status }: Props) {
  const meta = METRICS[metric];
  const Icon = METRIC_ICONS[metric];
  const [a, b] = meta.scale;
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
  const hasRange = isNum(min) && isNum(max);
  const pMin = hasRange ? pos(min) : 33;
  const pMax = hasRange ? pos(max) : 66;
  const off = status === "low" || status === "high";

  return (
    <Card
      as="article"
      tone={status === "low" || status === "high" ? status : "default"}
      className="relative flex flex-col overflow-hidden p-5 transition-colors"
    >
      {off && (
        <span aria-hidden className={cx("absolute inset-y-0 left-0 w-1.5", status === "low" ? "bg-low" : "bg-high")} />
      )}

      <header className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-medium text-ink-soft">{meta.label}</h3>
        <Icon
          aria-hidden
          className={cx("size-5", status ? STATUS_TEXT[status] : "text-ink-faint")}
          strokeWidth={1.8}
        />
      </header>

      <p className="mt-3 flex items-baseline gap-1.5 font-mono tabular">
        <span className={cx("text-4xl font-semibold tracking-tight lg:text-5xl", isNum(value) ? "text-ink" : "text-ink-faint")}>
          {formatNumber(metric, value)}
        </span>
        <span className="text-base text-ink-soft">{meta.unit}</span>
      </p>

      <p className={cx("mt-1 min-h-[2.5rem] text-[15px] font-medium leading-snug", status ? STATUS_TEXT[status] : "text-ink-faint")}>
        {statusText(metric, status)}
      </p>

      {/* pasek trzech stref: skrajność 1 | złoty środek | skrajność 2 */}
      <div className="mt-auto pt-4">
        <div className="relative h-3 overflow-hidden rounded-full bg-paper-deep" aria-hidden>
          <div className="absolute inset-y-0 left-0 bg-low-soft" style={{ width: `${pMin}%` }} />
          <div className="absolute inset-y-0 bg-gold-soft" style={{ left: `${pMin}%`, width: `${pMax - pMin}%` }} />
          <div className="absolute inset-y-0 right-0 bg-high-soft" style={{ width: `${100 - pMax}%` }} />
        </div>
        <div className="relative h-0" aria-hidden>
          {isNum(value) && (
            <span
              className="absolute -top-[18px] h-6 w-1.5 -translate-x-1/2 rounded-full bg-ink shadow-[0_0_0_2px_var(--color-card)] transition-[left] duration-700 ease-out"
              style={{ left: `${pos(value)}%` }}
            />
          )}
        </div>
        <div className="mt-2 flex justify-between text-xs text-ink-faint">
          <span>{meta.low ? meta.low.split(",")[0] : formatNumber(metric, a)}</span>
          {hasRange && (
            <span className="font-mono tabular text-gold-deep">
              {meta.low ? `${formatNumber(metric, min)}–${formatNumber(metric, max)}` : `≤ ${formatNumber(metric, max)}`}
            </span>
          )}
          <span>{meta.high ? meta.high.split(",")[0] : formatNumber(metric, b)}</span>
        </div>
      </div>
    </Card>
  );
}
