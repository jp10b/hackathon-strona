"use client";
import { Check, Copy, KeyRound, Loader2, Power, Wifi, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/client";
import { savePairing, type Pairing } from "@/lib/pairing";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { Button, cx } from "./ui";

/** Sieć, którą nadaje nieskonfigurowane urządzenie, i adres jego strony ustawień. */
const SETUP_SSID = "freeschool-setup";
const SETUP_URL = "192.168.4.1";
const POLL_MS = 3000;

export function ConnectDevice({ pairing, onBack }: { pairing: Pairing | null; onBack: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [haveKey, setHaveKey] = useState(false);
  const [key, setKey] = useState("");
  const [copied, setCopied] = useState(false);
  const pendingRoom = pairing && !pairing.connected ? pairing.roomId : null;

  // czekamy na pierwszy odczyt: urządzenie weszło do sieci i wysłało dane
  useEffect(() => {
    if (!pendingRoom || !pairing) return;
    const check = async () => {
      const { data } = await supabaseBrowser().from("readings").select("id").eq("room_id", pendingRoom).limit(1);
      if (data?.length) savePairing({ ...pairing, connected: true });
    };
    void check();
    const id = setInterval(check, POLL_MS);
    return () => clearInterval(id);
  }, [pendingRoom, pairing]);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const start = () =>
    run(async () => {
      const r = await api<{ room: { id: string }; api_key: string }>("/api/rooms", { body: { name: `Klasa ${new Date().toLocaleTimeString("pl-PL", { hour: "2-digit", minute: "2-digit" })}` } });
      savePairing({ roomId: r.room.id, apiKey: r.api_key, connected: false });
    });

  const pair = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      const r = await api<{ room_id: string }>("/api/devices/pair", { body: { api_key: key } });
      savePairing({ roomId: r.room_id, connected: true });
    });
  };

  async function copy(text: string) {
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  // Esc zamyka okno, ale nie w trakcie łączenia – żeby nie zgubić wydanego klucza
  useEffect(() => {
    if (pairing) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onBack();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [pairing, onBack]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center p-3 md:p-8" role="dialog" aria-modal="true" aria-labelledby="connect-title">
      <button type="button" aria-label="Zamknij" className="absolute inset-0 cursor-default bg-black/55 backdrop-blur-md" onClick={() => !pairing && onBack()} />
      <div className="theme-dark relative flex max-h-full w-full max-w-[760px] animate-rise flex-col overflow-hidden rounded-[28px] bg-paper text-ink shadow-[0_40px_120px_-20px_rgb(0_0_0/0.7)]">
        <header className="flex items-start justify-between gap-4 px-6 pb-2 pt-6 md:px-8">
          <div className="flex min-w-0 items-center gap-4">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-paper-deep">
              <Wifi className="size-6" />
            </span>
            <div className="min-w-0">
              <h2 id="connect-title" className="text-2xl font-medium tracking-tight">Połącz urządzenie</h2>
              <p className="text-ink-soft">{pairing ? "Wykonaj kroki po kolei. To okno samo się zamknie po pierwszym odczycie." : "Nowa klasa pojawi się na liście po pierwszym odczycie."}</p>
            </div>
          </div>
          <button type="button" onClick={onBack} className="grid size-10 shrink-0 place-items-center rounded-full bg-paper-deep hover:bg-line" aria-label={pairing ? "Anuluj łączenie" : "Zamknij"}>
            <X className="size-5" />
          </button>
        </header>

        <div className="min-h-0 overflow-y-auto px-6 pb-6 pt-4 md:px-8">
          {!pairing ? (
            <>
              <ol className="grid gap-3 sm:grid-cols-3">
                {INTRO.map(({ icon: Icon, title, body }, i) => (
                  <li key={title} className="rounded-2xl bg-card p-4">
                    <div className="flex items-center justify-between">
                      <Icon className="size-6" strokeWidth={1.7} />
                      <span className="grid size-6 place-items-center rounded-full bg-ink text-xs font-medium text-paper">{i + 1}</span>
                    </div>
                    <h3 className="mt-4 font-medium">{title}</h3>
                    <p className="mt-1 text-sm leading-snug text-ink-soft">{body}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-6 flex flex-wrap items-center gap-4">
                <Button variant="primary" className="h-12 rounded-full px-7 text-[15px]" onClick={start} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Wifi className="size-4" />} Rozpocznij łączenie
                </Button>
                <p className="text-sm text-ink-faint">Zajmie to około dwóch minut.</p>
              </div>
            </>
          ) : (
            <ol className="space-y-2.5">
              <Step n={1} title="Włącz urządzenie">
                Podłącz zasilanie. Nieskonfigurowane urządzenie nadaje własną sieć Wi-Fi <Code>{SETUP_SSID}</Code>.
              </Step>
              <Step n={2} title="Połącz się z jego siecią">
                W ustawieniach Wi-Fi telefonu lub komputera wybierz <Code>{SETUP_SSID}</Code>, a potem otwórz w przeglądarce <Code>{SETUP_URL}</Code>.
              </Step>
              <Step n={3} title="Podaj sieć szkoły i klucz urządzenia">
                Wybierz sieć Wi-Fi, z której urządzenie ma korzystać, wpisz jej hasło i wklej ten klucz:
                <div className="mt-3 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2.5 font-mono text-xs text-ink">{pairing.apiKey}</code>
                  <Button onClick={() => copy(pairing.apiKey ?? "")}>
                    {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Skopiowano" : "Kopiuj"}
                  </Button>
                </div>
              </Step>
              <Step n={4} title="Wróć do swojej sieci" active>
                Urządzenie zrestartuje się i połączy z internetem.
                <p className="mt-2 flex items-center gap-2 text-sm font-medium text-ink">
                  <Loader2 className="size-4 animate-spin" /> Czekam na urządzenie…
                </p>
              </Step>
              <li className="flex flex-wrap items-start justify-between gap-3 px-1 pt-2 text-sm text-ink-soft">
                <details className="min-w-0 flex-1">
                  <summary className="cursor-pointer hover:text-ink">Nie masz urządzenia pod ręką?</summary>
                  <p className="mt-2">Uruchom symulator w terminalu:</p>
                  <code className="mt-1 block break-all rounded-lg bg-card px-3 py-2 font-mono text-xs text-ink">npm run simulate -- --key {pairing.apiKey}</code>
                </details>
                <button type="button" className="hover:text-ink" onClick={onBack}>Anuluj</button>
              </li>
            </ol>
          )}

          {error && <p className="mt-4 rounded-lg bg-high-wash px-4 py-3 text-sm text-high" role="alert">{error}</p>}

          {!pairing && (
            <div className="mt-6 border-t border-line pt-5 text-sm text-ink-soft">
              {!haveKey ? (
                <button type="button" className="underline decoration-line underline-offset-4 hover:text-ink" onClick={() => setHaveKey(true)}>
                  Urządzenie jest już skonfigurowane? Podaj jego klucz
                </button>
              ) : (
                <form onSubmit={pair} className="flex gap-2">
                  <label htmlFor="device-key" className="sr-only">Klucz urządzenia</label>
                  <input
                    id="device-key"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="64-znakowy klucz urządzenia"
                    autoComplete="off"
                    spellCheck={false}
                    className="h-11 min-w-0 flex-1 rounded-full bg-paper-deep px-4 font-mono text-xs text-ink outline-none focus:ring-2 focus:ring-ink/40"
                  />
                  <Button type="submit" variant="primary" className="h-11 rounded-full px-6" disabled={busy || !key.trim()}>Połącz</Button>
                </form>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

const INTRO = [
  { icon: Power, title: "Włącz urządzenie", body: "Po podłączeniu zasilania nadaje własną sieć Wi-Fi." },
  { icon: Wifi, title: "Wejdź do jego sieci", body: "Z telefonu lub komputera, jak do zwykłego Wi-Fi." },
  { icon: KeyRound, title: "Podaj sieć szkoły i klucz", body: "Klucz dostaniesz tutaj, w następnym kroku." },
];

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-paper px-1.5 py-0.5 font-mono text-[13px] text-ink">{children}</code>;
}

function Step({ n, title, children, active }: { n: number; title: string; children: ReactNode; active?: boolean }) {
  return (
    <li className="flex gap-4 rounded-2xl bg-card px-5 py-4">
      <span className={cx("grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium", active ? "bg-ink text-paper" : "bg-paper-deep text-ink-soft")}>{n}</span>
      <div className="min-w-0 flex-1">
        <h3 className="font-medium text-ink">{title}</h3>
        <div className="mt-1 text-[15px] leading-relaxed text-ink-soft">{children}</div>
      </div>
    </li>
  );
}
