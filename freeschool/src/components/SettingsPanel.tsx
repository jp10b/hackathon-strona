"use client";
import { Check, Copy, Cpu, DoorOpen, Eye, EyeOff, Send, SlidersHorizontal, X, Zap } from "lucide-react";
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

const TABS = [
  { id: "thresholds", label: "Złoty środek", icon: SlidersHorizontal },
  { id: "auto", label: "Automat i alerty", icon: Zap },
  { id: "device", label: "Urządzenie", icon: Cpu },
  { id: "report", label: "Raport", icon: Send },
  { id: "room", label: "Klasa", icon: DoorOpen },
] as const;
type Tab = (typeof TABS)[number]["id"];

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
  onUnpair,
}: {
  room: Room;
  settings: Settings;
  onClose: () => void;
  onSettings: (s: Settings) => void;
  onUnpair: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(() => toDraft(settings));
  const [tab, setTab] = useState<Tab>("thresholds");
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
      setMsg({ ok: true, text: "Zapisano." });
    } catch (err) {
      setMsg({ ok: false, text: (err as Error).message });
    } finally {
      setSaving(false);
    }
  }

  const set = (k: string, v: string | boolean) => setDraft((d) => ({ ...d, [k]: v }));
  const invalid = (k: MetricKey) => Number(String(draft[`${k}_min`]).replace(",", ".")) >= Number(String(draft[`${k}_max`]).replace(",", "."));

  const formTab = tab === "thresholds" || tab === "auto";

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-3 md:p-8" role="dialog" aria-modal="true" aria-labelledby="settings-title">
      <button type="button" aria-label="Zamknij ustawienia" className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-md" onClick={onClose} />
      <div className="theme-dark relative flex h-[min(740px,100%)] w-full max-w-[1000px] animate-rise flex-col overflow-hidden rounded-[28px] bg-paper text-ink shadow-[0_40px_120px_-20px_rgb(0_0_0/0.7)]">
        <header className="flex items-center justify-between gap-4 px-6 pb-4 pt-6 md:px-8">
          <div className="min-w-0">
            <h2 id="settings-title" className="text-2xl font-medium tracking-tight">Ustawienia</h2>
            <p className="truncate text-ink-soft">{room.name}</p>
          </div>
          <button type="button" onClick={onClose} className="grid size-10 shrink-0 place-items-center rounded-full bg-paper-deep hover:bg-line" aria-label="Zamknij">
            <X className="size-5" />
          </button>
        </header>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          <nav aria-label="Sekcje ustawień" className="flex shrink-0 gap-1 overflow-x-auto px-4 pb-3 md:w-64 md:flex-col md:overflow-visible md:pb-6 md:pl-5 md:pr-2">
            {TABS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                aria-current={tab === id ? "page" : undefined}
                onClick={() => setTab(id)}
                className={cx(
                  "flex h-12 shrink-0 items-center gap-3 rounded-xl px-4 text-left text-[17px] font-medium transition-colors",
                  tab === id ? "bg-paper-deep text-ink" : "text-ink-soft hover:bg-paper-deep/60 hover:text-ink",
                )}
              >
                <Icon className="size-5 shrink-0" strokeWidth={1.8} /> {label}
              </button>
            ))}
          </nav>

          <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-7 md:pl-4 md:pr-8">
            {formTab && (
              <form onSubmit={save} className="space-y-5">
                {tab === "thresholds" ? (
                  <section>
                    <p className="mb-4 text-ink-soft">Zakres, w którym waga jest w normie. Poniżej minimum to „za mało”, powyżej maksimum „za dużo”.</p>
                    <div className="overflow-hidden rounded-2xl bg-card">
                      <div className="grid grid-cols-[1fr_6rem_6rem] gap-2 px-4 py-2.5 text-sm text-ink-faint">
                        <span>Waga</span>
                        <span>Minimum</span>
                        <span>Maksimum</span>
                      </div>
                      {METRIC_KEYS.map((k) => (
                        <div key={k} className={cx("grid grid-cols-[1fr_6rem_6rem] items-center gap-2 border-t border-line px-4 py-2.5", invalid(k) && "bg-high-wash")}>
                          <label htmlFor={`${k}_min`}>
                            {METRICS[k].label} <span className="text-ink-faint">({METRICS[k].unit})</span>
                          </label>
                          <NumInput id={`${k}_min`} value={String(draft[`${k}_min`])} onChange={(v) => set(`${k}_min`, v)} invalid={invalid(k)} />
                          <NumInput id={`${k}_max`} value={String(draft[`${k}_max`])} onChange={(v) => set(`${k}_max`, v)} invalid={invalid(k)} aria-label={`${METRICS[k].label} maksimum`} />
                        </div>
                      ))}
                    </div>
                  </section>
                ) : (
                  <section>
                    <p className="mb-4 text-ink-soft">Jak szybko automat reaguje i jak często wysyła alerty.</p>
                    <div className="overflow-hidden rounded-2xl bg-card">
                      {EXTRA_FIELDS.map((f) => (
                        <div key={f.key} className="flex items-center justify-between gap-3 border-b border-line px-4 py-2.5">
                          <label htmlFor={f.key}>{f.label}</label>
                          <div className="flex items-center gap-2">
                            <NumInput id={f.key} value={String(draft[f.key])} onChange={(v) => set(f.key, v)} step={f.step} />
                            <span className="w-9 text-sm text-ink-faint">{f.unit}</span>
                          </div>
                        </div>
                      ))}
                      <div className="flex items-center justify-between gap-3 px-4 py-3.5">
                        <span>Alerty na Slacku</span>
                        <Switch label="Alerty na Slacku" checked={Boolean(draft.slack_alerts)} onChange={(v) => set("slack_alerts", v)} />
                      </div>
                    </div>
                  </section>
                )}
                <div className="flex flex-wrap items-center gap-4">
                  <Button type="submit" variant="primary" disabled={saving} className="h-11 rounded-full px-6 text-[15px]">
                    {saving ? "Zapisuję…" : "Zapisz"}
                  </Button>
                  {msg && <p className={cx("text-sm", msg.ok ? "text-ink-soft" : "text-high")}>{msg.text}</p>}
                </div>
              </form>
            )}
            {tab === "device" && <Devices roomId={room.id} />}
            {tab === "report" && <ReportSender roomId={room.id} />}
            {tab === "room" && (
              <section>
                <p className="mb-4 text-ink-soft">Wróć do listy klas, żeby wybrać inną albo połączyć nowe urządzenie.</p>
                <Button onClick={onUnpair} className="h-11 rounded-full px-6 text-[15px]">Zmień klasę</Button>
              </section>
            )}
          </div>
        </div>
      </div>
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
        "h-9 w-24 rounded-lg border bg-paper px-2 text-right text-[15px] tabular",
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
      <p className="mb-4 text-ink-soft">Ten klucz podajesz urządzeniu przy łączeniu przez Wi-Fi.</p>
      {error && <p className="rounded-lg bg-high-wash px-3 py-2 text-sm text-high">{error}</p>}
      {!devices && !error && <p className="text-sm text-ink-faint">Wczytuję…</p>}
      <ul className="space-y-3">
        {devices?.map((d) => (
          <li key={d.id} className="rounded-2xl bg-card p-4">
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
                {copied === d.id ? <Check className="size-4 text-gold" /> : <Copy className="size-4" />}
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
      <p className="mb-4 text-ink-soft">Raport na Slacka: Indeks równowagi, średnie i % czasu w złotym środku dla każdej wagi.</p>
      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="report-hours" className="sr-only">Zakres raportu</label>
        <select
          id="report-hours"
          value={hours}
          onChange={(e) => setHours(Number(e.target.value))}
          className="h-11 rounded-full border border-line bg-card px-4 text-[15px]"
        >
          <option value={1}>ostatnia godzina</option>
          <option value={6}>ostatnie 6 h</option>
          <option value={24}>ostatnie 24 h</option>
          <option value={168}>ostatni tydzień</option>
        </select>
        <Button variant="primary" onClick={send} disabled={busy} className="h-11 rounded-full px-6 text-[15px]">
          <Send className="size-4" /> {busy ? "Wysyłam…" : "Wyślij raport"}
        </Button>
      </div>
      {msg && <p className={cx("mt-3 text-sm", msg.ok ? "text-gold" : "text-high")}>{msg.text}</p>}
    </section>
  );
}
