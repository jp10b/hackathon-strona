/**
 * Logika równowagi – czysta funkcja, bez bazy i bez sieci.
 * Na podstawie odczytów, progów i aktualnego stanu decyduje, co zrobić
 * z oknem, ogrzewaniem i żaluzjami oraz liczy sygnały dla sali.
 */
import { METRIC_KEYS, classify, formatValue, isNum, type MetricKey } from "./metrics";
import type {
  Actuators,
  Led,
  MetricStatuses,
  MetricValues,
  RoomState,
  Settings,
  Signals,
} from "./types";

export const BLINDS_STEP = 25;

export type DecideSettings = Omit<Settings, "room_id" | "updated_at">;
export type DecideState = Pick<RoomState, "window_open" | "heating_on" | "blinds_pct" | "override_until" | "fan_on">;

/** Pogoda na zewnątrz (Open-Meteo); null = brak danych */
export interface DecideWeather {
  temperature: number | null;
  humidity: number | null;
  /** Smog za oknem (Open-Meteo Air Quality albo symulacja) – okno zostaje zamknięte */
  smog?: boolean;
  /** Pada (Open-Meteo albo czujnik deszczu stacji) – okno zostaje zamknięte */
  rain?: boolean;
}

export interface DecideInput {
  values: MetricValues;
  settings: DecideSettings;
  state: DecideState;
  now: Date;
  /** Minuty od ostatniego odczytu z ruchem; null, gdy urządzenie nie mierzy ruchu */
  minutesWithoutMotion: number | null;
  /** Pogoda na zewnątrz – decyduje, czy na upał pomoże okno, czy wentylator */
  weather?: DecideWeather | null;
}

export interface Action {
  actuator: keyof Actuators;
  message: string;
}

export interface Decision {
  actuators: Actuators;
  signals: Signals;
  /** Automatyczne zmiany z opisem po polsku (puste w trybie ręcznym) */
  actions: Action[];
}

export function computeStatuses(values: MetricValues, settings: DecideSettings): MetricStatuses {
  const out = {} as MetricStatuses;
  for (const key of METRIC_KEYS) {
    out[key] = classify(values[key], settings[`${key}_min`], settings[`${key}_max`]);
  }
  return out;
}

/** Odsetek metryk (z danymi) w złotym środku, 0–100; null przy braku danych. */
export function balanceIndex(status: MetricStatuses): number | null {
  const known = METRIC_KEYS.filter((k) => status[k] !== null);
  if (known.length === 0) return null;
  const ok = known.filter((k) => status[k] === "ok").length;
  return Math.round((ok / known.length) * 100);
}

export function outOfBalance(status: MetricStatuses): MetricKey[] {
  return METRIC_KEYS.filter((k) => status[k] === "low" || status[k] === "high");
}

export function ledColor(status: MetricStatuses): Led {
  const n = outOfBalance(status).length;
  if (n === 0) return "green";
  if (n === 1) return "yellow";
  return "red";
}

export function isManual(
  settings: Pick<DecideSettings, "auto_mode">,
  state: Pick<DecideState, "override_until">,
  now: Date,
): boolean {
  if (!settings.auto_mode) return true;
  return state.override_until !== null && now.getTime() < new Date(state.override_until).getTime();
}

/** Na zewnątrz musi być co najmniej tyle stopni chłodniej, żeby okno chłodziło salę */
export const OUTDOOR_COOLER_BY = 1;

