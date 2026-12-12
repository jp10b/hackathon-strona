import { describe, expect, it } from "vitest";
import { decide, type DecideInput, type DecideSettings, type DecideState } from "./balance";
import { classify } from "./metrics";

const SETTINGS: DecideSettings = {
  temperature_min: 20,
  temperature_max: 24,
  humidity_min: 40,
  humidity_max: 60,
  co2_min: 0,
  co2_max: 1000,
  noise_db_min: 0,
  noise_db_max: 65,
  lux_min: 300,
  lux_max: 1000,
  motion_level_min: 10,
  motion_level_max: 70,
  distance_cm_min: 30,
  distance_cm_max: 60,
  occupancy_min: 1,
  occupancy_max: 30,
  temperature_hyst: 0.5,
  co2_hyst: 150,
  auto_mode: true,
  break_after_min: 45,
  alert_cooldown_min: 10,
  override_minutes: 30,
  slack_alerts: true,
};

const STATE: DecideState = {
  window_open: false,
  heating_on: false,
  blinds_pct: 0,
  fan_on: false,
  override_until: null,
};

const NOW = new Date("2026-12-12T10:00:00Z");

function run(partial: Partial<Omit<DecideInput, "settings" | "state">> & {
  settings?: Partial<DecideSettings>;
  state?: Partial<DecideState>;
}) {
  return decide({
    weather: partial.weather,
    values: partial.values ?? {},
    settings: { ...SETTINGS, ...partial.settings },
    state: { ...STATE, ...partial.state },
    now: partial.now ?? NOW,
    minutesWithoutMotion: partial.minutesWithoutMotion ?? null,
  });
}

describe("classify", () => {
  it("rozpoznaje skrajności, złoty środek i brak danych", () => {
    expect(classify(19.9, 20, 24)).toBe("low");
    expect(classify(20, 20, 24)).toBe("ok");
    expect(classify(24, 20, 24)).toBe("ok");
    expect(classify(24.1, 20, 24)).toBe("high");
    expect(classify(null, 20, 24)).toBeNull();
    expect(classify(undefined, 20, 24)).toBeNull();
    expect(classify(Number.NaN, 20, 24)).toBeNull();
  });
});

describe("okno – histereza", () => {
  it("otwiera okno przy wysokim CO₂ z opisem po polsku", () => {
    const d = run({ values: { co2: 1250, temperature: 22 } });
    expect(d.actuators.window_open).toBe(true);
    expect(d.actions.map((a) => a.message)).toContain("Otwieram okno – CO₂ 1250 ppm");
  });

  it("otwiera okno, gdy jest za gorąco", () => {
    const d = run({ values: { temperature: 25.5 } });
    expect(d.actuators.window_open).toBe(true);
    expect(d.actions[0].message).toBe("Otwieram okno – za gorąco (25,5 °C)");
  });

  it("nie zamyka okna w paśmie histerezy CO₂", () => {
    // 1000 - 150 = 850 → 900 jest jeszcze w paśmie histerezy
    const d = run({ values: { co2: 900, temperature: 22 }, state: { window_open: true } });
    expect(d.actuators.window_open).toBe(true);
    expect(d.actions).toHaveLength(0);
  });

  it("nie zamyka okna w paśmie histerezy temperatury", () => {
    // 24 - 0.5 = 23.5 → 23.8 jest jeszcze w paśmie histerezy
    const d = run({ values: { co2: 600, temperature: 23.8 }, state: { window_open: true } });
    expect(d.actuators.window_open).toBe(true);
  });

  it("zamyka okno, gdy CO₂ i temperatura spadną poniżej progów z histerezą", () => {
    const d = run({ values: { co2: 800, temperature: 23 }, state: { window_open: true } });
    expect(d.actuators.window_open).toBe(false);
    expect(d.actions[0].message).toMatch(/^Zamykam okno/);
  });

  it("brak czujnika CO₂ nie blokuje zamknięcia", () => {
    const d = run({ values: { temperature: 22 }, state: { window_open: true } });
    expect(d.actuators.window_open).toBe(false);
  });

  it("zamyka okno, gdy jest za zimno, a CO₂ nie jest za wysokie", () => {
    const d = run({ values: { co2: 950, temperature: 19 }, state: { window_open: true } });
    expect(d.actuators.window_open).toBe(false);
    expect(d.actions[0].message).toBe("Zamykam okno – za zimno (19,0 °C)");
  });

  it("zostawia otwarte okno przy zimnie, jeśli CO₂ wciąż za wysokie", () => {
    const d = run({ values: { co2: 1300, temperature: 19 }, state: { window_open: true } });
    expect(d.actuators.window_open).toBe(true);
  });

  it("nie mruga: sekwencja odczytów zmienia stan tylko na progach", () => {
    let state: DecideState = { ...STATE };
    const history: boolean[] = [];
    for (const co2 of [950, 1010, 990, 900, 860, 849, 900, 1001]) {
      const d = run({ values: { co2, temperature: 22 }, state });
      state = { ...state, ...d.actuators };
      history.push(state.window_open);
    }
    expect(history).toEqual([false, true, true, true, true, false, false, true]);
  });
});

