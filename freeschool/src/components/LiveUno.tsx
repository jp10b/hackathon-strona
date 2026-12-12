"use client";
import { useCallback, useEffect, useState } from "react";
import type { DecideSettings } from "@/lib/balance";
import { statusText, type MetricKey } from "@/lib/metrics";
import { summarize } from "@/lib/summary";
import { BalanceScale } from "./BalanceScale";
import { METRIC_ICONS } from "./icons";
import { Card, STATUS_TEXT, Segmented, Switch, cx } from "./ui";

/** Stan z UNO R4 (firmware/uno_r4_telefon) przez /api/uno */
interface Stan {
  t: number;
  h: number;
  g: number;
  r: number;
  o: number;
  gr: number;
  w: number;
}

// Progi sali; gwar z mikrofonu telefonu jest w %, złoty środek 25–75 %
const PROGI: DecideSettings = {
  temperature_min: 20, temperature_max: 24, humidity_min: 40, humidity_max: 60,
  co2_min: 0, co2_max: 1000, noise_db_min: 25, noise_db_max: 75, lux_min: 300, lux_max: 1000,
  motion_level_min: 10, motion_level_max: 70, distance_cm_min: 30, distance_cm_max: 60,
  occupancy_min: 1, occupancy_max: 30, temperature_hyst: 0.5, co2_hyst: 150, auto_mode: false,
  break_after_min: 45, alert_cooldown_min: 10, override_minutes: 30, slack_alerts: false,
};

const KARTY: { key: MetricKey; label: string; value: (s: Stan) => string }[] = [
  { key: "temperature", label: "Temperatura", value: (s) => `${s.t.toLocaleString("pl-PL", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} °C` },
  { key: "humidity", label: "Wilgotność", value: (s) => `${s.h}%` },
  { key: "noise_db", label: "Gwar (mikrofon)", value: (s) => `${s.g}%` },
  { key: "motion_level", label: "Ruch (żyroskop)", value: (s) => `${s.r}%` },
];

export function LiveUno() {
  const [stan, setStan] = useState<Stan | null>(null);
  const [blad, setBlad] = useState<string | null>(null);
  const [czas, setCzas] = useState<Date | null>(null);
  const [wysyla, setWysyla] = useState(false);

  const odbierz = useCallback(async (res: Response) => {
    const j = await res.json();
    if (j.ok) {
      setStan(j);
      setBlad(null);
      setCzas(new Date());
    } else setBlad(j.blad ?? "Błąd UNO");
  }, []);

  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const res = await fetch("/api/uno", { cache: "no-store" });
        if (!stop) await odbierz(res);
      } catch {
        if (!stop) setBlad("Serwer panelu nie odpowiada");
      }
    };
    void tick();
    const id = setInterval(tick, 1000);
    return () => {
      stop = true;
      clearInterval(id);
    };
  }, [odbierz]);

  const ustaw = async (zmiana: Partial<Record<"o" | "gr" | "w", boolean>>) => {
    setWysyla(true);
    try {
      await odbierz(await fetch("/api/uno", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(zmiana) }));
    } finally {
      setWysyla(false);
    }
  };

  const summary = summarize(
    stan ? { temperature: stan.t, humidity: stan.h, noise_db: stan.g, motion_level: stan.r } : null,
    PROGI,
  );
  const online = Boolean(stan) && !blad;

  return (
    <main className="mx-auto grid max-w-6xl gap-6 p-4 sm:p-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-ink">Na żywo z UNO</h1>
          <p className="text-sm text-ink-soft">Sieć RownowagaKlasy · odświeżanie co sekundę · bez zapisu w chmurze</p>
        </div>
        <p className={cx("flex items-center gap-2 text-sm", online ? "text-gold-deep" : "text-high")}>
          <span className={cx("size-2 rounded-full", online ? "bg-gold-deep" : "bg-high")} />
          {online ? `online · ${czas?.toLocaleTimeString("pl-PL")}` : (blad ?? "łączę z UNO…")}
        </p>
      </header>

      <div className="grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="grid gap-3">
          {KARTY.map(({ key, label, value }) => {
            const Icon = METRIC_ICONS[key];
            const st = summary.status[key];
            return (
              <Card key={key} tone={st === "low" ? "low" : st === "high" ? "high" : "default"} className="flex items-center gap-4 p-4">
                <span className="grid size-10 place-items-center rounded-lg border border-line bg-paper-deep">
                  <Icon className="size-5 text-ink-soft" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-ink">{label}</p>
                  <p className={cx("text-sm", st ? STATUS_TEXT[st] : "text-ink-soft")}>
                    {key === "noise_db" && st ? (st === "low" ? "Cisza" : st === "high" ? "Za głośno" : "Spokojna praca") : statusText(key, st)}
                  </p>
                </div>
                <p className="font-mono text-2xl tabular-nums text-ink">{stan ? value(stan) : "–"}</p>
              </Card>
            );
          })}
        </div>

        <Card className="overflow-hidden">
          <div className="flex items-end justify-between p-5">
            <div>
              <p className="text-sm text-ink-soft">Indeks równowagi</p>
              <p className="font-mono text-5xl tabular-nums text-ink">
                {summary.balance ?? "–"}
                <span className="text-2xl text-ink-soft">%</span>
              </p>
            </div>
            <p className={cx("text-sm", summary.low.length + summary.high.length ? "text-high" : "text-gold-deep")}>
              Poza normą: {summary.low.length + summary.high.length} z {KARTY.length}
            </p>
          </div>
          <div className="blueprint">
            <BalanceScale low={summary.low} high={summary.high} empty={!stan} />
          </div>
        </Card>
      </div>

      <Card className="grid gap-4 p-5 sm:grid-cols-3">
        <Sterowanie label="Okno">
          <Segmented
            label="Okno"
            value={stan?.o ? 1 : 0}
            disabled={!online || wysyla}
            options={[{ value: 0, label: "Zamkn." }, { value: 1, label: "Otwarte" }]}
            onChange={(v) => ustaw({ o: v === 1 })}
          />
        </Sterowanie>
        <Sterowanie label="Ogrzewanie">
          <Switch label="Ogrzewanie" checked={Boolean(stan?.gr)} disabled={!online || wysyla || Boolean(stan?.o)} onChange={(v) => ustaw({ gr: v })} />
        </Sterowanie>
        <Sterowanie label="Wentylator">
          <Switch label="Wentylator" checked={Boolean(stan?.w)} disabled={!online || wysyla} onChange={(v) => ustaw({ w: v })} />
        </Sterowanie>
      </Card>
      <p className="text-xs text-ink-soft">
        Gwar i ruch mierzy telefon (strona UNO http://192.168.4.1), temperaturę i wilgotność ustawiasz w formularzu na telefonie.
      </p>
    </main>
  );
}

function Sterowanie({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="font-medium text-ink">{label}</span>
      {children}
    </div>
  );
}
