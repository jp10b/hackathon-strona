"use client";
import { AlertTriangle, ChevronRight } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNow } from "@/hooks/useNow";
import { useHardware } from "@/hooks/useHardware";
import { useStoredFlag } from "@/hooks/useStoredFlag";
import { useRoomData, useRooms } from "@/hooks/useRoomData";
import { useWeather } from "@/hooks/useWeather";
import { isManual } from "@/lib/balance";
import { api } from "@/lib/client";
import { savePairing } from "@/lib/pairing";
import { summarize } from "@/lib/summary";
import type { RoomState, Settings } from "@/lib/types";
import { Board } from "./board/Board";
import type { ControlBody, NodeId, RoomActions } from "./board/graph";
import { Inspector } from "./board/Inspector";
import { Header } from "./Header";
import { SettingsPanel } from "./SettingsPanel";
import { DashboardSkeleton, LoadFailed, SchemaMissing } from "./States";
import { Button, Card, cx } from "./ui";

interface Health {
  secret_key: boolean;
  slack: boolean;
  auth: boolean;
}

export function Dashboard({ roomId, onUnpair }: { roomId: string; onUnpair: () => void }) {
  const [selected, setSelected] = useState<NodeId | null>(null);
  const [panelHidden, setPanelHidden] = useStoredFlag("freeschool-panel-hidden");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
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
  const hardware = useHardware(room?.id ?? null);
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

  // schowany panel wysuwa się tylko na czas zaznaczenia – tam są szczegóły i sterowanie
  const panelOpen = !panelHidden || selected !== null;
  function togglePanel() {
    setPanelHidden(panelOpen);
    if (panelOpen) setSelected(null);
  }

  const { settings, state, reading } = data;
  const manual = isManual(settings, state, new Date(now));
  const overrideActive = settings.auto_mode && manual;
  const mode = !settings.auto_mode ? "manual" : overrideActive ? "override" : "auto";

  // online: świeży odczyt albo płytka połączona przez most na komputerze (bez pomiarów)
  const online = (reading !== null && now - new Date(reading.created_at).getTime() < 60_000) || hardware.online;

  /** Jeden zapis naraz; błąd pokazujemy na tablicy. */
  async function run<T>(call: () => Promise<T>, apply: (res: T) => void): Promise<string | null> {
    setBusy(true);
    setActionError(null);
    try {
      apply(await call());
      return null;
    } catch (e) {
      const message = (e as Error).message;
      setActionError(message);
      return message;
    } finally {
      setBusy(false);
    }
  }
  const actions: RoomActions = {
    busy,
    error: actionError,
    control: async (body: ControlBody) => {
      await run(
        () => api<{ state: RoomState }>("/api/control", { body: { room_id: roomId, ...body } }),
        (res) => data.patch({ state: res.state }),
      );
    },
    saveSettings: (patch: Partial<Settings>) =>
      run(
        () => api<{ settings: Settings }>("/api/settings", { method: "PUT", body: { room_id: roomId, ...patch } }),
        (res) => data.patch({ settings: res.settings }),
      ),
  };
  const shared = {
    reading,
    settings,
    state,
    summary: derived,
    weather,
    online,
    live: data.live,
    mode,
    now,
    slackReady: health?.slack ?? true,
    actions,
    selected,
    onSelect: setSelected,
  } as const;

  async function logout() {
    await api("/api/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-dvh flex-col bg-paper lg:h-dvh lg:flex-row lg:overflow-hidden">
      <div className={cx("relative min-w-0 shrink-0 lg:h-auto lg:flex-1 lg:shrink", panelOpen ? "h-[72dvh]" : "h-dvh")}>
        <Board {...shared} className="h-full" />
        <Header
          room={room}
          rooms={rooms}
          onSwitch={(id) => {
            setSelected(null);
            savePairing({ roomId: id, connected: true });
          }}
          onBack={onUnpair}
          online={online}
          lastReadingAt={reading?.created_at ?? null}
          now={now}
          mode={mode}
          overrideUntil={state.override_until}
          showLogout={Boolean(health?.auth)}
          onMode={() => setSelected("auto")}
          onSettings={() => setSettingsOpen(true)}
          onLogout={logout}
          weather={weather}
        />
        {(data.error || (health && !health.secret_key)) && (
          <div className="absolute inset-x-4 top-20 z-10 mx-auto flex max-w-2xl items-start gap-3 rounded-xl border border-high/40 bg-high-wash px-4 py-3 text-sm text-high" role="alert">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <p>
              {data.error ? (
                `Problem z odświeżeniem danych: ${data.error.message}`
              ) : (
                <>
                  Serwer nie ma <code className="font-mono">SUPABASE_SECRET_KEY</code> – sterowanie i ustawienia nie zapiszą się. Dodaj klucz do{" "}
                  <code className="font-mono">.env.local</code> i zrestartuj serwer.
                </>
              )}
            </p>
          </div>
        )}
        <button
          type="button"
          onClick={togglePanel}
          aria-expanded={panelOpen}
          aria-controls="room-panel"
          aria-label={panelOpen ? "Schowaj panel" : "Pokaż panel"}
          title={panelOpen ? "Schowaj panel" : "Pokaż panel"}
          className="absolute bottom-4 right-4 z-10 grid size-10 place-items-center rounded-full border border-line bg-card text-ink-soft shadow-[0_1px_2px_rgb(23_24_26/0.05),0_6px_16px_-10px_rgb(23_24_26/0.3)] transition-colors hover:bg-paper-deep hover:text-ink lg:bottom-auto lg:right-0 lg:top-1/2 lg:h-16 lg:w-7 lg:-translate-y-1/2 lg:rounded-l-xl lg:rounded-r-none lg:border-r-0"
        >
          <ChevronRight aria-hidden className={cx("size-4 transition-transform", panelOpen ? "rotate-90 lg:rotate-0" : "-rotate-90 lg:rotate-180")} />
        </button>
      </div>
      <aside
        id="room-panel"
        inert={!panelOpen}
        className={cx(
          "border-t border-line bg-paper-deep lg:my-3 lg:w-[372px] lg:shrink-0 lg:overflow-y-auto lg:rounded-2xl lg:border lg:shadow-[0_8px_30px_-16px_rgb(23_24_26/0.3)] lg:transition-[margin,visibility] lg:duration-300 lg:ease-out motion-reduce:transition-none",
          panelOpen ? "lg:mr-3" : "max-lg:hidden lg:invisible lg:mr-[-372px]",
        )}
      >
        <Inspector {...shared} roomId={room.id} events={data.events} onSettings={() => setSettingsOpen(true)} />
      </aside>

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
