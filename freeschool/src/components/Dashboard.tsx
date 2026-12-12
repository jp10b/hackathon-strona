"use client";
import { AlertTriangle } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { useRoomData, useRooms } from "@/hooks/useRoomData";
import { balanceIndex, computeStatuses, isManual, ledColor } from "@/lib/balance";
import { api } from "@/lib/client";
import { publicEnv } from "@/lib/env";
import { METRIC_KEYS, isNum } from "@/lib/metrics";
import type { Room, Settings } from "@/lib/types";
import type { Weight } from "./BalanceScale";
import { Controls } from "./Controls";
import { EventLog } from "./EventLog";
import { Header } from "./Header";
import { Hero } from "./Hero";
import { HistoryChart } from "./HistoryChart";
import { MetricCard } from "./MetricCard";
import { AddRoom, SettingsPanel } from "./SettingsPanel";
import { ConfigError, DashboardSkeleton, LoadFailed, SchemaMissing, WaitingForData } from "./States";
import { Card } from "./ui";

interface Health {
  secret_key: boolean;
  slack: boolean;
  auth: boolean;
}

export function Dashboard() {
  const { missing } = publicEnv();
  if (missing.length) return <ConfigError missing={missing} />;
  return <DashboardInner />;
}

function DashboardInner() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { rooms, error: roomsError, reload: reloadRooms } = useRooms();
  const [health, setHealth] = useState<Health | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const now = useNow(1000);

  useEffect(() => {
    api<Health>("/api/health").then(setHealth).catch(() => setHealth(null));
  }, []);

  const requested = params.get("room");
  const room = rooms?.find((r) => r.id === requested) ?? rooms?.[0] ?? null;
  const data = useRoomData(room?.id ?? null);

  const selectRoom = useCallback(
    (id: string) => router.replace(`${pathname}?room=${id}`, { scroll: false }),
    [router, pathname],
  );
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const derived = useMemo(() => {
    const s = data.settings;
    const r = data.reading;
    if (!s) return null;
    const values = r ?? {};
    const status = computeStatuses(values, s);
    const weights = (side: "low" | "high"): Weight[] =>
      METRIC_KEYS.filter((k) => status[k] === side).map((k) => {
        const v = (values as Record<string, number | null>)[k];
        const min = s[`${k}_min`];
        const max = s[`${k}_max`];
        const span = Math.max(1e-6, max - min);
        const dist = isNum(v) ? (side === "low" ? min - v : v - max) : 0;
        return { key: k, severity: Math.max(0, Math.min(1, dist / span)) };
      });
    return { status, low: weights("low"), high: weights("high"), balance: balanceIndex(status), led: ledColor(status) };
  }, [data.settings, data.reading]);

  if (roomsError?.kind === "schema") return <SchemaMissing message={roomsError.message} />;
  if (roomsError) return <LoadFailed message={roomsError.message} />;
  if (!rooms) return <DashboardSkeleton />;
  if (!room) return <NoRooms onCreated={() => void reloadRooms()} />;
  if (data.error?.kind === "schema") return <SchemaMissing message={data.error.message} />;
  if (!data.loaded || !data.settings || !data.state || !derived) return <DashboardSkeleton />;

  const { settings, state, reading } = data;
  const manual = isManual(settings, state, new Date(now));
  const overrideActive = settings.auto_mode && manual;
  const mode = !settings.auto_mode ? "manual" : overrideActive ? "override" : "auto";

  async function logout() {
    await api("/api/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  function onRoomCreated(r: Room) {
    void reloadRooms().then(() => selectRoom(r.id));
    setSettingsOpen(false);
  }

  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 md:px-8 md:py-8">
      <Header
        rooms={rooms}
        roomId={room.id}
        onRoom={selectRoom}
        lastReadingAt={reading?.created_at ?? null}
        now={now}
        live={data.live}
        mode={mode}
        overrideUntil={state.override_until}
        showLogout={Boolean(health?.auth)}
        onSettings={() => setSettingsOpen(true)}
        onLogout={logout}
      />

      {health && !health.secret_key && (
        <div className="flex items-start gap-3 rounded-xl border border-high/40 bg-high-wash px-4 py-3 text-sm text-high" role="alert">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          <p>
            Serwer nie ma <code className="font-mono">SUPABASE_SECRET_KEY</code> – odczyty z ESP32, sterowanie i ustawienia nie
            zapiszą się. Dodaj klucz secret do <code className="font-mono">.env.local</code> i zrestartuj serwer.
          </p>
        </div>
      )}
      {data.error && (
        <p className="rounded-xl bg-high-wash px-4 py-3 text-sm text-high" role="alert">
          Problem z odświeżeniem danych: {data.error.message}
        </p>
      )}

      <Hero balance={derived.balance} status={derived.status} low={derived.low} high={derived.high} />

      {!reading && <WaitingForData apiKeyHint="<api_key>" />}

      <section aria-label="Wagi" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {METRIC_KEYS.map((k) => (
          <MetricCard
            key={k}
            metric={k}
            value={reading?.[k]}
            min={settings[`${k}_min`]}
            max={settings[`${k}_max`]}
            status={derived.status[k]}
          />
        ))}
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <HistoryChart roomId={room.id} settings={settings} lastReadingAt={reading?.created_at ?? null} />
          <EventLog events={data.events} now={now} />
        </div>
        <div className="lg:sticky lg:top-6">
          <Controls
            roomId={room.id}
            state={state}
            settings={settings}
            led={derived.led}
            overrideActive={overrideActive}
            onState={(s) => data.patch({ state: s })}
            onSettings={(s: Settings) => data.patch({ settings: s })}
          />
        </div>
      </div>

      <footer className="pb-4 pt-2 text-center text-xs text-ink-faint">
        Równowaga w sali · każdy parametr ma dwie skrajności i złoty środek
      </footer>

      {settingsOpen && (
        <SettingsPanel
          key={room.id}
          room={room}
          settings={settings}
          onClose={closeSettings}
          onSettings={(s) => data.patch({ settings: s })}
          onRoomCreated={onRoomCreated}
        />
      )}
    </div>
  );
}

function NoRooms({ onCreated }: { onCreated: () => void }) {
  return (
    <main className="mx-auto grid min-h-screen max-w-xl place-items-center px-4">
      <Card className="w-full p-8">
        <h1 className="mb-2 font-serif text-3xl font-semibold">Brak sal</h1>
        <p className="mb-6 text-ink-soft">Dodaj pierwszą salę – razem z nią powstanie urządzenie z kluczem API.</p>
        <AddRoom onCreated={onCreated} />
      </Card>
    </main>
  );
}
