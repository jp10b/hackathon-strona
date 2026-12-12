"use client";
import { Check, Copy, KeyRound, Loader2, Power, Wifi } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/client";
import { savePairing, type Pairing } from "@/lib/pairing";
import { supabaseBrowser } from "@/lib/supabase/browser";
import { GlassPanel, GlassScene } from "./GlassScene";
import { Button, cx } from "./ui";
import { Wordmark } from "./Wordmark";

/** Sieć, którą nadaje nieskonfigurowane urządzenie, i adres jego strony ustawień. */
const SETUP_SSID = "freeschool-setup";
const SETUP_URL = "192.168.4.1";
const POLL_MS = 3000;

export function ConnectDevice({ pairing, onBack }: { pairing: Pairing | null; onBack: () => void }) {
  const router = useRouter();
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

  async function logout() {
    await api("/api/logout", { method: "POST" }).catch(() => null);
    router.replace("/login");
    router.refresh();
  }

  const tile = "rounded-2xl border border-white/70 bg-white/55 shadow-[0_1px_2px_rgb(23_24_26/0.06)]";

  return (
    <GlassScene>
      <GlassPanel radius={30} className="relative mx-auto mt-4 flex h-[60px] w-[calc(100%-24px)] max-w-[860px] items-center justify-between pl-6 pr-3">
        <button type="button" onClick={onBack} className="flex items-center gap-3 rounded-full py-2 pr-3 text-[15px] font-medium" aria-label="Wróć do klas">
          <Wordmark className="h-6" />
          <span className="text-ink/60">← Klasy</span>
        </button>
        <button type="button" onClick={logout} className="rounded-full px-4 py-2 text-[15px] font-medium hover:bg-white/50">Wyloguj</button>
      </GlassPanel>

      <main className="relative mx-auto max-w-[860px] px-3 pb-16 pt-10 md:pt-14">
        <GlassPanel radius={32} className="overflow-hidden">
          <div className="px-6 pt-10 text-center md:px-12">
            <span className={cx("mx-auto grid size-14 place-items-center", tile)}>
              <Wifi className="size-7" />
            </span>
            <h1 className="mt-6 text-4xl font-medium tracking-[-0.03em] md:text-5xl">Połącz urządzenie</h1>
            <p className="mx-auto mt-4 max-w-xl text-lg text-ink/70">
              Nowa klasa pojawi się na liście, gdy urządzenie freeschool wejdzie do sieci Wi-Fi i wyśle pierwszy odczyt.
            </p>
          </div>

          {!pairing ? (
            <div className="px-6 pb-10 pt-10 md:px-12">
              <ol className="relative grid gap-4 sm:grid-cols-3">
                <span aria-hidden className="absolute left-[16%] right-[16%] top-7 hidden border-t border-dashed border-ink/25 sm:block" />
                {INTRO.map(({ icon: Icon, title, body }, i) => (
                  <li key={title} className="relative flex gap-4 sm:block sm:text-center">
                    <span className={cx("relative grid size-14 shrink-0 place-items-center sm:mx-auto", tile)}>
                      <Icon className="size-6" strokeWidth={1.7} />
                      <span className="absolute -right-2 -top-2 grid size-6 place-items-center rounded-full bg-ink text-xs font-medium text-card">{i + 1}</span>
                    </span>
                    <div className="sm:mt-4">
                      <h2 className="font-medium">{title}</h2>
                      <p className="mt-1 text-sm leading-snug text-ink/70">{body}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <div className="mt-10 text-center">
                <Button variant="primary" className="h-12 rounded-full px-7 text-[15px]" onClick={start} disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : <Wifi className="size-4" />} Rozpocznij łączenie
                </Button>
                <p className="mt-3 text-sm text-ink/60">Zajmie to około dwóch minut.</p>
              </div>
            </div>
          ) : (
            <ol className="mt-8 space-y-3 px-4 pb-4 md:px-8">
              <Step n={1} title="Włącz urządzenie">
                Podłącz zasilanie. Nieskonfigurowane urządzenie nadaje własną sieć Wi-Fi <Code>{SETUP_SSID}</Code>.
              </Step>
              <Step n={2} title="Połącz się z jego siecią">
                W ustawieniach Wi-Fi telefonu lub komputera wybierz <Code>{SETUP_SSID}</Code>, a potem otwórz w przeglądarce{" "}
                <Code>{SETUP_URL}</Code>.
              </Step>
              <Step n={3} title="Podaj sieć szkoły i klucz urządzenia">
                Wybierz sieć Wi-Fi, z której urządzenie ma korzystać, wpisz jej hasło i wklej ten klucz:
                <div className="mt-3 flex items-center gap-2">
                  <code className="min-w-0 flex-1 truncate rounded-lg border border-white/70 bg-white/70 px-3 py-2 font-mono text-xs text-ink">
                    {pairing.apiKey}
                  </code>
                  <Button onClick={() => copy(pairing.apiKey ?? "")}>
                    {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? "Skopiowano" : "Kopiuj"}
                  </Button>
                </div>
              </Step>
              <Step n={4} title="Wróć do swojej sieci" active>
                Urządzenie zrestartuje się i połączy z internetem. Ta strona sama przejdzie do panelu po pierwszym odczycie.
                <p className="mt-3 flex items-center gap-2 text-sm font-medium text-ink">
                  <Loader2 className="size-4 animate-spin" /> Czekam na urządzenie…
                </p>
              </Step>
              <li className="flex flex-wrap items-center justify-between gap-3 px-2 py-2 text-sm text-ink/70">
                <details className="min-w-0">
                  <summary className="cursor-pointer hover:text-ink">Nie masz urządzenia pod ręką?</summary>
                  <p className="mt-2">Uruchom symulator w terminalu:</p>
                  <code className="mt-1 block break-all rounded-lg bg-ink px-3 py-2 font-mono text-xs text-card">
                    npm run simulate -- --key {pairing.apiKey}
                  </code>
                </details>
                <button type="button" className="hover:text-ink" onClick={() => savePairing(null)}>Anuluj</button>
              </li>
            </ol>
          )}

          {error && <p className="mx-6 mb-6 rounded-lg bg-high-wash px-4 py-3 text-sm text-high md:mx-12" role="alert">{error}</p>}

          {!pairing && (
            <div className="border-t border-ink/10 px-6 py-5 text-center text-sm text-ink/70 md:px-12">
              {!haveKey ? (
                <button type="button" className="underline decoration-ink/25 underline-offset-4 hover:text-ink" onClick={() => setHaveKey(true)}>
                  Urządzenie jest już skonfigurowane? Podaj jego klucz
                </button>
              ) : (
                <form onSubmit={pair} className="mx-auto flex max-w-xl gap-2">
                  <label htmlFor="device-key" className="sr-only">Klucz urządzenia</label>
                  <input
                    id="device-key"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    placeholder="64-znakowy klucz urządzenia"
                    autoComplete="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 rounded-lg border border-white/70 bg-white/70 px-3 py-2 font-mono text-xs text-ink"
                  />
                  <Button type="submit" variant="primary" disabled={busy || !key.trim()}>Połącz</Button>
                </form>
              )}
            </div>
          )}
        </GlassPanel>
      </main>
    </GlassScene>
  );
}

const INTRO = [
  { icon: Power, title: "Włącz urządzenie", body: "Po podłączeniu zasilania nadaje własną sieć Wi-Fi." },
  { icon: Wifi, title: "Wejdź do jego sieci", body: "Z telefonu lub komputera, jak do zwykłego Wi-Fi." },
  { icon: KeyRound, title: "Podaj sieć szkoły i klucz", body: "Klucz dostaniesz tutaj, w następnym kroku." },
];

function Code({ children }: { children: ReactNode }) {
  return <code className="rounded bg-white/80 px-1.5 py-0.5 font-mono text-[13px] text-ink">{children}</code>;
}

function Step({ n, title, children, active }: { n: number; title: string; children: ReactNode; active?: boolean }) {
  return (
    <li className="flex gap-4 rounded-2xl border border-white/70 bg-white/55 px-5 py-4">
      <span
        className={cx(
          "grid size-7 shrink-0 place-items-center rounded-full text-sm font-medium",
          active ? "bg-ink text-card" : "border border-ink/15 bg-white/70 text-ink-soft",
        )}
      >
        {n}
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-medium text-ink">{title}</h2>
        <div className="mt-1 text-[15px] leading-relaxed text-ink/70">{children}</div>
      </div>
    </li>
  );
}