describe("ogrzewanie", () => {
  it("włącza ogrzewanie, gdy jest za zimno", () => {
    const d = run({ values: { temperature: 18.5 } });
    expect(d.actuators.heating_on).toBe(true);
    expect(d.actions[0].message).toBe("Włączam ogrzewanie – za zimno (18,5 °C)");
  });

  it("nigdy nie grzeje przy otwartym oknie", () => {
    const d = run({ values: { co2: 1400, temperature: 18 }, state: { heating_on: true } });
    expect(d.actuators.window_open).toBe(true);
    expect(d.actuators.heating_on).toBe(false);
    expect(d.actions.map((a) => a.message)).toContain("Wyłączam ogrzewanie – okno otwarte");
  });

  it("po zamknięciu okna z powodu zimna włącza ogrzewanie", () => {
    const d = run({ values: { co2: 950, temperature: 19.5 }, state: { window_open: true } });
    // za zimno → okno się zamyka, więc wtedy wolno grzać
    expect(d.actuators.window_open).toBe(false);
    expect(d.actuators.heating_on).toBe(true);
  });

  it("wyłącza ogrzewanie dopiero powyżej min + histereza", () => {
    expect(run({ values: { temperature: 20.3 }, state: { heating_on: true } }).actuators.heating_on).toBe(true);
    expect(run({ values: { temperature: 20.6 }, state: { heating_on: true } }).actuators.heating_on).toBe(false);
  });
});

describe("żaluzje", () => {
  it("przysłania o 25% przy ostrym świetle", () => {
    const d = run({ values: { lux: 1800 }, state: { blinds_pct: 25 } });
    expect(d.actuators.blinds_pct).toBe(50);
    expect(d.actions[0].message).toBe("Przysłaniam żaluzje do 50% – ostre światło (1800 lx)");
  });

  it("odsłania o 25%, gdy jest za ciemno", () => {
    const d = run({ values: { lux: 150 }, state: { blinds_pct: 75 } });
    expect(d.actuators.blinds_pct).toBe(50);
    expect(d.actions[0].message).toMatch(/^Odsłaniam żaluzje do 50%/);
  });

  it("trzyma zakres 0–100", () => {
    expect(run({ values: { lux: 3000 }, state: { blinds_pct: 100 } }).actuators.blinds_pct).toBe(100);
    expect(run({ values: { lux: 3000 }, state: { blinds_pct: 90 } }).actuators.blinds_pct).toBe(100);
    expect(run({ values: { lux: 50 }, state: { blinds_pct: 0 } }).actuators.blinds_pct).toBe(0);
    expect(run({ values: { lux: 50 }, state: { blinds_pct: 10 } }).actuators.blinds_pct).toBe(0);
  });

  it("nie rusza żaluzji w złotym środku", () => {
    const d = run({ values: { lux: 500 }, state: { blinds_pct: 50 } });
    expect(d.actuators.blinds_pct).toBe(50);
    expect(d.actions).toHaveLength(0);
  });
});

describe("tryb ręczny", () => {
  const extreme = { co2: 2000, temperature: 15, lux: 2000 };

  it("przy wyłączonym automacie nie zmienia elementów wykonawczych", () => {
    const d = run({ values: extreme, settings: { auto_mode: false } });
    expect(d.actuators).toEqual({ window_open: false, heating_on: false, blinds_pct: 0, fan_on: false });
    expect(d.actions).toHaveLength(0);
    expect(d.signals.manual).toBe(true);
    // statusy i sygnały dalej są liczone
    expect(d.signals.status.co2).toBe("high");
    expect(d.signals.led).toBe("red");
  });

  it("override_until w przyszłości = tryb ręczny", () => {
    const d = run({
      values: extreme,
      state: { override_until: "2026-12-12T10:15:00Z" },
    });
    expect(d.signals.manual).toBe(true);
    expect(d.actions).toHaveLength(0);
  });

  it("po upływie override_until wraca automat", () => {
    const d = run({
      values: extreme,
      state: { override_until: "2026-12-12T09:59:00Z" },
    });
    expect(d.signals.manual).toBe(false);
    expect(d.actuators.window_open).toBe(true);
  });
});

