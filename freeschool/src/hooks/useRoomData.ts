"use client";
import type { RealtimePostgresChangesPayload } from "@supabase/supabase-js";
import { useCallback, useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { Reading, Room, RoomEvent, RoomState, Settings } from "@/lib/types";

const POLL_MS = 15_000;
const EVENTS_LIMIT = 20;

export type LoadError =
  | { kind: "schema"; message: string }
  | { kind: "network"; message: string };

function toLoadError(err: { code?: string; message: string }): LoadError {
  // PGRST205 / 42P01 – tabela nie istnieje → migracja nie została wklejona
  if (err.code === "PGRST205" || err.code === "42P01" || err.code === "PGRST202") {
    return { kind: "schema", message: err.message };
  }
  return { kind: "network", message: err.message };
}

export function useRooms() {
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState<LoadError | null>(null);

  const reload = useCallback(async () => {
    const { data, error } = await supabaseBrowser().from("rooms").select("*").order("created_at");
    if (error) setError(toLoadError(error));
    else {
      setError(null);
      setRooms(data as Room[]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    supabaseBrowser()
      .from("rooms")
      .select("*")
      .order("created_at")
      .then(({ data, error }) => {
        if (!active) return;
        if (error) setError(toLoadError(error));
        else setRooms(data as Room[]);
      });
    return () => {
      active = false;
    };
  }, []);

  return { rooms, error, reload };
}

type Loaded = Pick<RoomData, "settings" | "state" | "reading" | "events" | "error"> | { error: LoadError };

async function loadRoom(id: string): Promise<Loaded> {
  const db = supabaseBrowser();
  const [settings, state, reading, events] = await Promise.all([
    db.from("settings").select("*").eq("room_id", id).maybeSingle(),
    db.from("room_state").select("*").eq("room_id", id).maybeSingle(),
    db.from("readings").select("*").eq("room_id", id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("events").select("*").eq("room_id", id).order("created_at", { ascending: false }).limit(EVENTS_LIMIT),
  ]);
  const err = settings.error ?? state.error ?? reading.error ?? events.error;
  if (err) return { error: toLoadError(err) };
  return {
    settings: settings.data as Settings | null,
    state: state.data as RoomState | null,
    reading: reading.data as Reading | null,
    events: (events.data ?? []) as RoomEvent[],
    error: null,
  };
}

export interface RoomData {
  settings: Settings | null;
  state: RoomState | null;
  reading: Reading | null;
  events: RoomEvent[];
  loaded: boolean;
  error: LoadError | null;
  live: boolean;
}

const EMPTY: RoomData = {
  settings: null,
  state: null,
  reading: null,
  events: [],
  loaded: false,
  error: null,
  live: false,
};

/**
 * Dane jednej sali: pierwsze pobranie, Realtime (postgres_changes z filtrem
 * room_id) i polling co 15 s jako zabezpieczenie.
 */
export function useRoomData(roomId: string | null) {
  const [data, setData] = useState<RoomData & { roomId: string | null }>({ ...EMPTY, roomId });

  const fetchAll = useCallback((id: string) => {
    return loadRoom(id).then((res) =>
      setData((prev) => (prev.roomId !== id ? prev : { ...prev, ...res, loaded: true })),
    );
  }, []);

  // reset przy zmianie sali (wzorzec „state from props”, bez efektu)
  if (data.roomId !== roomId) setData({ ...EMPTY, roomId });

  useEffect(() => {
    if (!roomId) return;
    const db = supabaseBrowser();
    const filter = `room_id=eq.${roomId}`;

    const channel = db
      .channel(`room:${roomId}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "readings", filter }, (p: RealtimePostgresChangesPayload<Reading>) => {
        const row = p.new as Reading;
        setData((prev) =>
          prev.reading && prev.reading.created_at > row.created_at ? prev : { ...prev, reading: row },
        );
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "room_state", filter }, (p: RealtimePostgresChangesPayload<RoomState>) => {
        setData((prev) => ({ ...prev, state: p.new as RoomState }));
      })
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "events", filter }, (p: RealtimePostgresChangesPayload<RoomEvent>) => {
        const row = p.new as RoomEvent;
        setData((prev) =>
          prev.events.some((e) => e.id === row.id)
            ? prev
            : { ...prev, events: [row, ...prev.events].slice(0, EVENTS_LIMIT) },
        );
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "settings", filter }, (p: RealtimePostgresChangesPayload<Settings>) => {
        setData((prev) => ({ ...prev, settings: p.new as Settings }));
      })
      .subscribe((status) => {
        setData((prev) => ({ ...prev, live: status === "SUBSCRIBED" }));
      });

    void fetchAll(roomId);
    const poll = setInterval(() => void fetchAll(roomId), POLL_MS);

    return () => {
      clearInterval(poll);
      void db.removeChannel(channel);
    };
  }, [roomId, fetchAll]);

  /** Lokalna aktualizacja po zapisie przez API (zanim dotrze Realtime). */
  const patch = useCallback((p: Partial<Pick<RoomData, "settings" | "state">>) => {
    setData((prev) => ({ ...prev, ...p }));
  }, []);

  const refresh = useCallback(() => {
    if (roomId) void fetchAll(roomId);
  }, [roomId, fetchAll]);

  return { ...data, patch, refresh };
}
