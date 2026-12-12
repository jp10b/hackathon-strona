"use client";
import { ArrowRight, Box, MousePointerClick, Plus, Scale, X } from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState } from "react";
import { tiltFor } from "@/components/BalanceScale";
import { AddRoom } from "@/components/SettingsPanel";
import { ConfigError, LoadFailed, SchemaMissing } from "@/components/States";
import { Card, Skeleton, cx } from "@/components/ui";
import { useNow } from "@/hooks/useNow";
import { useSchool } from "@/hooks/useSchool";
import { useWeather } from "@/hooks/useWeather";
import { relativeTime } from "@/lib/client";
import { publicEnv } from "@/lib/env";
import { METRICS, METRIC_KEYS, statusText } from "@/lib/metrics";
import { summarize } from "@/lib/summary";
import { TONE_COLOR, toneOf, type SceneRoom, type Tone } from "./SchoolScene";

const SchoolScene = dynamic(() => import("./SchoolScene"), {
  ssr: false,
  loading: () => <SceneLoading />,
});

const TONE_LABEL: Record<Tone, string> = {
  ok: "w równowadze",
  low: "przechył: za mało",
  high: "przechył: za dużo",
  mixed: "napięcie w obie strony",
  offline: "brak odczytów",
};

export function SchoolView() {
  const { missing } = publicEnv();
  if (missing.length) return <ConfigError missing={missing} />;
  return <SchoolInner />;
}

