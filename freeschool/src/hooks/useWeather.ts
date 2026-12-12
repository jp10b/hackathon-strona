"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

export interface ClientWeather {
  temperature: number;
  humidity: number;
  observed_at: string;
  forecast: { time: string; temperature: number }[];
}

const REFRESH_MS = 10 * 60_000;

/** Pogoda na zewnątrz z backendu (/api/weather → Open-Meteo, cache 10 min). */
export function useWeather(): ClientWeather | null {
  const [weather, setWeather] = useState<ClientWeather | null>(null);
  useEffect(() => {
    let active = true;
    const load = () =>
      api<{ weather: ClientWeather }>("/api/weather")
        .then((r) => active && setWeather(r.weather))
        .catch(() => null);
    void load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      active = false;
      clearInterval(id);
    };
  }, []);
  return weather;
}
