"use client";
import { useEffect, useState } from "react";
import { supabaseBrowser } from "@/lib/supabase/browser";
import type { Reading, Room, RoomState, Settings } from "@/lib/types";
import type { LoadError } from "./useRoomData";

const POLL_MS = 15_000;

export interface SchoolRoom {
  room: Room;
  settings: Settings | null;
  state: RoomState | null;
  reading: Reading | null;
}

interface School {
  rooms: SchoolRoom[] | null;
  error: LoadError | null;
  live: boolean;
}

async function loadSchool(): Promise<{ rooms: SchoolRoom[] } | { error: LoadError }> {
  const db = supabaseBrowser();
  const [rooms, settings, states] = await Promise.all([
    db.from("rooms").select("*").order("name"),
    db.from("settings").select("*"),
    db.from("room_state").select("*"),
  ]);
  const err = rooms.error ?? settings.error ?? states.error;
  if (err) {
    const schema = err.code === "PGRST205" || err.code === "42P01";
    return { error: { kind: schema ? "schema" : "network", message: err.message } };
  }
  const list = (rooms.data ?? []) as Room[];
  // ostatni odczyt każdej sali (sal jest kilka – osobne, równoległe zapytania)
  const readings = await Promise.all(
    list.map((r) =>
      db.from("readings").select("*").eq("room_id", r.id).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ),
  );
  return {
    rooms: list.map((room, i) => ({
      room,
      settings: ((settings.data ?? []) as Settings[]).find((s) => s.room_id === room.id) ?? null,
      state: ((states.data ?? []) as RoomState[]).find((s) => s.room_id === room.id) ?? null,
      reading: (readings[i].data as Reading | null) ?? null,
    })),
  };
}

/** Wszystkie sale szkoły na żywo: Realtime bez filtra + polling co 15 s. */
export function useSchool(): School {
  const [school, setSchool] = useState<School>({ rooms: null, error: null, live: false });

  useEffect(() => {
    let active = true;
    const apply = (res: Awaited<ReturnType<typeof loadSchool>>) => {
      if (!active) return;
      setSchool((prev) => ("error" in res ? { ...prev, error: res.error } : { ...prev, rooms: res.rooms, error: null }));
    };
    const update = (roomId: string, patch: Partial<Omit<SchoolRoom, "room">>) =>
      setSchool((prev) => ({
        ...prev,
        rooms: prev.rooms?.map((r) => (r.room.id === roomId ? { ...r, ...patch } : r)) ?? null,
      }));

    const db = supabaseBrowser();
    const channel = db
      .channel("school")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "readings" }, (p) => {
        const row = p.new as Reading;
        update(row.room_id, { reading: row });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "room_state" }, (p) => {
        const row = p.new as RoomState;
        update(row.room_id, { state: row });
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "settings" }, (p) => {
        const row = p.new as Settings;
        update(row.room_id, { settings: row });
      })
      .subscribe((status) => {
        if (active) setSchool((prev) => ({ ...prev, live: status === "SUBSCRIBED" }));
      });

    loadSchool().then(apply);
    const poll = setInterval(() => loadSchool().then(apply), POLL_MS);
    return () => {
      active = false;
      clearInterval(poll);
      void db.removeChannel(channel);
    };
  }, []);

  return school;
}
