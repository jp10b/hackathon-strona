"use client";
import { ArrowRight, LogOut, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { useNow } from "@/hooks/useNow";
import { useSchool } from "@/hooks/useSchool";
import { api, relativeTime } from "@/lib/client";
import { METRICS, METRIC_KEYS, statusText } from "@/lib/metrics";
import { summarize } from "@/lib/summary";
import { SchoolModel, type ModelRoom } from "./SchoolModel";
import { LoadFailed, SchemaMissing } from "./States";
import { Button, Card, Skeleton, cx } from "./ui";
import { Wordmark } from "./Wordmark";

const SEGMENT = { low: "bg-low", ok: "bg-gold", high: "bg-high" } as const;

/** Pierwszy ekran po zalogowaniu: model szkoły i lista klas do wyboru. */
export function ClassPicker({ onEnter, onConnect }: { onEnter: (id: string) => void; onConnect: () => void }) {
  const router = useRouter();
  const { rooms, error } = useSchool();
  const now = useNow(5000);

  const list = useMemo(
    () =>
      (rooms ?? []).map((r) => ({
        id: r.room.id,
        name: r.room.name,
        lastAt: r.reading?.created_at ?? null,
        online: r.reading !== null && now - new Date(r.reading.created_at).getTime() < 60_000,
        summary: r.settings ? summarize(r.reading, r.settings) : null,
        state: r.state,
        reading: r.reading,
        settings: r.settings,
      })),
    [rooms, now],
  );

  async function logout() {
    await api("/api/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  if (error?.kind === "schema") return <SchemaMissing message={error.message} />;
  if (error && !rooms) return <LoadFailed message={error.message} />;

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-20 border-b border-line bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-3 px-4 md:px-6">
          <Wordmark className="h-6" />
          <div className="ml-auto flex items-center gap-2">
            <Button onClick={onConnect}>
              <Plus className="size-4" /> Połącz urządzenie
            </Button>
            <button type="button" onClick={logout} className="grid size-9 place-items-center rounded-lg text-ink-soft hover:bg-paper-deep hover:text-ink" aria-label="Wyloguj">
              <LogOut className="size-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1400px] p-4 md:p-6">
        <h1 className="text-3xl font-medium tracking-[-0.03em] md:text-4xl">Wybierz klasę</h1>
        <p className="mt-2 text-lg text-ink-soft">Kliknij klasę na modelu albo na liście, żeby zobaczyć jej wagi i sterowanie.</p>

        <div className="mt-6 grid items-start gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
          <section aria-label="Model szkoły" className="blueprint min-h-[420px] overflow-hidden rounded-xl lg:sticky lg:top-20 lg:h-[calc(100vh-13rem)]">
            {rooms ? <SchoolModel rooms={list satisfies ModelRoom[]} onEnter={onEnter} /> : null}
          </section>

          <section aria-label="Klasy" className="space-y-3">
            {!rooms && Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-28" />)}
            {rooms && list.length === 0 && (
              <Card className="p-6">
                <h2 className="text-lg font-medium">Nie ma jeszcze żadnej klasy</h2>
                <p className="mt-1 text-ink-soft">Połącz pierwsze urządzenie przez Wi-Fi, a klasa pojawi się tutaj.</p>
                <Button variant="primary" className="mt-4" onClick={onConnect}>
                  <Plus className="size-4" /> Połącz urządzenie
                </Button>
              </Card>
            )}
            {list.map((r) => {
              const s = r.summary;
              const off = s ? [...s.low, ...s.high] : [];
              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onEnter(r.id)}
                  className="group block w-full rounded-xl border border-line bg-card p-5 text-left shadow-[0_1px_2px_rgb(23_24_26/0.04)] transition-colors hover:border-ink-faint"
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0">
                      <h2 className="truncate text-xl font-medium tracking-tight">{r.name}</h2>
                      <p className="mt-1 flex items-center gap-2 text-sm text-ink-soft">
                        <span className={cx("size-2 rounded-full", r.online ? "bg-[#22a55b]" : "bg-ink-faint")} />
                        {r.online ? "online" : "offline"} · odczyt {relativeTime(r.lastAt, now)}
                      </p>
                    </div>
                    <p className="shrink-0 tabular leading-none tracking-[-0.04em]">
                      <span className="text-4xl font-medium">{s?.balance ?? "–"}</span>
                      {s?.balance != null && <span className="text-lg text-ink-faint">%</span>}
                    </p>
                  </div>
                  <div className="mt-4 flex gap-1" aria-hidden>
                    {METRIC_KEYS.map((k) => {
                      const st = s?.status[k] ?? null;
                      return <span key={k} className={cx("h-1.5 flex-1 rounded-full", st ? SEGMENT[st] : "bg-paper-deep")} />;
                    })}
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3 text-sm">
                    <span className={off.length ? "text-high" : "text-ink-soft"}>
                      {!s || s.balance === null
                        ? "Brak odczytów"
                        : off.length === 0
                          ? "Wszystkie wagi w złotym środku"
                          : off
                              .slice(0, 2)
                              .map((w) => `${METRICS[w.key].label}: ${statusText(w.key, s.status[w.key]).split(",")[0].toLowerCase()}`)
                              .join(" · ")}
                    </span>
                    <span className="flex shrink-0 items-center gap-1 font-medium">
                      Otwórz <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
                    </span>
                  </div>
                </button>
              );
            })}
          </section>
        </div>
      </main>
    </div>
  );
}
