"use client";
import { useMemo, useSyncExternalStore } from "react";

/**
 * Urządzenie połączone z tą przeglądarką. `connected: false` = klucz wydany,
 * panel czeka na pierwszy odczyt. Trzymane w localStorage.
 */
export interface Pairing {
  roomId: string;
  apiKey?: string;
  connected: boolean;
}

const KEY = "freeschool-device";
const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function savePairing(p: Pairing | null) {
  if (p) localStorage.setItem(KEY, JSON.stringify(p));
  else localStorage.removeItem(KEY);
  listeners.forEach((l) => l());
}

/** `undefined` = jeszcze nie wiemy (render na serwerze), `null` = brak urządzenia. */
export function usePairing(): Pairing | null | undefined {
  const raw = useSyncExternalStore<string | null | undefined>(
    subscribe,
    () => localStorage.getItem(KEY),
    () => undefined,
  );
  return useMemo(() => {
    if (raw === undefined) return undefined;
    if (!raw) return null;
    try {
      const p = JSON.parse(raw) as Pairing;
      return typeof p.roomId === "string" ? p : null;
    } catch {
      return null;
    }
  }, [raw]);
}
