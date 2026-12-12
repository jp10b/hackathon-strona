"use client";
import { ArrowRight, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { LiquidGlass } from "@/app/(landing)/components/liquid-glass";
import { useNow } from "@/hooks/useNow";
import { useSchool } from "@/hooks/useSchool";
import { api, relativeTime } from "@/lib/client";
import { formatValue, statusText, type MetricKey } from "@/lib/metrics";
import { summarize } from "@/lib/summary";
import type { Reading } from "@/lib/types";
import { SchoolPlan, type PlanTone } from "./SchoolPlan";
import { LoadFailed, SchemaMissing } from "./States";
import { cx } from "./ui";
import { Wordmark } from "./Wordmark";

const TEXT_ON_BLUE: Record<PlanTone, string> = { ok: "text-white/85", low: "text-[#b5d0ff]", high: "text-[#ffab97]", offline: "text-white/75" };
const TEXT_ON_WHITE: Record<PlanTone, string> = { ok: "text-ink-soft", low: "text-[#1d4fd8]", high: "text-[#b02e18]", offline: "text-ink-soft" };

/** Pierwszy ekran po zalogowaniu: plan szkoły na całym ekranie i lista klas do wyboru. */
export function ClassPicker({ onEnter, onConnect }: { onEnter: (id: string) => void; onConnect: () => void }) {
  const router = useRouter();
  const { rooms, error } = useSchool();
  const now = useNow(5000);

  const [active, setActive] = useState<string | null>(null);

  const list = useMemo(
    () =>
      (rooms ?? []).map(({ room, reading, settings, state }) => {
        const base = { id: room.id, name: room.name, state };
        if (!reading) return { ...base, tone: "offline" as PlanTone, text: "Brak odczytów" };
        if (now - new Date(reading.created_at).getTime() >= 60_000)
          return { ...base, tone: "offline" as PlanTone, text: `Ostatni odczyt ${relativeTime(reading.created_at, now)}` };
        const s = settings ? summarize(reading, settings) : null;
        if (!s || s.balance === null) return { ...base, tone: "offline" as PlanTone, text: "Brak odczytów" };
        // najdalej od normy na początku
        const off = [...s.high.map((w) => ({ ...w, status: "high" as const })), ...s.low.map((w) => ({ ...w, status: "low" as const }))].sort(
          (a, b) => b.severity - a.severity,
        );
        if (!off.length) return { ...base, tone: "ok" as PlanTone, text: "Wszystko w normie" };
        return { ...base, tone: (s.high.length ? "high" : "low") as PlanTone, text: describe(off, reading) };
      }),
    [rooms, now],
  );

  async function logout() {
    await api("/api/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  if (error?.kind === "schema") return <SchemaMissing message={error.message} />;
  if (error && !rooms) return <LoadFailed message={error.message} />;

  const action = "flex h-10 items-center gap-2 whitespace-nowrap rounded-lg px-3 text-[15px] font-medium transition-colors hover:bg-white/15";

  return (
    <div className="blueprint-sheet flex min-h-dvh flex-col text-white [&_:focus-visible]:outline-white lg:h-dvh">
      <header className="relative z-10 flex items-center justify-between gap-3 px-4 pt-4 md:px-12 md:pt-6">
        <Link href="/" className="rounded-lg py-2" aria-label="freeschool, strona główna">
          <Wordmark className="h-6 md:h-7" />
        </Link>
        <div className="-mr-3 flex items-center md:gap-2">
          <button type="button" onClick={onConnect} className={action} aria-label="Połącz urządzenie">
            <Plus className="size-[18px]" /> Połącz<span className="-ml-1 hidden sm:inline"> urządzenie</span>
          </button>
          <button type="button" onClick={logout} className={action} aria-label="Wyloguj">
            <LogOut className="size-[18px]" />
          </button>
        </div>
      </header>

      <main className="flex min-h-0 flex-1 flex-col lg:grid lg:grid-cols-[372px_minmax(0,1fr)] lg:grid-rows-[auto_minmax(0,1fr)]">
        {/* szklany panel pod nagłówkiem i listą klas (tylko szeroki ekran) */}
        <div aria-hidden className="relative isolate col-start-1 row-span-2 row-start-1 mb-6 ml-6 mt-3 hidden rounded-[28px] lg:block">
          <LiquidGlass radius={28} bezel={20} refraction={52} className="glass-blue absolute inset-0 -z-10 rounded-[inherit]" />
        </div>

        <h1 className="relative whitespace-nowrap px-4 pt-6 text-4xl font-medium tracking-[-0.035em] md:px-12 md:text-[44px] md:leading-[1.2] lg:col-start-1 lg:row-start-1 lg:pr-0 lg:pt-9">
          Wybierz klasę
        </h1>

        <div className="relative h-[44vh] min-h-72 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:h-auto lg:min-h-0">
          {rooms && <SchoolPlan rooms={list} active={active} onActive={setActive} onEnter={onEnter} />}
        </div>

        <div className="relative min-h-0 pb-8 md:px-8 lg:col-start-1 lg:row-start-2 lg:mb-6 lg:overflow-y-auto lg:pb-4 lg:pr-2 lg:pt-5">
          {!rooms && (
            <div className="space-y-3 px-4" role="status" aria-label="Wczytywanie klas">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="h-20 animate-pulse rounded-xl bg-white/10" />
              ))}
            </div>
          )}
          {rooms && list.length === 0 && (
            <div className="px-4">
              <p className="text-lg text-white/90">Nie ma jeszcze żadnej klasy. Połącz pierwsze urządzenie przez Wi-Fi, a klasa pojawi się tutaj.</p>
              <button type="button" onClick={onConnect} className="mt-5 flex h-11 items-center gap-2 rounded-lg bg-white px-4 font-medium text-ink hover:bg-white/90">
                <Plus className="size-[18px]" /> Połącz urządzenie
              </button>
            </div>
          )}
          <ul>
            {list.map((r, i) => {
              const on = active === r.id;
              const line = i > 0 && !on && active !== list[i - 1].id;
              return (
                <li key={r.id} className="relative">
                  {line && <span aria-hidden className="absolute inset-x-4 top-0 h-px bg-white/25" />}
                  <button
                    type="button"
                    onClick={() => onEnter(r.id)}
                    onPointerEnter={(e) => e.pointerType === "mouse" && setActive(r.id)}
                    onPointerLeave={() => setActive(null)}
                    onFocus={() => setActive(r.id)}
                    onBlur={() => setActive(null)}
                    className={cx(
                      "flex w-full items-center gap-3 rounded-[14px] px-4 py-5 text-left transition-colors duration-150 focus-visible:-outline-offset-4",
                      on && "bg-white text-ink focus-visible:outline-[#1a4296]!",
                    )}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-2xl font-medium tracking-[-0.02em]">{r.name}</span>
                      <span className={cx("mt-1 block", on ? TEXT_ON_WHITE[r.tone] : TEXT_ON_BLUE[r.tone])}>{r.text}</span>
                    </span>
                    <ArrowRight aria-hidden className={cx("size-6 shrink-0 transition-opacity", on ? "opacity-100" : "opacity-0 [@media(hover:none)]:opacity-70")} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </main>
    </div>
  );
}

/** „Duszno i za gorąco”, „Za głośno, 72 dB”, „Za zimno, duszno i 2 inne” */
function describe(off: { key: MetricKey; status: "low" | "high" }[], reading: Reading): string {
  const texts = off.map((o) => statusText(o.key, o.status).split(",")[0]);
  const rest = texts.slice(1).map((t) => t.toLowerCase());
  if (texts.length === 1) return `${texts[0]}, ${formatValue(off[0].key, reading[off[0].key])}`;
  if (texts.length === 2) return `${texts[0]} i ${rest[0]}`;
  if (texts.length === 3) return `${texts[0]}, ${rest[0]} i ${rest[1]}`;
  return `${texts[0]}, ${rest[0]} i ${texts.length - 2} ${texts.length - 2 < 5 ? "inne" : "innych"}`;
}
