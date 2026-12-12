"use client";
import { useEffect, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { clockTime } from "@/lib/client";
import { METRICS, METRIC_KEYS, formatValue, isNum, type MetricKey } from "@/lib/metrics";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { HistoryRow, Settings } from "@/lib/types";
import { Card, SectionTitle, Segmented, Skeleton } from "./ui";

const RANGES = {
  1: { label: "1 h", bucket: 30 },
  6: { label: "6 h", bucket: 180 },
  24: { label: "24 h", bucket: 600 },
} as const;
type Range = keyof typeof RANGES;

const REFRESH_MS = 30_000;

export function HistoryChart({
  roomId,
  settings,
  lastReadingAt,
  metric: metricProp,
  onMetric,
  compact,
}: {
  roomId: string;
  settings: Settings | null;
  /** Zmiana = nowy odczyt; odświeżamy wykres (z ograniczeniem częstotliwości) */
  lastReadingAt: string | null;
  /** Wybrana waga sterowana z zewnątrz (np. kliknięciem w tabeli wag) */
  metric?: MetricKey;
  onMetric?: (k: MetricKey) => void;
  /** Wąska wersja do panelu bocznego: bez ramki i bez wyboru wagi */
  compact?: boolean;
}) {
  const [innerMetric, setInnerMetric] = useState<MetricKey>("co2");
  const metric = metricProp ?? innerMetric;
  const setMetric = onMetric ?? setInnerMetric;
  const [hours, setHours] = useState<Range>(1);
  const [rows, setRows] = useState<{ key: string; data: HistoryRow[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [tick, setTick] = useState(0);

  const requestKey = `${roomId}:${hours}`;

  // odświeżanie: co 30 s albo po nowym odczycie (ale nie częściej niż co 30 s)
  useEffect(() => {
    const id = setInterval(() => setTick((t) => t + 1), REFRESH_MS);
    return () => clearInterval(id);
  }, []);
  const [lastSeen, setLastSeen] = useState(lastReadingAt);
  if (lastReadingAt !== lastSeen && rows?.key === requestKey && rows.data.length === 0) {
    // pierwszy odczyt po pustym wykresie – pobierz od razu
    setLastSeen(lastReadingAt);
    setTick((t) => t + 1);
  }

  useEffect(() => {
    let active = true;
    const range = RANGES[hours];
    supabaseBrowser()
      .rpc("room_history", {
        p_room: roomId,
        p_from: new Date(Date.now() - hours * 3600_000).toISOString(),
        p_bucket_seconds: range.bucket,
      })
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(error.message);
        else {
          setError(null);
          setRows({ key: requestKey, data: (data ?? []) as HistoryRow[] });
        }
      });
    return () => {
      active = false;
    };
  }, [roomId, hours, requestKey, tick]);

  const meta = METRICS[metric];
  const min = settings?.[`${metric}_min`];
  const max = settings?.[`${metric}_max`];
  const loading = rows?.key !== requestKey;
  const data = (rows?.data ?? []).map((r) => ({ t: new Date(r.bucket).getTime(), v: r[metric] }));
  const hasData = data.some((d) => isNum(d.v));
  // przy krótkiej historii (kilka minut) pokazujemy sekundy, żeby etykiety osi się nie powtarzały
  const span = data.length > 1 ? data[data.length - 1].t - data[0].t : 0;
  const tickLabel = (t: number) =>
    new Date(t).toLocaleTimeString("pl-PL", {
      hour: "2-digit",
      minute: "2-digit",
      ...(span < 15 * 60_000 ? { second: "2-digit" } : {}),
    });

  // domena Y obejmuje dane i złoty pas, ale nie wychodzi poza sensowną skalę
  const values = data.map((d) => d.v).filter(isNum);
  const lo = Math.min(...values, isNum(min) ? Math.max(min, meta.scale[0]) : Infinity);
  const hi = Math.max(...values, isNum(max) ? Math.min(max, meta.scale[1]) : -Infinity);
  const pad = Math.max((hi - lo) * 0.12, meta.decimals ? 0.5 : 5);
  const domain: [number, number] = [Math.floor(lo - pad), Math.ceil(hi + pad)];

  return (
    <Card className={compact ? "min-w-0 border-0 shadow-none" : "min-w-0 p-5"}>
      <SectionTitle
        aside={
          <Segmented
            label="Zakres czasu"
            value={hours}
            onChange={setHours}
            options={(Object.keys(RANGES) as unknown as Range[]).map((h) => ({ value: Number(h) as Range, label: RANGES[h].label }))}
          />
        }
      >
        {compact ? "Historia" : `Historia: ${METRICS[metric].label.toLowerCase()}`}
      </SectionTitle>

      <div className={compact ? "hidden" : "-mx-1 mb-4 flex gap-1.5 overflow-x-auto px-1 pb-1"} role="tablist" aria-label="Metryka">
        {METRIC_KEYS.map((k) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={k === metric}
            onClick={() => setMetric(k)}
            className={
              k === metric
                ? "shrink-0 rounded-md bg-paper-deep px-2.5 py-1.5 text-sm font-medium text-ink"
                : "shrink-0 rounded-md px-2.5 py-1.5 text-sm text-ink-soft hover:text-ink"
            }
          >
            {METRICS[k].label}
          </button>
        ))}
      </div>

      <div className={compact ? "h-[190px]" : "h-[300px]"}>
        {error ? (
          <p className="grid h-full place-items-center text-sm text-high">Nie udało się pobrać historii: {error}</p>
        ) : loading ? (
          <Skeleton className="h-full" />
        ) : !hasData ? (
          <p className="grid h-full place-items-center text-sm text-ink-faint">
            Brak odczytów „{meta.label}” w ostatnich {RANGES[hours].label}.
          </p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <CartesianGrid stroke="#e6e6ea" strokeDasharray="2 4" vertical={false} />
              {isNum(min) && isNum(max) && (
                <ReferenceArea
                  y1={Math.max(min, domain[0])}
                  y2={Math.min(max, domain[1])}
                  fill="#f9e2a6"
                  fillOpacity={0.65}
                  stroke="#e5a50f"
                  strokeOpacity={0.4}
                  ifOverflow="hidden"
                  label={{ value: "złoty środek", position: "insideTopRight", fill: "#8f5f06", fontSize: 12 }}
                />
              )}
              <XAxis
                dataKey="t"
                type="number"
                scale="time"
                domain={["dataMin", "dataMax"]}
                tickFormatter={tickLabel}
                stroke="#9a9ba3"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                minTickGap={40}
              />
              <YAxis
                domain={domain}
                stroke="#9a9ba3"
                fontSize={12}
                tickLine={false}
                axisLine={false}
                width={48}
                allowDataOverflow
              />
              <Tooltip
                cursor={{ stroke: "#e5a50f", strokeDasharray: "3 3" }}
                contentStyle={{
                  background: "#ffffff",
                  border: "1px solid #e6e6ea",
                  borderRadius: 12,
                  fontFamily: "var(--font-mono)",
                }}
                labelFormatter={(t) => clockTime(new Date(Number(t)).toISOString())}
                formatter={(v) => [formatValue(metric, Number(v)), meta.label]}
              />
              <Line
                type="monotone"
                dataKey="v"
                stroke="#17181a"
                strokeWidth={2.25}
                dot={false}
                connectNulls
                isAnimationActive={false}
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </Card>
  );
}
