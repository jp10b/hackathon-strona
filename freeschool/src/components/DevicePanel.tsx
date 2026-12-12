"use client";
import { useState } from "react";
import { publicEnv } from "@/lib/env";
import { savePairing, usePairing } from "@/lib/pairing";
import { ClassPicker } from "./ClassPicker";
import { ConnectDevice } from "./ConnectDevice";
import { Dashboard } from "./Dashboard";
import { ConfigError, DashboardSkeleton } from "./States";

/** Po zalogowaniu: wybór klasy (z modelem szkoły), potem panel tej klasy. */
export function DevicePanel() {
  const pairing = usePairing();
  const [connecting, setConnecting] = useState(false);
  const { missing } = publicEnv();
  if (missing.length) return <ConfigError missing={missing} />;
  if (pairing === undefined) return <DashboardSkeleton />;
  if (pairing?.connected) return <Dashboard roomId={pairing.roomId} onUnpair={() => savePairing(null)} />;

  // klucz już wydany i czekamy na pierwszy odczyt albo użytkownik chce połączyć urządzenie
  if (pairing || connecting) {
    return (
      <ConnectDevice
        pairing={pairing}
        onBack={() => {
          savePairing(null);
          setConnecting(false);
        }}
      />
    );
  }
  return <ClassPicker onEnter={(id) => savePairing({ roomId: id, connected: true })} onConnect={() => setConnecting(true)} />;
}
