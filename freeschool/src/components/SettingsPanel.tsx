"use client";
import { Check, Copy, Eye, EyeOff, Plus, Send, X } from "lucide-react";
import { useEffect, useState } from "react";
import { api, relativeTime } from "@/lib/client";
import { METRICS, METRIC_KEYS, type MetricKey } from "@/lib/metrics";
import type { Device, Room, Settings } from "@/lib/types";
import { Button, Switch, cx } from "./ui";

type Draft = Record<string, string | boolean>;

const EXTRA_FIELDS: { key: keyof Settings; label: string; unit: string; step: number }[] = [
  { key: "temperature_hyst", label: "Histereza temperatury", unit: "°C", step: 0.1 },
  { key: "co2_hyst", label: "Histereza CO₂", unit: "ppm", step: 10 },
  { key: "break_after_min", label: "Przerwa po (bez ruchu)", unit: "min", step: 1 },
  { key: "alert_cooldown_min", label: "Odstęp między alertami", unit: "min", step: 1 },
  { key: "override_minutes", label: "Sterowanie ręczne trwa", unit: "min", step: 1 },
];

function toDraft(s: Settings): Draft {
  const d: Draft = {};
  for (const k of METRIC_KEYS) {
    d[`${k}_min`] = String(s[`${k}_min`]);
    d[`${k}_max`] = String(s[`${k}_max`]);
  }
  for (const f of EXTRA_FIELDS) d[f.key] = String(s[f.key]);
  d.slack_alerts = s.slack_alerts;
  return d;
}

export function SettingsPanel({
  room,
  settings,
  onClose,
  onSettings,
  onRoomCreated,
}: {
  room: Room;
  settings: Settings;
  onClose: () => void;
  onSettings: (s: Settings) => void;
  onRoomCreated: (room: Room) => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(settings));
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const body: Record<string, unknown> = { room_id: room.id };
    for (const [k, v] of Object.entries(draft)) {
      if (typeof v === "boolean") body[k] = v;
      else {
        const n = Number(v.replace(",", "."));
        if (v.trim() === "" || !Number.isFinite(n)) {
          setMsg({ ok: false, text: `Niepoprawna liczba w polu ${k}` });
          return;
        }
        body[k] = n;
      }
    }
    setSaving(true);
    setMsg(null);
    try {
      const res = await api<{ settings: Settings }>("/api/settings", { method: "PUT", body });
      onSettings(res.settings);
      setDraft(toDraft(res.settings));
      setMsg({ ok: true, text: "Zapisano progi złotego środka." });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  const set = (k: string, v: string | boolean) => setDraft((d) => ({ ...d, [k]: v }));
  const invalid = (k: MetricKey) => Number(String(draft[`${k}_min`]).replace(",", ".")) >= Number(String(draft[`${k}_max`]).replace(",", "."));

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <button type="button" aria-label="Zamknij ustawienia" className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-xl flex-col overflow-y-auto bg-paper shadow-2xl animate-rise">
        <header className="sticky top-0 z-10 flex items-center justify-between border-b border-line bg-paper/95 px-6 py-4 backdrop-blur">
          <div>
            <p className="text-sm text-ink-faint">Ustawienia sali</p>
            <h2 id="settings-title" className="font-serif text-2xl font-semibold">{room.name}</h2>
          </div>
          <button type="button" onClick={onClose} className="rounded-full p-2 hover:bg-paper-deep" aria-label="Zamknij">
            <X className="size-5" />
          </button>
        </header>

        <div className="space-y-10 px-6 py-6">
          <form onSubmit={save} className="space-y-6">
            <section>
              <h3 className="font-serif text-lg font-semibold">Złoty środek</h3>
              <p className="mb-3 text-sm text-ink-soft">Poniżej minimum – skrajność 1, powyżej maksimum – skrajność 2.</p>
              <div className="overflow-hidden rounded-xl border border-line bg-card">
                <div className="grid grid-cols-[1fr_6rem_6rem] gap-2 border-b border-line px-4 py-2 text-xs font-medium text-ink-faint">
                  <span>Waga</span>
                  <span>min</span>
                  <span>max</span>
                </div>
                {METRIC_KEYS.map((k) => (
                  <div key={k} className={cx("grid grid-cols-[1fr_6rem_6rem] items-center gap-2 px-4 py-2 odd:bg-paper/50", invalid(k) && "bg-high-wash")}>
                    <label htmlFor={`${k}_min`} className="text-sm">
                      {METRICS[k].label} <span className="text-ink-faint">({METRICS[k].unit})</span>
                    </label>
                    <NumInput id={`${k}_min`} value={String(draft[`${k}_min`])} onChange={(v) => set(`${k}_min`, v)} invalid={invalid(k)} />
                    <NumInput id={`${k}_max`} value={String(draft[`${k}_max`])} onChange={(v) => set(`${k}_max`, v)} invalid={invalid(k)} aria-label={`${METRICS[k].label} maksimum`} />
                  </div>
                ))}
              </div>
            </section>

            <section>
              <h3 className="mb-3 font-serif text-lg font-semibold">Automat i alerty</h3>
              <div className="space-y-2 rounded-xl border border-line bg-card p-4">
                {EXTRA_FIELDS.map((f) => (
                  <div key={f.key} className="flex items-center justify-between gap-3">
                    <label htmlFor={f.key} className="text-sm">{f.label}</label>
                    <div className="flex items-center gap-2">
                      <NumInput id={f.key} value={String(draft[f.key])} onChange={(v) => set(f.key, v)} step={f.step} />
                      <span className="w-8 text-sm text-ink-faint">{f.unit}</span>
                    </div>
                  </div>
                ))}
                <div className="flex items-center justify-between gap-3 pt-2">
                  <span className="text-sm">Alerty na Slacku</span>
                  <Switch label="Alerty na Slacku" checked={Boolean(draft.slack_alerts)} onChange={(v) => set("slack_alerts", v)} />
                </div>
              </div>
            </section>

            <div className="flex items-center gap-3">
              <Button type="submit" variant="primary" disabled={saving}>{saving ? "Zapisuję…" : "Zapisz ustawienia"}</Button>
              {msg && <p className={cx("text-sm", msg.ok ? "text-gold-deep" : "text-high")}>{msg.text}</p>}
            </div>
          </form>

          <Devices roomId={room.id} />
          <ReportSender roomId={room.id} />
          <AddRoom onCreated={onRoomCreated} />
        </div>
      </aside>
    </div>
  );
}