describe("sygnały", () => {
  it("sygnał przerwy po break_after_min minutach bez ruchu", () => {
    expect(run({ minutesWithoutMotion: 44 }).signals.break).toBe(false);
    expect(run({ minutesWithoutMotion: 45 }).signals.break).toBe(true);
    expect(run({ minutesWithoutMotion: null }).signals.break).toBe(false);
  });

  it("postawa = status distance_cm", () => {
    expect(run({ values: { distance_cm: 15 } }).signals.posture).toBe("low");
    expect(run({ values: { distance_cm: 45 } }).signals.posture).toBe("ok");
    expect(run({ values: {} }).signals.posture).toBeNull();
  });

  it("kolor LED: 0 → green, 1 → yellow, 2+ → red", () => {
    expect(run({ values: { temperature: 22, co2: 600 } }).signals.led).toBe("green");
    expect(run({ values: { temperature: 22, co2: 1600 } }).signals.led).toBe("yellow");
    expect(run({ values: { temperature: 26, co2: 1600 } }).signals.led).toBe("red");
  });

  it("indeks równowagi liczy tylko metryki z danymi", () => {
    const d = run({ values: { temperature: 22, humidity: 45, co2: 1600, lux: 500 } });
    expect(d.signals.balance).toBe(75);
    expect(run({ values: {} }).signals.balance).toBeNull();
  });
});

describe("pogoda i wentylator", () => {
  it("upał + chłodniej na zewnątrz → okno i wentylator", () => {
    const d = run({ values: { temperature: 26 }, weather: { temperature: 12, humidity: 60 } });
    expect(d.actuators.window_open).toBe(true);
    expect(d.actuators.fan_on).toBe(true);
  });

  it("upał + cieplej na zewnątrz → okno zostaje zamknięte, działa wentylator", () => {
    const d = run({ values: { temperature: 26 }, weather: { temperature: 31, humidity: 40 } });
    expect(d.actuators.window_open).toBe(false);
    expect(d.actuators.fan_on).toBe(true);
    expect(d.actions.map((a) => a.message)).toContain("Włączam wentylator – na zewnątrz cieplej (31,0 °C), okno nie pomoże");
  });

  it("zamyka okno otwarte z powodu upału, gdy na zewnątrz zrobiło się cieplej", () => {
    const d = run({ values: { temperature: 26, co2: 700 }, weather: { temperature: 30, humidity: 40 }, state: { window_open: true } });
    expect(d.actuators.window_open).toBe(false);
    expect(d.actions[0].message).toBe("Zamykam okno – na zewnątrz cieplej (30,0 °C) niż w sali");
  });

  it("wysokie CO₂ otwiera okno mimo upału na zewnątrz (świeże powietrze ważniejsze)", () => {
    const d = run({ values: { temperature: 26, co2: 1400 }, weather: { temperature: 31, humidity: 40 } });
    expect(d.actuators.window_open).toBe(true);
    expect(d.actuators.fan_on).toBe(true);
  });

  it("bez danych pogodowych zachowuje się jak wcześniej", () => {
    const d = run({ values: { temperature: 26 }, weather: null });
    expect(d.actuators.window_open).toBe(true);
  });

  it("wentylator gaśnie dopiero poniżej progów z histerezą", () => {
    expect(run({ values: { temperature: 23.8, co2: 600 }, state: { fan_on: true } }).actuators.fan_on).toBe(true);
    expect(run({ values: { temperature: 23, co2: 900 }, state: { fan_on: true } }).actuators.fan_on).toBe(true);
    expect(run({ values: { temperature: 23, co2: 600 }, state: { fan_on: true } }).actuators.fan_on).toBe(false);
  });

  it("nie wieje, gdy w sali jest za zimno", () => {
    const d = run({ values: { temperature: 18, co2: 1400 }, state: { fan_on: true } });
    expect(d.actuators.fan_on).toBe(false);
  });

  it("tryb ręczny nie rusza wentylatora", () => {
    const d = run({ values: { temperature: 30 }, settings: { auto_mode: false } });
    expect(d.actuators.fan_on).toBe(false);
  });
});

describe("smog i deszcz", () => {
  it("smog: wysokie CO₂ nie otwiera okna, działa wentylator", () => {
    const d = run({ values: { temperature: 22, co2: 1400 }, weather: { temperature: 5, humidity: 80, smog: true } });
    expect(d.actuators.window_open).toBe(false);
    expect(d.actuators.fan_on).toBe(true);
    expect(d.actions.map((a) => a.message)).toContain("Włączam wentylator – smog na zewnątrz, okno zostaje zamknięte");
  });

  it("deszcz zamyka otwarte okno (pierwszeństwo przed smogiem)", () => {
    const d = run({
      values: { temperature: 26, co2: 1400 },
      weather: { temperature: 12, humidity: 90, rain: true, smog: true },
      state: { window_open: true },
    });
    expect(d.actuators.window_open).toBe(false);
    expect(d.actions[0].message).toBe("Zamykam okno – pada deszcz");
  });

  it("bez smogu i deszczu wietrzy normalnie", () => {
    const d = run({ values: { co2: 1400 }, weather: { temperature: 10, humidity: 60, smog: false, rain: false } });
    expect(d.actuators.window_open).toBe(true);
  });
});
