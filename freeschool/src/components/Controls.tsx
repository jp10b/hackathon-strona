"use client";
import { Blinds, Coffee, Fan, Flame, Lightbulb, PersonStanding, RotateCcw, Wind } from "lucide-react";
import { useState } from "react";
import { api, clockTime } from "@/lib/client";
import { statusText } from "@/lib/metrics";
import type { Led, RoomState, Settings } from "@/lib/types";
import { Button, SectionTitle, Segmented, Switch, cx } from "./ui";

const LED_STYLE: Record<Led, { label: string; dot: string }> = {
  green: { label: "Zielony", dot: "bg-[#3f8f52]" },
  yellow: { label: "Żółty", dot: "bg-gold" },
  red: { label: "Czerwony", dot: "bg-high" },
};

export function Controls({
  roomId,
  state,
  settings,
  led,
  overrideActive,
  onState,
  onSettings,
}: {
  roomId: string;
  state: RoomState;
  settings: Settings;
  led: Led;
  overrideActive: boolean;
  onState: (s: RoomState) => void;
  onSettings: (s: Settings) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [blinds, setBlinds] = useState<number | null>(null); // wartość suwaka podczas przeciągania

  async function control(body: Partial<Pick<RoomState, "window_open" | "heating_on" | "blinds_pct" | "fan_on">> & { resume_auto?: boolean }) {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ state: RoomState }>("/api/control", { body: { room_id: roomId, ...body } });
      onState(res.state);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setBlinds(null);
    }
  }

  async function setAuto(auto_mode: boolean) {
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ settings: Settings }>("/api/settings", { method: "PUT", body: { room_id: roomId, auto_mode } });
      onSettings(res.settings);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const blindsValue = blinds ?? state.blinds_pct;

  return (
    <section className="border-b border-line p-5 last:border-b-0">
      <SectionTitle>Sterowanie</SectionTitle>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-line bg-paper px-4 py-3">
        <div>
          <p className="font-medium">Tryb automatyczny</p>
          <p className="text-sm text-ink-soft">
            {!settings.auto_mode
              ? "Wyłączony – sterujesz ręcznie"
              : overrideActive
                ? `Wstrzymany do ${clockTime(state.override_until!)}`
                : "Automat pilnuje złotego środka"}
          </p>
        </div>
        <Switch label="Tryb automatyczny" checked={settings.auto_mode} onChange={setAuto} disabled={busy} />
      </div>

      <dl className="mt-5 space-y-4">
        <Row icon={<Wind className="size-5" />} label="Okno">
          <Segmented
            label="Okno"
            value={state.window_open ? "open" : "closed"}
            disabled={busy}
            onChange={(v) => control({ window_open: v === "open" })}
            options={[
              { value: "closed", label: "Zamknięte" },
              { value: "open", label: "Otwarte" },
            ]}
          />
        </Row>
        <Row icon={<Flame className="size-5" />} label="Ogrzewanie">
          <Segmented
            label="Ogrzewanie"
            value={state.heating_on ? "on" : "off"}
            disabled={busy}
            onChange={(v) => control({ heating_on: v === "on" })}
            options={[
              { value: "off", label: "Wył." },
              { value: "on", label: "Wł." },
            ]}
          />
        </Row>
        <Row icon={<Fan className={cx("size-5", state.fan_on && "animate-spin [animation-duration:1.2s]")} />} label="Wentylator">
          <Segmented
            label="Wentylator"
            value={state.fan_on ? "on" : "off"}
            disabled={busy}
            onChange={(v) => control({ fan_on: v === "on" })}
            options={[
              { value: "off", label: "Wył." },
              { value: "on", label: "Wł." },
            ]}
          />
        </Row>
        <div>
          <div className="mb-2 flex items-center justify-between">
            <dt className="flex items-center gap-2 font-medium text-ink">
              <Blinds className="size-5 text-ink-soft" /> Żaluzje
            </dt>
            <dd className="font-mono text-sm tabular text-ink-soft">
              {blindsValue}% <span className="text-ink-faint">{blindsValue === 0 ? "· odsłonięte" : blindsValue === 100 ? "· zasłonięte" : ""}</span>
            </dd>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={blindsValue}
            disabled={busy}
            aria-label="Żaluzje – procent zasłonięcia"
            onChange={(e) => setBlinds(Number(e.target.value))}
            onPointerUp={() => blinds !== null && blinds !== state.blinds_pct && control({ blinds_pct: blinds })}
            onKeyUp={() => blinds !== null && blinds !== state.blinds_pct && control({ blinds_pct: blinds })}
            className="w-full accent-[var(--color-ink)]"
          />
        </div>
      </dl>

      {overrideActive && settings.auto_mode && (
        <Button variant="primary" className="mt-5 w-full" onClick={() => control({ resume_auto: true })} disabled={busy}>
          <RotateCcw className="size-4" /> Wróć do automatu
        </Button>
      )}
      {error && <p className="mt-3 rounded-lg bg-high-wash px-3 py-2 text-sm text-high">{error}</p>}

      <div className="mt-6 grid grid-cols-3 gap-2 border-t border-line pt-5">
        <Signal
          icon={<Coffee className="size-5" />}
          label="Przerwa"
          value={state.break_signal ? "Czas na przerwę!" : "Praca"}
          tone={state.break_signal ? "text-high" : "text-ink"}
        />
        <Signal
          icon={<PersonStanding className="size-5" />}
          label="Postawa"
          value={state.posture ? statusText("distance_cm", state.posture).split(",")[0] : "–"}
          tone={state.posture === "low" ? "text-low" : state.posture === "high" ? "text-high" : "text-gold-deep"}
        />
        <Signal
          icon={<Lightbulb className="size-5" />}
          label="LED"
          value={
            <span className="inline-flex items-center gap-1.5">
              <span className={cx("size-3 rounded-full", LED_STYLE[led].dot)} />
              {LED_STYLE[led].label}
            </span>
          }
          tone="text-ink"
        />
      </div>
    </section>
  );
}

function Row({ icon, label, children }: { icon: React.ReactNode; label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="flex items-center gap-2 font-medium text-ink">
        <span className="text-ink-soft">{icon}</span>
        {label}
      </dt>
      <dd>{children}</dd>
    </div>
  );
}

function Signal({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: React.ReactNode; tone: string }) {
  return (
    <div className="rounded-lg border border-line bg-paper px-3 py-3">
      <p className="flex items-center gap-1.5 text-xs text-ink-faint">
        {icon}
        {label}
      </p>
      <p className={cx("mt-1 text-sm font-semibold leading-tight", tone)}>{value}</p>
    </div>
  );
}
