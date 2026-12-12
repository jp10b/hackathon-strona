"use client";
import { useEffect, useState } from "react";

export interface HardwareStatus {
  online: boolean;
  last_seen_at: string | null;
}

/** Czy płytka sali (most na komputerze albo urządzenie) odzywa się do serwera – odpytywane co 3 s. */
export function useHardware(roomId: string | null): HardwareStatus {
  const [status, setStatus] = useState<HardwareStatus>({ online: false, last_seen_at: null });

  useEffect(() => {
    if (!roomId) return;
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch(`/api/hardware?room_id=${roomId}`, { cache: "no-store" });
        if (!res.ok) return;
        const json = (await res.json()) as HardwareStatus;
        if (alive) setStatus({ online: json.online, last_seen_at: json.last_seen_at });
      } catch {
        /* sieć chwilowo niedostępna – zostaje poprzedni stan */
      }
    };
    load();
    const id = setInterval(load, 3000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [roomId]);

  return status;
}
