"use client";
import { METRICS, METRIC_KEYS, statusText } from "@/lib/metrics";
import type { MetricStatuses } from "@/lib/types";
import { BalanceScale, type Weight } from "./BalanceScale";
import { Card, cx } from "./ui";

function verdict(balance: number | null, off: number) {
  if (balance === null) return { title: "Czekam na pierwszy odczyt", tone: "text-ink-faint" };
  if (off === 0) return { title: "Sala jest w równowadze", tone: "text-ink" };
  if (balance >= 60) return { title: off === 1 ? "Jedna waga poza normą" : `${off} wagi poza normą`, tone: "text-ink" };
  return { title: "Sala wymaga uwagi", tone: "text-high" };
}

const SEGMENT = { low: "bg-low", ok: "bg-gold", high: "bg-high" } as const;

/** Najważniejsza odpowiedź panelu: czy sala jest w równowadze i co ją przechyla. */
export function BalanceCard({
  balance,
  status,
  low,
  high,
}: {
  balance: number | null;
  status: MetricStatuses;
  low: Weight[];
  high: Weight[];
}) {
  const known = Object.values(status).filter((s) => s !== null).length;
  const ok = Object.values(status).filter((s) => s === "ok").length;
  const off = [...low, ...high];
  const v = verdict(balance, off.length);

  return (
    <Card className="grid overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col p-6">
        <h2 className="text-sm text-ink-soft">Indeks równowagi</h2>
        <p className="mt-1 flex items-baseline gap-1 tabular leading-none tracking-[-0.04em]">
          <span className="text-7xl font-medium">{balance ?? "–"}</span>
          {balance !== null && <span className="text-3xl text-ink-faint">%</span>}
        </p>
        <p className={cx("mt-4 text-2xl font-medium tracking-tight", v.tone)}>{v.title}</p>
        <p className="mt-1 text-ink-soft">
          {known === 0 ? "Żadna waga nie ma jeszcze odczytu." : `${ok} z ${known} wag w złotym środku.`}
        </p>

        {off.length > 0 && (
          <ul className="mt-4 flex flex-wrap gap-2">
            {off.map((w) => {
              const s = status[w.key];
              return (
                <li
                  key={w.key}
                  className={cx(
                    "rounded-lg border px-2.5 py-1.5 text-sm",
                    s === "low" ? "border-low/30 bg-low-wash text-low" : "border-high/30 bg-high-wash text-high",
                  )}
                >
                  <span className="font-medium">{METRICS[w.key].label}</span> · {statusText(w.key, s).split(",")[0].toLowerCase()}
                </li>
              );
            })}
          </ul>
        )}

        <div className="mt-auto pt-6">
          <div className="flex gap-1" aria-hidden>
            {METRIC_KEYS.map((k) => (
              <span
                key={k}
                title={`${METRICS[k].label}: ${statusText(k, status[k])}`}
                className={cx("h-2 flex-1 rounded-full", status[k] ? SEGMENT[status[k]] : "bg-paper-deep")}
              />
            ))}
          </div>
          <p className="mt-2 flex gap-4 text-xs text-ink-faint">
            <Legend className="bg-low" label="za mało" />
            <Legend className="bg-gold" label="złoty środek" />
            <Legend className="bg-high" label="za dużo" />
          </p>
        </div>
      </div>

      <div className="blueprint flex items-center p-4 md:p-6">
        <BalanceScale low={low} high={high} empty={known === 0} />
      </div>
    </Card>
  );
}

function Legend({ className, label }: { className: string; label: string }) {
  return (
    <span className="flex items-center gap-1.5">
      <span className={cx("size-2 rounded-full", className)} />
      {label}
    </span>
  );
}
