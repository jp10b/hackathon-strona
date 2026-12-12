"use client";
import { useCallback, useSyncExternalStore } from "react";

const listeners = new Set<() => void>();

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

/** Przełącznik zapamiętany w tej przeglądarce (localStorage); domyślnie wyłączony. */
export function useStoredFlag(key: string): [boolean, (on: boolean) => void] {
  const on = useSyncExternalStore(
    subscribe,
    () => localStorage.getItem(key) === "1",
    () => false,
  );
  const set = useCallback(
    (next: boolean) => {
      if (next) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
      listeners.forEach((l) => l());
    },
    [key],
  );
  return [on, set];
}
