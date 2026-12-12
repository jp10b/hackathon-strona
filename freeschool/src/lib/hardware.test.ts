import { describe, expect, it } from "vitest";
import { StationJson, fromStationJson, kLine, parseLines, toValues, weightToValue } from "./hardware";

const S = { noise_db_min: 0, noise_db_max: 65, co2_max: 1000 };

describe("linie S/O ze stacji Nano 33 BLE", () => {
  it("czyta przykład z docs/architektura_aktualna.md", () => {
    const { report, rejected } = parseLines("S,242,39,15,-44,-25,0,OK\nO,1,-100,0,95,0,0,0\n");
    expect(rejected).toBe(0);
    expect(report).toMatchObject({
      temperature: 24.2,
      humidity: 39,
      airWeight: -44,
      noiseWeight: -25,
      stationWindow: { open: false, reason: "OK" },
    });
    expect(report!.bands).toEqual([{ id: "1", weight: -100, activity: 0, stillSeconds: 95, steps: 0 }]);
  });

  it("-999 / -1 to brak odczytu czujnika", () => {
    const { report } = parseLines("S,-999,-1,0,0,0,0,start");
    expect(report!.temperature).toBeNull();
    expect(report!.humidity).toBeNull();
  });

  it("odrzuca przekłamane linie i pomija śmieci (E, [diag])", () => {
    const { report, rejected } = parseLines("E\n[diag] millis=1\nO,,-90,1,2,3,4,5\nO,0,0,0,0,0,0,0\nS,24x,1");
    expect(report).toBeNull();
    expect(rejected).toBe(3);
  });

  it("ostatnia linia wygrywa, opaski po id", () => {
    const { report } = parseLines("S,200,40,0,0,0,0,OK\nO,1,0,10,0,5,0,0\nS,210,41,0,0,0,1,duszno\nO,1,0,30,0,9,0,0\nO,2,0,50,4,1,0,0");
    expect(report!.temperature).toBe(21);
    expect(report!.stationWindow).toEqual({ open: true, reason: "duszno" });
    expect(report!.bands.map((b) => [b.id, b.activity])).toEqual([["1", 30], ["2", 50]]);
  });
});

describe("JSON z docs/api_dla_zespolu_web.md", () => {
  const sample = {
    stacja: "klasa-1",
    uptime_s: 120,
    powietrze: { temperatura_c: 23.4, wilgotnosc_proc: 41, gaz_wzrost: 160, smog_surowy: 150, zewn_smog: false, deszcz: true, okno_otwarte: true, powod_okna: "duszno", waga: -60 },
    gwar: { db_ponad_tlo: 9.5, strefa: "praca", waga: 10 },
    opaski: [
      { id: "opaska-1", polaczona: true, aktywnosc_proc: 40, sekundy_bezruchu: 60, waga: 0 },
      { id: "opaska-2", polaczona: false, aktywnosc_proc: 0, sekundy_bezruchu: 999, waga: -100 },
    ],
  };

  it("mapuje pola i pomija niepołączone opaski", () => {
    const r = fromStationJson(StationJson.parse(sample));
    expect(r).toMatchObject({ temperature: 23.4, humidity: 41, gasRise: 160, rain: true, windowOpen: true, noiseWeight: 10 });
    expect(r.bands).toHaveLength(1);
  });

  it("wartości do bazy: gaz → ekwiwalent CO₂, ruch, bezruch w minutach", () => {
    const v = toValues(fromStationJson(StationJson.parse(sample)), S);
    // 160 = 2 × próg gazu → 420 + 2 × (1000 − 420)
    expect(v.values.co2).toBe(1580);
    expect(v.values.motion_level).toBe(40);
    expect(v.values.window_open).toBe(true);
    expect(v.minutesWithoutMotion).toBe(1);
    expect(v.rain).toBe(true);
  });
});

describe("skalowanie wag", () => {
  it("±35 to granice złotego środka", () => {
    expect(weightToValue(0, 0, 65)).toBe(32.5);
    expect(weightToValue(35, 0, 65)).toBe(65);
    expect(weightToValue(-35, 40, 60)).toBe(40);
  });

  it("chaos w gwarze przekracza próg hałasu, cisza nie schodzi poniżej 0 dB", () => {
    const loud = toValues(parseLines("S,220,40,300,0,90,0,OK").report!, S);
    expect(loud.values.noise_db!).toBeGreaterThan(S.noise_db_max);
    const quiet = toValues(parseLines("S,220,40,0,0,-100,0,OK").report!, S);
    expect(quiet.values.noise_db).toBe(0);
    expect(quiet.minutesWithoutMotion).toBeNull();
  });
});

describe("linia K dla wykonawcy", () => {
  it("K,<grzanie>,<okno>,<wentylator>,<przerwa>", () => {
    expect(kLine({ heating_on: true, window_open: false, fan_on: null, break_signal: true })).toBe("K,1,0,0,1");
  });
});

describe("linie UNO sterowanego telefonem", () => {
  const s = { noise_db_min: 35, noise_db_max: 60, co2_max: 1000 };
  it("T: wartości wprost, ruch liczony z historii", () => {
    const { report } = parseLines("T,231,45,50,80\n");
    expect(report?.temperature).toBe(23.1);
    const v = toValues(report!, s);
    expect(v.values.noise_db).toBe(47.5);
    expect(v.values.motion_level).toBe(80);
    expect(v.minutesWithoutMotion).toBeUndefined();
  });
  it("R: ręczna zmiana bez pomiarów", () => {
    const { report, rejected } = parseLines("R,1,0,1\nR,2,0,0\n");
    expect(rejected).toBe(1);
    expect(report?.manual).toEqual({ window_open: true, heating_on: false, fan_on: true });
  });
});
