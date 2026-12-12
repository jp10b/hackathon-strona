"use client";
import { METRICS, statusText } from "@/lib/metrics";
import type { MetricStatuses } from "@/lib/types";
import { BalanceScale, type Weight } from "./BalanceScale";
import { Card, cx } from "./ui";

function verdict(balance: number | null) {
  if (balance === null) return { title: "Czekam na dane", tone: "text-ink-faint" };
  if (balance >= 90) return { title: "Sala w równowadze", tone: "text-gold-deep" };
  if (balance >= 60) return { title: "Lekki przechył", tone: "text-ink" };
  return { title: "Sala wymaga uwagi", tone: "text-high" };
}

export function Hero({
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
  const v = verdict(balance);
  const off = [...low, ...high];

  return (
    <Card className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 size-[520px] -translate-x-1/2 rounded-full bg-gold-soft/40 blur-3xl"
      />
      <div className="relative grid items-center gap-6 p-6 md:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] md:p-10">
        <div>
          <p className="text-sm font-medium text-ink-soft">Indeks równowagi</p>
          <p className="mt-1 flex items-baseline gap-1 font-mono font-semibold tabular leading-none tracking-tighter text-ink">
            <span className="text-[clamp(5rem,13vw,9.5rem)]">{balance ?? "–"}</span>
            {balance !== null && <span className="text-[clamp(2rem,5vw,3.5rem)] text-gold">%</span>}
          </p>
          <h1 className={cx("mt-4 font-serif text-3xl font-semibold tracking-tight md:text-4xl", v.tone)}>{v.title}</h1>
          <p className="mt-2 text-base text-ink-soft">
            {known === 0
              ? "Żadna waga jeszcze nie ma odczytu."
              : `${ok} z ${known} wag w złotym środku.`}
          </p>

          {off.length > 0 && (
            <ul className="mt-5 flex flex-wrap gap-2">
              {off.map((w) => {
                const s = status[w.key]!;
                return (
                  <li
                    key={w.key}
                    className={cx(
                      "rounded-full border px-3 py-1 text-sm",
                      s === "low" ? "border-low/40 bg-low-wash text-low" : "border-high/40 bg-high-wash text-high",
                    )}
                  >
                    <span className="font-medium">{METRICS[w.key].label}</span>
                    <span className="opacity-80"> · {statusText(w.key, s).toLowerCase()}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="mx-auto w-full max-w-[560px]">
          <BalanceScale low={low} high={high} empty={known === 0} />
        </div>
      </div>
    </Card>
  );
}
