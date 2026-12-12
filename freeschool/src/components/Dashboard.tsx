"use client";
import { AlertTriangle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { useRoomData, useRooms } from "@/hooks/useRoomData";
import { useWeather } from "@/hooks/useWeather";
import { isManual } from "@/lib/balance";
import { api } from "@/lib/client";
import type { MetricKey } from "@/lib/metrics";
import { summarize } from "@/lib/summary";
import type { Settings } from "@/lib/types";
import { Controls } from "./Controls";
import { EventLog } from "./EventLog";
import { Header } from "./Header";
import { BalanceCard } from "./BalanceCard";
import { HistoryChart } from "./HistoryChart";
import { SettingsPanel } from "./SettingsPanel";
import { DashboardSkeleton, LoadFailed, SchemaMissing, WaitingForData } from "./States";
import { Button, Card } from "./ui";
import { WeightsTable } from "./WeightsTable";

interface Health {
  secret_key: boolean;
  slack: boolean;
  auth: boolean;
}

export function Dashboard({ roomId, onUnpair }: { roomId: string; onUnpair: () => void }) {
  const [metric, setMetric] = useState<MetricKey>("co2");
  const router = useRouter();
  const { rooms, error: roomsError } = useRooms();
  const [health, setHealth] = useState<Health | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const now = useNow(1000);
  const weather = useWeather();

  useEffect(() => {
    api<Health>("/api/health").then(setHealth).catch(() => setHealth(null));
  }, []);

  const room = rooms?.find((r) => r.id === roomId) ?? null;
  const data = useRoomData(room?.id ?? null);
  const closeSettings = useCallback(() => setSettingsOpen(false), []);

  const derived = useMemo(
    () => (data.settings ? summarize(data.reading, data.settings) : null),
    [data.settings, data.reading],
  );

  if (roomsError?.kind === "schema") return <SchemaMissing message={roomsError.message} />;
  if (roomsError) return <LoadFailed message={roomsError.message} />;
  if (!rooms) return <DashboardSkeleton />;
  if (!room) return <DeviceGone onUnpair={onUnpair} />;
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

  return (
    <div className="min-h-screen">
      <Header
        name={room.name}
        onBack={onUnpair}
        lastReadingAt={reading?.created_at ?? null}
        now={now}
        live={data.live}
        mode={mode}
        overrideUntil={state.override_until}
        showLogout={Boolean(health?.auth)}
        onSettings={() => setSettingsOpen(true)}
        onLogout={logout}
        weather={weather}
      />

      <div className="mx-auto grid max-w-[1400px] lg:grid-cols-[minmax(0,1fr)_380px]">
        <main className="min-w-0 space-y-4 p-4 md:p-6">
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
          {!reading && <WaitingForData apiKeyHint="<api_key>" />}

          <BalanceCard balance={derived.balance} status={derived.status} low={derived.low} high={derived.high} />
          <WeightsTable reading={reading} settings={settings} status={derived.status} selected={metric} onSelect={setMetric} />
          <HistoryChart roomId={room.id} settings={settings} lastReadingAt={reading?.created_at ?? null} metric={metric} onMetric={setMetric} />
        </main>

        <aside className="border-line bg-card lg:min-h-[calc(100vh-4rem)] lg:border-l">
          <Controls
            roomId={room.id}
            state={state}
            settings={settings}
            led={derived.led}
            overrideActive={overrideActive}
            onState={(s) => data.patch({ state: s })}
            onSettings={(s: Settings) => data.patch({ settings: s })}
          />
          <EventLog events={data.events} now={now} />
        </aside>
      </div>

      {settingsOpen && (
        <SettingsPanel
          key={room.id}
          room={room}
          settings={settings}
          onClose={closeSettings}
          onSettings={(s) => data.patch({ settings: s })}
          onUnpair={onUnpair}
        />
      )}
    </div>
  );
}

function DeviceGone({ onUnpair }: { onUnpair: () => void }) {
  return (
    <main className="mx-auto grid min-h-screen max-w-xl place-items-center px-4">
      <Card className="w-full p-8">
        <h1 className="mb-2 text-2xl font-medium tracking-tight">Nie znajduję tej klasy</h1>
        <p className="mb-6 text-ink-soft">Klasa wybrana w tej przeglądarce została usunięta.</p>
        <Button variant="primary" onClick={onUnpair}>Wybierz klasę</Button>
      </Card>
    </main>
  );
}
