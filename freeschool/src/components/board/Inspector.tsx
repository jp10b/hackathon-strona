"use client";
import { ArrowLeft, ArrowRight, CloudSun, Cpu, Settings2, Zap, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { ClientWeather } from "@/hooks/useWeather";
import { clockTime, relativeTime } from "@/lib/client";
import { METRICS, METRIC_KEYS, formatNumber, formatValue, isNum, statusText, type MetricKey } from "@/lib/metrics";
import type { RoomSummary } from "@/lib/summary";
import type { Reading, RoomEvent, RoomState, Settings } from "@/lib/types";
import { BalanceScale } from "../BalanceScale";
import { EventLog } from "../EventLog";
import { HistoryChart } from "../HistoryChart";
import { METRIC_ICONS } from "../icons";
import { WaitingForData } from "../States";
import { Button, Segmented, Switch, cx } from "../ui";
import { LED, OUT_ICON } from "./Board";
import { DRIVERS, OUT_IDS, OUT_LABEL, isOut, isSensor, metricOf, type NodeId, type OutId, type RoomActions } from "./graph";

export interface InspectorProps {
  roomId: string;
  /** Nazwa urządzenia (domyślnie Arduino Nano) */
  deviceName?: string;
  reading: Reading | null;
  settings: Settings;
  state: RoomState;
  summary: RoomSummary;
  events: RoomEvent[];
  weather: ClientWeather | null;
  online: boolean;
  live: boolean;
  mode: "auto" | "override" | "manual";
  now: number;
  slackReady: boolean;
  actions: RoomActions;
  selected: NodeId | null;
  onSelect: (id: NodeId | null) => void;
  onSettings: () => void;
}

/** Prawy panel tablicy: przegląd sali albo szczegóły i sterowanie zaznaczonego elementu. */
export function Inspector(p: InspectorProps) {
  const { selected } = p;
  if (!selected) return <Overview {...p} />;
  if (isSensor(selected)) return <SensorPanel key={`${selected}:${p.settings.updated_at}`} {...p} k={metricOf(selected)} />;
  if (isOut(selected)) return <OutPanel {...p} id={selected} />;
  if (selected === "auto") return <AutoPanel {...p} />;
  if (selected === "device") return <DevicePanel {...p} />;
  return <WeatherPanel {...p} />;
}

function Overview({ summary, reading, events, now, onSelect }: InspectorProps) {
  const [tab, setTab] = useState<"state" | "events">("state");
  const off = summary.low.length + summary.high.length;
  const known = Object.values(summary.status).filter((s) => s !== null).length;
  return (
    <div className="space-y-3 p-3">
      <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-card p-1" role="tablist" aria-label="Widok panelu">
        {(
          [
            ["state", "Stan sali"],
            ["events", `Zdarzenia${events.length ? ` · ${events.length}` : ""}`],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
            className={cx("h-9 rounded-lg text-sm font-medium transition-colors", tab === id ? "bg-ink text-card" : "text-ink-soft hover:bg-paper-deep hover:text-ink")}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "events" ? (
        <Boxed>
          <EventLog events={events} now={now} />
        </Boxed>
      ) : (
        <>
          <div className="overflow-hidden rounded-xl border border-line bg-card">
            <div className="flex items-end justify-between gap-4 p-4">
              <div>
                <p className="text-sm text-ink-soft">Indeks równowagi</p>
                <p className="mt-1 flex items-baseline gap-1 tabular leading-none tracking-[-0.04em]">
                  <span className="text-6xl font-medium">{summary.balance ?? "–"}</span>
                  {summary.balance !== null && <span className="text-2xl text-ink-faint">%</span>}
                </p>
              </div>
              <p className={cx("max-w-[9.5rem] pb-1 text-right font-medium leading-snug", off > 0 && "text-high")}>
                {summary.balance === null ? "Czekam na pierwszy odczyt" : off === 0 ? "Sala jest w równowadze" : off === 1 ? "Jedna waga poza normą" : `Poza normą: ${off} z ${known}`}
              </p>
            </div>
            <div className="blueprint p-3">
              <BalanceScale low={summary.low} high={summary.high} empty={known === 0} />
            </div>
          </div>

          {!reading && <WaitingForData apiKeyHint="<api_key>" />}

          <Section title="Wagi" flush>
            <ul className="divide-y divide-line">
              {METRIC_KEYS.map((k) => {
                const st = summary.status[k];
                const Icon = METRIC_ICONS[k];
                const bad = st === "low" || st === "high";
                return (
                  <li key={k}>
                    <button type="button" onClick={() => onSelect(`s:${k}`)} className={cx("group flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-paper", st === "low" && "bg-low-wash/60", st === "high" && "bg-high-wash/60")}>
                      <Icon className="size-[18px] shrink-0 text-ink-soft" strokeWidth={1.8} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-medium leading-tight">{METRICS[k].label}</span>
                        <span className={cx("block truncate text-[13px] leading-tight", st === "low" ? "text-low" : st === "high" ? "text-high" : "text-ink-soft")}>{statusText(k, st).split(",")[0]}</span>
                      </span>
                      <span className={cx("shrink-0 text-[15px] font-medium tabular", !bad && "text-ink", st === null && "text-ink-faint")}>{formatValue(k, reading?.[k])}</span>
                      <span className={cx("size-2 shrink-0 rounded-full", st === "ok" ? "bg-gold" : st === "low" ? "bg-low" : st === "high" ? "bg-high" : "bg-line")} />
                    </button>
                  </li>
                );
              })}
            </ul>
          </Section>
        </>
      )}
    </div>
  );
}

function SensorPanel({ k, roomId, reading, settings, summary, events, now, actions, onSelect }: InspectorProps & { k: MetricKey }) {
  const meta = METRICS[k];
  const st = summary.status[k];
  const value = reading?.[k];
  const [min, setMin] = useState(String(settings[`${k}_min`]));
  const [max, setMax] = useState(String(settings[`${k}_max`]));
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [a, b] = meta.scale;
  const pos = (v: number) => Math.max(0, Math.min(100, ((v - a) / (b - a)) * 100));
  const outs = OUT_IDS.filter((o) => DRIVERS[o].metrics.includes(k));

  async function save(e: React.FormEvent) {
    e.preventDefault();
    const lo = Number(min.replace(",", "."));
    const hi = Number(max.replace(",", "."));
    if (!Number.isFinite(lo) || !Number.isFinite(hi) || !min.trim() || !max.trim()) return setMsg({ ok: false, text: "Wpisz poprawne liczby." });
    const err = await actions.saveSettings({ [`${k}_min`]: lo, [`${k}_max`]: hi } as Partial<Settings>);
    setMsg(err ? { ok: false, text: err } : { ok: true, text: "Zapisano." });
  }

  return (
    <>
      <Head icon={METRIC_ICONS[k]} kind="Czujnik" title={meta.label} onClose={() => onSelect(null)} />
      <Section>
        <p className="flex items-baseline gap-1.5 tabular leading-none tracking-[-0.03em]">
          <span className={cx("text-5xl font-medium", !isNum(value) && "text-ink-faint")}>{formatNumber(k, value)}</span>
          <span className="text-xl text-ink-faint">{meta.unit}</span>
        </p>
        <p className={cx("mt-2 font-medium", st === "low" ? "text-low" : st === "high" ? "text-high" : st === "ok" ? "text-gold-deep" : "text-ink-faint")}>{statusText(k, st)}</p>
        <div className="relative mt-4 h-2 rounded-full bg-paper-deep" aria-hidden>
          <span className="absolute inset-y-0 rounded-full bg-gold" style={{ left: `${pos(settings[`${k}_min`])}%`, width: `${pos(settings[`${k}_max`]) - pos(settings[`${k}_min`])}%` }} />
          {isNum(value) && (
            <span
              className={cx("absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_0_2px_var(--color-card)]", st === "low" ? "bg-low" : st === "high" ? "bg-high" : "bg-ink")}
              style={{ left: `${pos(value)}%` }}
            />
          )}
        </div>
        <p className="mt-3 text-sm text-ink-soft">Mierzy: {meta.sensor}</p>
      </Section>

      <Section title="Złoty środek">
        <form onSubmit={save} className="flex items-end gap-2">
          {meta.low && <Num label="Od" value={min} onChange={setMin} unit={meta.unit} />}
          <Num label={meta.low ? "Do" : "Najwyżej"} value={max} onChange={setMax} unit={meta.unit} />
          <Button type="submit" variant="primary" disabled={actions.busy} className="h-10">
            Zapisz
          </Button>
        </form>
        {msg && <p className={cx("mt-2 text-sm", msg.ok ? "text-ink-soft" : "text-high")}>{msg.text}</p>}
      </Section>

      <Section title="Na co wpływa">
        <ul className="space-y-1.5">
          {outs.map((o) => (
            <li key={o}>
              <Jump onClick={() => onSelect(o)} icon={OUT_ICON[o]}>
                {OUT_LABEL[o]}
              </Jump>
            </li>
          ))}
        </ul>
      </Section>

      <Section>
        <HistoryChart compact roomId={roomId} settings={settings} lastReadingAt={reading?.created_at ?? null} metric={k} />
      </Section>
      <Boxed><EventLog title="Zdarzenia tego czujnika" events={events.filter((e) => e.metric === k)} now={now} /></Boxed>
    </>
  );
}

const OUT_ABOUT: Record<OutId, string> = {
  window_open: "Automat otwiera okno, gdy CO₂ albo temperatura przekroczą złoty środek, i zamyka je, gdy powietrze wróci do normy lub zrobi się za zimno. W upał otwiera je tylko wtedy, gdy na zewnątrz jest chłodniej.",
  heating_on: "Automat włącza ogrzewanie, gdy w sali jest za zimno. Nigdy nie grzeje przy otwartym oknie.",
  fan_on: "Automat włącza wentylator, gdy jest za gorąco albo duszno. Gdy na zewnątrz jest cieplej niż w sali, wentylator zastępuje okno.",
  blinds_pct: "Automat przysłania żaluzje krokami co 25%, gdy światło jest zbyt ostre, i odsłania je, gdy robi się za ciemno.",
  led: "Dioda na urządzeniu pokazuje stan sali: zielona, gdy wszystko jest w normie, żółta przy jednej wadze poza normą, czerwona przy dwóch lub więcej.",
  break: "Gdy czujnik ruchu przez dłuższy czas nie widzi aktywności, urządzenie daje znać, że pora na przerwę.",
  slack: "Każde wyjście wagi poza złoty środek trafia na Slacka razem z podpowiedzią, co zrobić.",
};

function OutPanel({ id, state, settings, summary, reading, events, weather, mode, now, slackReady, actions, onSelect, onSettings }: InspectorProps & { id: OutId }) {
  const { busy, control } = actions;
  const actuator = id === "window_open" || id === "heating_on" || id === "fan_on" || id === "blinds_pct";
  const [blinds, setBlinds] = useState<number | null>(null);
  const blindsValue = blinds ?? state.blinds_pct;
  const commit = () => {
    if (blinds !== null && blinds !== state.blinds_pct) void control({ blinds_pct: blinds }).finally(() => setBlinds(null));
  };
  const onOff = (key: "window_open" | "heating_on" | "fan_on", labels: [string, string]) => (
    <Segmented label={OUT_LABEL[key]} value={state[key] ? 1 : 0} disabled={busy} onChange={(v) => void control({ [key]: v === 1 })} options={[{ value: 0, label: labels[0] }, { value: 1, label: labels[1] }]} />
  );

  return (
    <>
      <Head icon={OUT_ICON[id]} kind={actuator ? "Urządzenie w sali" : "Sygnał"} title={OUT_LABEL[id]} onClose={() => onSelect(null)} />
      <Section>
        {id === "window_open" && <Row label={state.window_open ? "Otwarte" : "Zamknięte"}>{onOff("window_open", ["Zamknięte", "Otwarte"])}</Row>}
        {id === "heating_on" && <Row label={state.heating_on ? "Grzeje" : "Wyłączone"}>{onOff("heating_on", ["Wył.", "Wł."])}</Row>}
        {id === "fan_on" && <Row label={state.fan_on ? "Pracuje" : "Wyłączony"}>{onOff("fan_on", ["Wył.", "Wł."])}</Row>}
        {id === "blinds_pct" && (
          <>
            <Row label={blindsValue === 0 ? "Odsłonięte" : blindsValue === 100 ? "Zasłonięte" : "Przysłonięte"}>
              <span className="text-2xl font-medium tabular">{blindsValue}%</span>
            </Row>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={blindsValue}
              disabled={busy}
              aria-label="Żaluzje – procent zasłonięcia"
              onChange={(e) => setBlinds(Number(e.target.value))}
              onPointerUp={commit}
              onKeyUp={commit}
              className="mt-3 w-full accent-[var(--color-ink)]"
            />
          </>
        )}
        {id === "led" && (
          <Row label={`${LED[summary.led].label}`}>
            <span className="size-5 rounded-full" style={{ background: LED[summary.led].color, boxShadow: `0 0 0 5px ${LED[summary.led].color}33` }} />
          </Row>
        )}
        {id === "break" && <Row label={state.break_signal ? "Czas na przerwę!" : "Trwa praca"}>{<span className="text-sm text-ink-soft">próg: {settings.break_after_min} min</span>}</Row>}
        {id === "slack" && (
          <Row label={settings.slack_alerts ? "Alerty włączone" : "Alerty wyłączone"}>
            <Switch label="Alerty na Slacku" checked={settings.slack_alerts} disabled={busy} onChange={(v) => void actions.saveSettings({ slack_alerts: v })} />
          </Row>
        )}
        {actuator && mode !== "auto" && (
          <div className="mt-4 rounded-lg border border-line bg-paper px-3 py-2.5 text-sm text-ink-soft">
            {mode === "override" && state.override_until ? `Sterujesz ręcznie do ${clockTime(state.override_until)}. Potem automat przejmie salę.` : "Automat jest wyłączony – tym urządzeniem sterujesz tylko ręcznie."}
            {mode === "override" && (
              <button type="button" className="ml-1 font-medium text-ink underline underline-offset-2" disabled={busy} onClick={() => void control({ resume_auto: true })}>
                Wznów automat
              </button>
            )}
          </div>
        )}
        {id === "slack" && !slackReady && <p className="mt-3 rounded-lg bg-high-wash px-3 py-2 text-sm text-high">Serwer nie ma adresu webhooka Slacka, więc alerty nie wyjdą.</p>}
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">{OUT_ABOUT[id]}</p>
        {(id === "slack" || id === "break") && (
          <Button className="mt-4" onClick={onSettings}>
            <Settings2 className="size-4" /> {id === "slack" ? "Częstotliwość alertów i raport" : "Zmień próg przerwy"}
          </Button>
        )}
      </Section>

      <Section title="Reaguje na">
        <ul className="space-y-1.5">
          {DRIVERS[id].metrics.map((k) => {
            const st = summary.status[k];
            return (
              <li key={k}>
                <Jump onClick={() => onSelect(`s:${k}`)} icon={METRIC_ICONS[k]} tone={st === "low" || st === "high" ? st : undefined} aside={formatValue(k, reading?.[k])}>
                  {METRICS[k].label}
                </Jump>
              </li>
            );
          })}
          {DRIVERS[id].weather && (
            <li>
              <Jump onClick={() => onSelect("weather")} icon={CloudSun} aside={weather ? `${weather.temperature.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} °C` : "–"}>
                Pogoda na zewnątrz
              </Jump>
            </li>
          )}
        </ul>
      </Section>
      {id !== "led" && (<Boxed><EventLog title="Ostatnie zmiany" events={events.filter((e) => (id === "slack" ? e.notified : e.metric === id || (actuator && e.metric === "manual")))} now={now} /></Boxed>)}
    </>
  );
}

function AutoPanel({ settings, state, mode, events, now, actions, onSelect, onSettings }: InspectorProps) {
  return (
    <>
      <Head icon={Zap} kind="Logika" title="Automat" onClose={() => onSelect(null)} />
      <Section>
        <Row label={mode === "auto" ? "Pilnuje złotego środka" : mode === "override" && state.override_until ? `Wstrzymany do ${clockTime(state.override_until)}` : "Wyłączony"}>
          <Switch label="Tryb automatyczny" checked={settings.auto_mode} disabled={actions.busy} onChange={(v) => void actions.saveSettings({ auto_mode: v })} />
        </Row>
        {mode === "override" && (
          <Button variant="primary" className="mt-4 w-full" disabled={actions.busy} onClick={() => void actions.control({ resume_auto: true })}>
            Wznów automat teraz
          </Button>
        )}
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">
          Po każdym odczycie automat porównuje wagi ze złotym środkiem i sam ustawia okno, ogrzewanie, wentylator i żaluzje. Ręczna zmiana wstrzymuje go na {settings.override_minutes} min.
        </p>
        <Button className="mt-4" onClick={onSettings}>
          <Settings2 className="size-4" /> Progi i czasy
        </Button>
      </Section>
      <Section title="Czym steruje">
        <ul className="space-y-1.5">
          {OUT_IDS.map((o) => (
            <li key={o}>
              <Jump onClick={() => onSelect(o)} icon={OUT_ICON[o]}>
                {OUT_LABEL[o]}
              </Jump>
            </li>
          ))}
        </ul>
      </Section>
      <Boxed><EventLog title="Decyzje automatu" events={events.filter((e) => e.kind === "action")} now={now} /></Boxed>
    </>
  );
}

function DevicePanel({ reading, summary, online, live, now, onSelect, onSettings, deviceName }: InspectorProps) {
  return (
    <>
      <Head icon={Cpu} kind="Urządzenie" title={deviceName ?? "Arduino Nano"} onClose={() => onSelect(null)} />
      <Section>
        <Row label={online ? "Online" : "Offline"}>
          <span className={cx("size-3 rounded-full", online ? "bg-[#22a55b] shadow-[0_0_0_4px_rgb(34_165_91/0.18)]" : "bg-ink-faint")} />
        </Row>
        <dl className="mt-4 space-y-2 text-sm">
          <Fact label="Ostatni odczyt">{relativeTime(reading?.created_at ?? null, now)}</Fact>
          <Fact label="Dane na żywo">{live ? "połączone" : "odświeżanie co 15 s"}</Fact>
        </dl>
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">Urządzenie zbiera odczyty z czujników, wysyła je do serwera i wykonuje to, co zdecyduje automat.</p>
        <Button className="mt-4" onClick={onSettings}>
          <Settings2 className="size-4" /> Klucz i ustawienia urządzenia
        </Button>
      </Section>
      <Section title="Podłączone czujniki">
        <ul className="space-y-1.5">
          {METRIC_KEYS.map((k) => {
            const st = summary.status[k];
            return (
              <li key={k}>
                <Jump onClick={() => onSelect(`s:${k}`)} icon={METRIC_ICONS[k]} tone={st === "low" || st === "high" ? st : undefined} aside={st === null ? "brak danych" : formatValue(k, reading?.[k])}>
                  {METRICS[k].label}
                </Jump>
              </li>
            );
          })}
        </ul>
      </Section>
    </>
  );
}

function WeatherPanel({ weather, onSelect }: InspectorProps) {
  const later = weather?.forecast.find((f) => Date.parse(f.time) >= Date.parse(weather.observed_at) + 3 * 3600_000);
  const t = (n: number) => `${n.toLocaleString("pl-PL", { maximumFractionDigits: 1 })} °C`;
  return (
    <>
      <Head icon={CloudSun} kind="Dane z internetu" title="Pogoda na zewnątrz" onClose={() => onSelect(null)} />
      <Section>
        {weather ? (
          <>
            <p className="text-5xl font-medium tracking-[-0.03em] tabular">{t(weather.temperature)}</p>
            <dl className="mt-4 space-y-2 text-sm">
              <Fact label="Wilgotność">{Math.round(weather.humidity)}%</Fact>
              <Fact label="Pomiar">{clockTime(weather.observed_at)}</Fact>
              {later && <Fact label="Za 3 godziny">{t(later.temperature)}</Fact>}
            </dl>
          </>
        ) : (
          <p className="text-ink-soft">Brak danych pogodowych.</p>
        )}
        <p className="mt-4 text-sm leading-relaxed text-ink-soft">Automat sprawdza pogodę, żeby zdecydować, czy na upał pomoże otwarte okno, czy lepiej włączyć wentylator.</p>
      </Section>
      <Section title="Na co wpływa">
        <ul className="space-y-1.5">
          {OUT_IDS.filter((o) => DRIVERS[o].weather).map((o) => (
            <li key={o}>
              <Jump onClick={() => onSelect(o)} icon={OUT_ICON[o]}>
                {OUT_LABEL[o]}
              </Jump>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}

function Head({ icon: Icon, kind, title, onClose }: { icon: LucideIcon; kind: string; title: string; onClose: () => void }) {
  return (
    <div className="sticky top-0 z-10 border-b border-line bg-card px-3 pb-3 pt-2">
      <button type="button" onClick={onClose} className="flex h-9 items-center gap-1.5 rounded-lg px-2 text-sm text-ink-soft hover:bg-paper-deep hover:text-ink">
        <ArrowLeft className="size-4" /> Stan sali
      </button>
      <div className="mt-1 flex items-center gap-3 px-2">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-ink text-card">
          <Icon className="size-5" strokeWidth={1.8} />
        </span>
        <div className="min-w-0">
          <p className="text-xs uppercase tracking-[0.06em] text-ink-faint">{kind}</p>
          <h2 className="truncate text-xl font-medium leading-tight tracking-tight">{title}</h2>
        </div>
      </div>
    </div>
  );
}

function Section({ title, children, flush }: { title?: string; children: ReactNode; flush?: boolean }) {
  return (
    <section className="mx-3 mt-3 overflow-hidden rounded-xl border border-line bg-card last:mb-3 [.space-y-3>&]:mx-0 [.space-y-3>&]:mb-0 [.space-y-3>&]:mt-0">
      {title && <h3 className={cx("px-4 pt-3.5 text-xs font-medium uppercase tracking-[0.06em] text-ink-faint", flush ? "pb-2" : "pb-0")}>{title}</h3>}
      <div className={flush ? "" : "p-4"}>{children}</div>
    </section>
  );
}

/** Ramka karty dla gotowych sekcji (np. dziennika zdarzeń). */
function Boxed({ children }: { children: ReactNode }) {
  return <div className="mx-3 mt-3 overflow-hidden rounded-xl border border-line bg-card last:mb-3 [.space-y-3>&]:mx-0 [.space-y-3>&]:mt-0">{children}</div>;
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-2xl font-medium tracking-tight">{label}</p>
      {children}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex justify-between gap-3">
      <dt className="text-ink-soft">{label}</dt>
      <dd className="font-medium">{children}</dd>
    </div>
  );
}

function Num({ label, value, onChange, unit }: { label: string; value: string; onChange: (v: string) => void; unit: string }) {
  return (
    <label className="min-w-0 flex-1 text-xs text-ink-soft">
      {label}
      <span className="mt-1 flex h-10 items-center rounded-lg border border-line bg-card px-3 focus-within:border-ink">
        <input value={value} onChange={(e) => onChange(e.target.value)} inputMode="decimal" className="w-full min-w-0 bg-transparent text-base text-ink tabular outline-none" />
        <span className="ml-1 shrink-0 text-ink-faint">{unit}</span>
      </span>
    </label>
  );
}

/** Wiersz-skrót: przenosi zaznaczenie na połączony element tablicy. */
function Jump({ children, onClick, icon: Icon, tone, aside }: { children: ReactNode; onClick: () => void; icon?: LucideIcon; tone?: "low" | "high"; aside?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cx(
        "group flex w-full items-center gap-2.5 rounded-lg border px-3 py-2.5 text-left text-[15px] transition-colors",
        tone === "low" ? "border-low/30 bg-low-wash text-low" : tone === "high" ? "border-high/30 bg-high-wash text-high" : "border-line hover:border-ink-faint",
      )}
    >
      {Icon && <Icon className="size-4 shrink-0 opacity-70" strokeWidth={1.8} />}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      {aside && <span className="shrink-0 tabular opacity-80">{aside}</span>}
      <ArrowRight className="size-4 shrink-0 opacity-40 transition-transform group-hover:translate-x-0.5" />
    </button>
  );
}
