import { AlertTriangle, Database, Radio } from "lucide-react";
import type { ReactNode } from "react";
import { Card, Skeleton } from "./ui";

export function DashboardSkeleton() {
  return (
    <div className="mx-auto max-w-[1440px] space-y-6 px-4 py-6 md:px-8" aria-busy="true" aria-label="Wczytywanie">
      <Skeleton className="h-14" />
      <Skeleton className="h-80" />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-52" />
        ))}
      </div>
      <div className="grid gap-6 lg:grid-cols-3">
        <Skeleton className="h-96 lg:col-span-2" />
        <Skeleton className="h-96" />
      </div>
    </div>
  );
}

function Screen({ icon, title, children }: { icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-screen max-w-2xl place-items-center px-4 py-10">
      <Card className="w-full p-8 md:p-10">
        <div className="mb-4 grid size-12 place-items-center rounded-full bg-gold-soft text-gold-deep">{icon}</div>
        <h1 className="font-serif text-3xl font-semibold tracking-tight">{title}</h1>
        <div className="mt-4 space-y-3 text-ink-soft [&_code]:rounded [&_code]:bg-paper-deep [&_code]:px-1.5 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-sm [&_code]:text-ink">
          {children}
        </div>
      </Card>
    </main>
  );
}

export function ConfigError({ missing }: { missing: string[] }) {
  return (
    <Screen icon={<AlertTriangle className="size-6" />} title="Brakuje konfiguracji">
      <p>Aplikacja nie zna adresu lub klucza Supabase. Uzupełnij plik <code>.env.local</code> (wzór w <code>.env.example</code>):</p>
      <ul className="list-inside list-disc">
        {missing.map((m) => (
          <li key={m}>
            <code>{m}</code>
          </li>
        ))}
      </ul>
      <p>Potem zrestartuj <code>npm run dev</code>. Na Vercel dodaj zmienne w Settings → Environment Variables i zrób redeploy.</p>
    </Screen>
  );
}

export function SchemaMissing({ message }: { message: string }) {
  return (
    <Screen icon={<Database className="size-6" />} title="Baza czeka na migrację">
      <p>Supabase odpowiada, ale nie ma jeszcze tabel aplikacji.</p>
      <ol className="list-inside list-decimal space-y-1">
        <li>Otwórz projekt w Supabase → <strong>SQL Editor</strong> → New query.</li>
        <li>Wklej całą zawartość <code>supabase/migrations/20261212000000_rownowaga.sql</code> i kliknij Run.</li>
        <li>Odśwież tę stronę.</li>
      </ol>
      <p className="text-xs text-ink-faint">Szczegóły: {message}</p>
    </Screen>
  );
}

export function LoadFailed({ message }: { message: string }) {
  return (
    <Screen icon={<AlertTriangle className="size-6" />} title="Nie mogę połączyć się z bazą">
      <p>{message}</p>
      <p>Sprawdź <code>NEXT_PUBLIC_SUPABASE_URL</code> i <code>NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY</code> oraz połączenie z internetem.</p>
    </Screen>
  );
}

export function WaitingForData({ apiKeyHint }: { apiKeyHint: string }) {
  return (
    <Card className="flex flex-col gap-4 p-6 md:flex-row md:items-center md:p-8">
      <div className="grid size-12 shrink-0 place-items-center rounded-full bg-gold-soft text-gold-deep">
        <Radio className="size-6 animate-pulse" />
      </div>
      <div className="min-w-0 flex-1">
        <h2 className="font-serif text-2xl font-semibold">Czekam na pierwszy odczyt z ESP32…</h2>
        <p className="mt-1 text-ink-soft">
          Podłącz urządzenie albo uruchom symulator w drugim terminalu (klucz znajdziesz w Ustawieniach → Urządzenia):
        </p>
        <pre className="mt-3 overflow-x-auto rounded-xl bg-ink px-4 py-3 font-mono text-sm text-gold-soft">
          npm run simulate -- --key {apiKeyHint} --scenario stuffy
        </pre>
      </div>
    </Card>
  );
}