export function decide({ values, settings: s, state, now, minutesWithoutMotion, weather }: DecideInput): Decision {
  const status = computeStatuses(values, s);
  const manual = isManual(s, state, now);

  const signals: Signals = {
    break: isNum(minutesWithoutMotion) && minutesWithoutMotion >= s.break_after_min,
    posture: status.distance_cm,
    led: ledColor(status),
    balance: balanceIndex(status),
    manual,
    status,
  };

  const actuators: Actuators = {
    window_open: state.window_open,
    heating_on: state.heating_on,
    blinds_pct: state.blinds_pct,
    fan_on: Boolean(state.fan_on),
  };
  const actions: Action[] = [];

  if (manual) return { actuators, signals, actions };

  const temp = isNum(values.temperature) ? values.temperature : null;
  const co2 = isNum(values.co2) ? values.co2 : null;
  const lux = isNum(values.lux) ? values.lux : null;

  // --- Okno (z histerezą) ---------------------------------------------
  const co2High = co2 !== null && co2 > s.co2_max;
  const tempHigh = temp !== null && temp > s.temperature_max;
  const outside = weather && isNum(weather.temperature) ? weather.temperature : null;
  // czy otwarte okno ochłodzi salę? (bez danych pogodowych zakładamy, że tak)
  const outsideCooler = outside === null || temp === null || outside < temp - OUTDOOR_COOLER_BY;
  const heatNeedsWindow = tempHigh && outsideCooler;
  // deszcz i smog mają pierwszeństwo przed wietrzeniem (jak w stacji: deszcz > smog > zimno > duszno)
  const blocked = weather?.rain ? "pada deszcz" : weather?.smog ? "smog na zewnątrz" : null;

  if (!actuators.window_open) {
    if ((co2High || heatNeedsWindow) && !blocked) {
      actuators.window_open = true;
      actions.push({
        actuator: "window_open",
        message: co2High
          ? `Otwieram okno – CO₂ ${formatValue("co2", co2)}`
          : `Otwieram okno – za gorąco (${formatValue("temperature", temp)})`,
      });
    }
  } else {
    const co2Recovered = co2 === null || co2 < s.co2_max - s.co2_hyst;
    const tempRecovered = temp === null || temp < s.temperature_max - s.temperature_hyst;
    const tooCold = temp !== null && temp < s.temperature_min && !co2High;
    const warmerOutside = tempHigh && !outsideCooler && !co2High;

    if (blocked) {
      actuators.window_open = false;
      actions.push({ actuator: "window_open", message: `Zamykam okno – ${blocked}` });
    } else if (tooCold) {
      actuators.window_open = false;
      actions.push({
        actuator: "window_open",
        message: `Zamykam okno – za zimno (${formatValue("temperature", temp)})`,
      });
    } else if (warmerOutside) {
      actuators.window_open = false;
      actions.push({
        actuator: "window_open",
        message: `Zamykam okno – na zewnątrz cieplej (${formatValue("temperature", outside)}) niż w sali`,
      });
    } else if (co2Recovered && tempRecovered) {
      actuators.window_open = false;
      actions.push({
        actuator: "window_open",
        message:
          co2 !== null
            ? `Zamykam okno – powietrze znów świeże (CO₂ ${formatValue("co2", co2)})`
            : `Zamykam okno – temperatura w normie (${formatValue("temperature", temp)})`,
      });
    }
  }

  // --- Ogrzewanie (nigdy przy otwartym oknie) --------------------------
  if (actuators.window_open) {
    if (actuators.heating_on) {
      actuators.heating_on = false;
      actions.push({ actuator: "heating_on", message: "Wyłączam ogrzewanie – okno otwarte" });
    }
  } else if (temp !== null) {
    if (!actuators.heating_on && temp < s.temperature_min) {
      actuators.heating_on = true;
      actions.push({
        actuator: "heating_on",
        message: `Włączam ogrzewanie – za zimno (${formatValue("temperature", temp)})`,
      });
    } else if (actuators.heating_on && temp > s.temperature_min + s.temperature_hyst) {
      actuators.heating_on = false;
      actions.push({
        actuator: "heating_on",
        message: `Wyłączam ogrzewanie – temperatura w normie (${formatValue("temperature", temp)})`,
      });
    }
  }

  // --- Wentylator (pogoda decyduje, czy upał zbije okno, czy wiatrak) ---
  const tooColdForFan = temp !== null && temp < s.temperature_min;
  if (!actuators.fan_on && !tooColdForFan && (tempHigh || co2High)) {
    actuators.fan_on = true;
    actions.push({
      actuator: "fan_on",
      message: blocked
        ? `Włączam wentylator – ${blocked}, okno zostaje zamknięte`
        : tempHigh
        ? !outsideCooler
          ? `Włączam wentylator – na zewnątrz cieplej (${formatValue("temperature", outside)}), okno nie pomoże`
          : `Włączam wentylator – za gorąco (${formatValue("temperature", temp)})`
        : `Włączam wentylator – wspomagam wietrzenie (CO₂ ${formatValue("co2", co2)})`,
    });
  } else if (actuators.fan_on) {
    const heatGone = temp === null || temp < s.temperature_max - s.temperature_hyst;
    const co2Gone = co2 === null || co2 < s.co2_max - s.co2_hyst;
    if (tooColdForFan) {
      actuators.fan_on = false;
      actions.push({ actuator: "fan_on", message: `Wyłączam wentylator – za zimno (${formatValue("temperature", temp)})` });
    } else if (heatGone && co2Gone) {
      actuators.fan_on = false;
      actions.push({ actuator: "fan_on", message: "Wyłączam wentylator – powietrze i temperatura w normie" });
    }
  }

  // --- Żaluzje (krok co 25%) -------------------------------------------
  if (lux !== null) {
    if (lux > s.lux_max && actuators.blinds_pct < 100) {
      actuators.blinds_pct = Math.min(100, actuators.blinds_pct + BLINDS_STEP);
      actions.push({
        actuator: "blinds_pct",
        message: `Przysłaniam żaluzje do ${actuators.blinds_pct}% – ostre światło (${formatValue("lux", lux)})`,
      });
    } else if (lux < s.lux_min && actuators.blinds_pct > 0) {
      actuators.blinds_pct = Math.max(0, actuators.blinds_pct - BLINDS_STEP);
      actions.push({
        actuator: "blinds_pct",
        message: `Odsłaniam żaluzje do ${actuators.blinds_pct}% – za ciemno (${formatValue("lux", lux)})`,
      });
    }
  }

  return { actuators, signals, actions };
}