function SchoolInner() {
  const router = useRouter();
  const { rooms, error } = useSchool();
  const now = useNow(5000);
  const weather = useWeather();
  const [adding, setAdding] = useState(false);

  const scene: SceneRoom[] = useMemo(
    () =>
      (rooms ?? []).map((r) => ({
        id: r.room.id,
        name: r.room.name,
        settings: r.settings,
        state: r.state,
        reading: r.reading,
        summary: r.settings ? summarize(r.reading, r.settings) : null,
        online: r.reading !== null && now - new Date(r.reading.created_at).getTime() < 60_000,
      })),
    [rooms, now],
  );

  const enter = useCallback((id: string) => router.push(`/sala/${id}`), [router]);

  if (error?.kind === "schema") return <SchemaMissing message={error.message} />;
  if (error && !rooms) return <LoadFailed message={error.message} />;

  const live = scene.filter((r) => r.online && r.summary?.balance !== null);
  const avg = live.length ? Math.round(live.reduce((s, r) => s + (r.summary!.balance ?? 0), 0) / live.length) : null;
  const worst = live.length ? live.reduce((a, b) => ((a.summary!.balance ?? 100) <= (b.summary!.balance ?? 100) ? a : b)) : null;
  const schoolTilt = live.reduce((s, r) => s + tiltFor(r.summary!.low, r.summary!.high), 0) / Math.max(1, live.length);

  return (
    <div className="relative mx-auto max-w-[1440px] px-4 py-6 md:px-8 md:py-8">
      {/* nagłówek */}
      <header className="flex flex-wrap items-center gap-4">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-full bg-ink text-gold-soft">
            <Scale className="size-5" strokeWidth={1.8} />
          </span>
          <div className="leading-tight">
            <p className="font-serif text-2xl font-semibold">Równowaga</p>
            <p className="text-xs text-ink-faint">złoty środek w klasie</p>
          </div>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAdding((v) => !v)}
            className="inline-flex items-center gap-2 rounded-full border border-line bg-card px-4 py-2 text-sm font-medium hover:border-ink-faint"
          >
            {adding ? <X className="size-4" /> : <Plus className="size-4" />} {adding ? "Zamknij" : "Dodaj salę"}
          </button>
        </div>
      </header>

      {adding && (
        <Card className="mt-4 max-w-xl p-5 animate-rise">
          <AddRoom onCreated={() => setAdding(false)} />
        </Card>
      )}

      {/* tytuł + liczby szkoły */}
      <section className="mt-8 grid items-end gap-6 lg:grid-cols-[minmax(0,1fr)_auto]">
        <div>
          <p className="flex items-center gap-2 text-sm font-medium text-gold-deep">
            <span className="h-px w-8 bg-gold" /> Szkoła na żywo
          </p>
          <h1 className="mt-3 max-w-3xl font-serif text-[clamp(2.4rem,5.5vw,4.6rem)] font-semibold leading-[1.02] text-ink">
            {rooms ? `${scene.length} ${plural(scene.length)},` : "Sale,"}{" "}
            <span className="italic text-gold-deep">jeden złoty środek.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-lg text-ink-soft">
            Każda sala to makieta, która żyje danymi z ESP32: okna się otwierają, kaloryfery świecą, a nad salą
            przechyla się waga. Kliknij salę, żeby wejść do środka.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <Stat label="Średnia równowaga" value={avg === null ? "–" : `${avg}%`} accent />
          <Stat label="Sale online" value={rooms ? `${live.length}/${scene.length}` : "–"} />
          <Stat
            label="Na zewnątrz"
            value={weather ? `${weather.temperature.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} °C` : "–"}
          />
          <Stat
            label="Wymaga uwagi"
            value={worst && (worst.summary!.balance ?? 100) < 90 ? worst.name : "nic"}
            tone={worst && (worst.summary!.balance ?? 100) < 60 ? "high" : undefined}
          />
        </div>
      </section>

      {/* makieta 3D */}
      <section
        aria-label="Makieta szkoły"
        className="relative mt-8 overflow-hidden rounded-[28px] border border-line bg-[radial-gradient(ellipse_at_50%_35%,#fbf3dc_0%,#f1e8d3_45%,#e6dcc4_100%)] shadow-[0_30px_80px_-40px_rgb(60_45_20/0.55)]"
      >
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 h-40 bg-gradient-to-b from-white/50 to-transparent"
        />
        <div className="relative h-[380px] sm:h-[min(72vh,760px)] sm:min-h-[420px]">
          {rooms ? scene.length ? <SchoolScene rooms={scene} onEnter={enter} /> : <EmptySchool onAdd={() => setAdding(true)} /> : <SceneLoading />}
        </div>

        {/* legenda */}
        <div className="pointer-events-none absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-3">
          <ul className="flex flex-wrap gap-2 text-xs">
            {(["ok", "low", "high", "offline"] as Tone[]).map((t) => (
              <li key={t} className="flex items-center gap-1.5 rounded-full bg-card/85 px-2.5 py-1 text-ink-soft backdrop-blur">
                <span className="size-2.5 rounded-sm" style={{ background: TONE_COLOR[t] }} />
                {TONE_LABEL[t]}
              </li>
            ))}
          </ul>
          <p className="hidden items-center gap-1.5 rounded-full bg-ink/80 px-3 py-1.5 text-xs text-card backdrop-blur sm:flex">
            <MousePointerClick className="size-3.5" /> kliknij salę · przeciągnij, by obrócić
          </p>
        </div>

        {live.length > 0 && Math.abs(schoolTilt) > 0.5 && (
          <p className="pointer-events-none absolute right-4 top-4 rounded-full bg-card/85 px-3 py-1.5 text-xs text-ink-soft backdrop-blur">
            Szkoła przechyla się w stronę:{" "}
            <strong style={{ color: TONE_COLOR[schoolTilt > 0 ? "high" : "low"] }}>{schoolTilt > 0 ? "za dużo" : "za mało"}</strong>
          </p>
        )}
      </section>

      {/* karty sal */}
      <section aria-label="Sale" className="mt-8 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {!rooms &&
          Array.from({ length: 5 }, (_, i) => <Skeleton key={i} className="h-56" />)}
        {scene.map((r) => (
          <RoomCard key={r.id} room={r} now={now} isWorst={worst?.id === r.id && (r.summary?.balance ?? 100) < 90} />
        ))}
      </section>

      <footer className="pb-4 pt-10 text-center text-xs text-ink-faint">
        Równowaga w sali · każdy parametr ma dwie skrajności i złoty środek
      </footer>
    </div>
  );
}

function plural(n: number) {
  if (n === 1) return "sala";
  const d = n % 10;
  const t = n % 100;
  return d >= 2 && d <= 4 && (t < 12 || t > 14) ? "sale" : "sal";
}

