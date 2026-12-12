"use client";
import { useState } from "react";
import { publicEnv } from "@/lib/env";
import { savePairing, usePairing } from "@/lib/pairing";
import { ClassPicker } from "./ClassPicker";
import { CodeWave } from "./CodeWave";
import { ConnectDevice } from "./ConnectDevice";
import { Dashboard } from "./Dashboard";
import { ConfigError, DashboardSkeleton } from "./States";

/** Po zalogowaniu: wybór klasy (z modelem szkoły), potem panel tej klasy. */
export function DevicePanel() {
  const pairing = usePairing();
  const [connecting, setConnecting] = useState(false);
  const [entering, setEntering] = useState<string | null>(null);
  const { missing } = publicEnv();
  if (missing.length) return <ConfigError missing={missing} />;
  if (pairing === undefined) return <DashboardSkeleton />;

  // lista klas zostaje w tle; łączenie urządzenia otwiera się nad nią jako okno
  const closeConnect = () => {
    savePairing(null);
    setConnecting(false);
  };
  return (
    <>
      {pairing?.connected ? (
        <Dashboard roomId={pairing.roomId} onUnpair={() => savePairing(null)} />
      ) : (
        <>
          <ClassPicker onEnter={setEntering} onConnect={() => setConnecting(true)} />
          {(pairing || connecting) && <ConnectDevice pairing={pairing} onBack={closeConnect} />}
        </>
      )}
      {/* wejście do klasy: fala znaków zakrywa listę, pod nią podmieniamy widok na tablicę */}
      {entering && <CodeWave key={entering} onCovered={() => savePairing({ roomId: entering, connected: true })} onDone={() => setEntering(null)} />}
    </>
  );
}