function NumInput({
  id,
  value,
  onChange,
  invalid,
  step = "any",
  ...rest
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  invalid?: boolean;
  step?: number | "any";
  "aria-label"?: string;
}) {
  return (
    <input
      id={id}
      inputMode="decimal"
      type="number"
      step={step}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      aria-invalid={invalid || undefined}
      className={cx(
        "w-24 rounded-lg border bg-paper px-2 py-1.5 text-right font-mono text-sm tabular",
        invalid ? "border-high text-high" : "border-line",
      )}
      {...rest}
    />
  );
}

function Devices({ roomId }: { roomId: string }) {
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<Record<string, boolean>>({});
  const [copied, setCopied] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  useEffect(() => {
    let active = true;
    api<{ devices: Device[] }>(`/api/devices?room_id=${roomId}`)
      .then((r) => active && setDevices(r.devices))
      .catch((e: Error) => active && setError(e.message));
    return () => {
      active = false;
    };
  }, [roomId]);

  async function copy(text: string, id: string) {
    await navigator.clipboard.writeText(text);
    setCopied(id);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <section>
      <h3 className="font-serif text-lg font-semibold">Urządzenia</h3>
      <p className="mb-3 text-sm text-ink-soft">Klucz API wpisz w firmware ESP32 (nagłówek <code className="font-mono">x-device-key</code>).</p>
      {error && <p className="rounded-lg bg-high-wash px-3 py-2 text-sm text-high">{error}</p>}
      {!devices && !error && <p className="text-sm text-ink-faint">Wczytuję…</p>}
      <ul className="space-y-3">
        {devices?.map((d) => (
          <li key={d.id} className="rounded-xl border border-line bg-card p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-medium">{d.name}</p>
              <p className="text-xs text-ink-faint">ostatnio: {relativeTime(d.last_seen_at, now)}</p>
            </div>
            <div className="mt-2 flex items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-2 py-1.5 font-mono text-xs">
                {shown[d.id] ? d.api_key : `${d.api_key.slice(0, 6)}${"•".repeat(20)}${d.api_key.slice(-4)}`}
              </code>
              <button type="button" className="rounded-lg p-1.5 hover:bg-paper-deep" aria-label={shown[d.id] ? "Ukryj klucz" : "Pokaż klucz"} onClick={() => setShown((s) => ({ ...s, [d.id]: !s[d.id] }))}>
                {shown[d.id] ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
              <button type="button" className="rounded-lg p-1.5 hover:bg-paper-deep" aria-label="Kopiuj klucz" onClick={() => copy(d.api_key, d.id)}>
                {copied === d.id ? <Check className="size-4 text-gold-deep" /> : <Copy className="size-4" />}
              </button>
            </div>
            <button
              type="button"
              onClick={() => copy(`npm run simulate -- --key ${d.api_key}`, `${d.id}-sim`)}
              className="mt-2 text-xs text-ink-soft underline decoration-line underline-offset-4 hover:text-ink"
            >
              {copied === `${d.id}-sim` ? "Skopiowano!" : "Kopiuj polecenie symulatora"}
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

function ReportSender({ roomId }: { roomId: string }) {
  const [hours, setHours] = useState(24);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function send() {
    setBusy(true);
    setMsg(null);
    try {
      const r = await api<{ report: { balance: number | null; alerts: number }; slack: { sent: boolean; skipped?: boolean; error?: string } }>(
        "/api/report",
        { body: { room_id: roomId, hours } },
      );
      const summary = `Indeks równowagi: ${r.report.balance ?? "–"}%, alerty: ${r.report.alerts}.`;
      if (r.slack.sent) setMsg({ ok: true, text: `Wysłano na Slacka. ${summary}` });
      else if (r.slack.skipped) setMsg({ ok: false, text: `Brak SLACK_WEBHOOK_URL – raport nie poszedł. ${summary}` });
      else setMsg({ ok: false, text: `Slack odrzucił wiadomość: ${r.slack.error}` });
    } catch (e) {
      setMsg({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h3 className="font-serif text-lg font-semibold">Raport na Slacka</h3>
      <p className="mb-3 text-sm text-ink-soft">Indeks równowagi, średnie i % czasu w złotym środku dla każdej wagi.</p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="report-hours" className="sr-only">Zakres raportu</label>
        <select
          id="report-hours"
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
          className="rounded-full border border-line bg-card px-3 py-2 text-sm"
        >
          <option value={1}>ostatnia godzina</option>
          <option value={6}>ostatnie 6 h</option>
          <option value={24}>ostatnie 24 h</option>
          <option value={168}>ostatni tydzień</option>
        </select>
        <Button variant="gold" onClick={send} disabled={busy}>
          <Send className="size-4" /> {busy ? "Wysyłam…" : "Wyślij raport na Slacka"}
        </Button>
      </div>
      {msg && <p className={cx("mt-3 text-sm", msg.ok ? "text-gold-deep" : "text-high")}>{msg.text}</p>}
    </section>
  );
}

export function AddRoom({ onCreated }: { onCreated: (room: Room) => void }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string; key?: string } | null>(null);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setResult(null);
    try {
      const r = await api<{ room: Room; api_key: string }>("/api/rooms", { body: { name } });
      setResult({ ok: true, text: `Utworzono „${r.room.name}”. Klucz urządzenia:`, key: r.api_key });
      setName("");
      onCreated(r.room);
    } catch (err) {
      setResult({ ok: false, text: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h3 className="mb-3 font-serif text-lg font-semibold">Dodaj salę</h3>
      <form onSubmit={create} className="flex gap-2">
        <label htmlFor="new-room" className="sr-only">Nazwa sali</label>
        <input
          id="new-room"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="np. Sala 204"
          required
          maxLength={80}
          className="min-w-0 flex-1 rounded-full border border-line bg-card px-4 py-2 text-sm"
        />
        <Button type="submit" variant="primary" disabled={busy || !name.trim()}>
          <Plus className="size-4" /> Dodaj
        </Button>
      </form>
      {result && (
        <div className={cx("mt-3 text-sm", result.ok ? "text-ink" : "text-high")}>
          {result.text}
          {result.key && <code className="mt-1 block break-all rounded-lg bg-card px-2 py-1.5 font-mono text-xs">{result.key}</code>}
        </div>
      )}
    </section>
  );
}