function Stat({ label, value, accent, tone }: { label: string; value: string; accent?: boolean; tone?: "high" }) {
  return (
    <div
      className={cx(
        "min-w-[150px] rounded-2xl border px-4 py-3",
        accent ? "border-gold/50 bg-gold-wash" : tone === "high" ? "border-high/40 bg-high-wash" : "border-line bg-card/80",
      )}
    >
      <p className="text-xs text-ink-faint">{label}</p>
      <p
        className={cx(
          "mt-0.5 truncate font-mono text-2xl font-semibold tabular",
          accent ? "text-gold-deep" : tone === "high" ? "text-high" : "text-ink",
        )}
      >
        {value}
      </p>
    </div>
  );
}

function RoomCard({ room, now, isWorst }: { room: SceneRoom; now: number; isWorst: boolean }) {
  const tone = toneOf(room);
  const s = room.summary;
  const off = s ? [...s.low, ...s.high] : [];
  return (
    <Link
      href={`/sala/${room.id}`}
      className="group relative flex flex-col overflow-hidden rounded-2xl border border-line bg-card/90 p-5 transition-all hover:-translate-y-1 hover:shadow-[0_20px_40px_-24px_rgb(60_45_20/0.6)]"
    >
      <span aria-hidden className="absolute inset-x-0 top-0 h-1.5" style={{ background: TONE_COLOR[tone] }} />
      <div className="flex items-start justify-between gap-2">
        <h2 className="font-serif text-xl font-semibold">{room.name}</h2>
        {isWorst && <span className="rounded-full bg-high-wash px-2 py-0.5 text-[11px] font-medium text-high">wymaga uwagi</span>}
      </div>
      <p className="mt-0.5 flex items-center gap-1.5 text-xs text-ink-faint">
        <span className="size-1.5 rounded-full" style={{ background: room.online ? "#3f8f52" : "#a59c8b" }} />
        {room.online ? "online" : "offline"} · {relativeTime(room.reading?.created_at, now)}
      </p>

      <p className="mt-4 font-mono text-4xl font-semibold tabular" style={{ color: TONE_COLOR[tone] }}>
        {s?.balance ?? "–"}
        {s?.balance !== null && s?.balance !== undefined && <span className="text-xl">%</span>}
      </p>
      <p className="text-sm text-ink-soft">{TONE_LABEL[tone]}</p>

      {/* 8 wag jako kropki */}
      <div className="mt-4 flex gap-1" aria-label="Stan wag">
        {METRIC_KEYS.map((k) => {
          const st = s?.status[k] ?? null;
          return (
            <span
              key={k}
              title={`${METRICS[k].label}: ${statusText(k, st)}`}
              className="h-2 flex-1 rounded-full"
              style={{ background: st === "low" ? "#36668f" : st === "high" ? "#c24a26" : st === "ok" ? "#d9b866" : "#ddd3bd" }}
            />
          );
        })}
      </div>

      <p className="mt-3 min-h-[2.5rem] text-sm leading-snug text-ink-soft">
        {off.length === 0
          ? room.online
            ? "Wszystkie wagi w złotym środku."
            : "Czekam na odczyty z ESP32."
          : off
              .slice(0, 2)
              .map((w) => statusText(w.key, s!.status[w.key]).split(",")[0])
              .join(" · ")}
      </p>

      <span className="mt-auto inline-flex items-center gap-1.5 pt-3 text-sm font-medium text-ink group-hover:text-gold-deep">
        Wejdź do sali <ArrowRight className="size-4 transition-transform group-hover:translate-x-1" />
      </span>
    </Link>
  );
}

function SceneLoading() {
  return (
    <div className="grid h-full place-items-center">
      <div className="flex flex-col items-center gap-3 text-ink-faint">
        <Box className="size-8 animate-pulse text-gold" />
        <p className="text-sm">Buduję makietę szkoły…</p>
      </div>
    </div>
  );
}

function EmptySchool({ onAdd }: { onAdd: () => void }) {
  return (
    <div className="grid h-full place-items-center">
      <button type="button" onClick={onAdd} className="rounded-full bg-ink px-5 py-2.5 text-card">
        Dodaj pierwszą salę
      </button>
    </div>
  );
}
