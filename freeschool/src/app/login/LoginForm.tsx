"use client";
import { Scale } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/client";

export function LoginForm() {
  const params = useSearchParams();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/login", { body: { password } });
      const next = params.get("next");
      // tylko ścieżki wewnętrzne
      router.replace(next && next.startsWith("/") && !next.startsWith("//") ? next : "/");
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={submit}
      className="w-full max-w-sm rounded-2xl border border-line bg-card/90 p-8 shadow-[0_10px_30px_-18px_rgb(60_45_20/0.35)]"
    >
      <span className="grid size-12 place-items-center rounded-full bg-ink text-gold-soft">
        <Scale className="size-6" strokeWidth={1.8} />
      </span>
      <h1 className="mt-5 font-serif text-3xl font-semibold tracking-tight">Równowaga</h1>
      <p className="mt-1 text-ink-soft">Panel nauczyciela. Podaj hasło, aby wejść.</p>

      <label htmlFor="password" className="mt-6 block text-sm font-medium">
        Hasło
      </label>
      <input
        id="password"
        type="password"
        autoComplete="current-password"
        autoFocus
        required
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        className="mt-1.5 w-full rounded-xl border border-line bg-paper px-4 py-2.5"
      />
      {error && <p className="mt-3 text-sm text-high" role="alert">{error}</p>}
      <button
        type="submit"
        disabled={busy}
        className="mt-6 w-full rounded-full bg-ink px-4 py-2.5 font-medium text-card transition-colors hover:bg-ink/85 disabled:opacity-50"
      >
        {busy ? "Sprawdzam…" : "Wejdź"}
      </button>
    </form>
  );
}
