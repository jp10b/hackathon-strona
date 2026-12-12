"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Wordmark } from "@/components/Wordmark";
import { api } from "@/lib/client";
import { supabaseAuth } from "@/lib/supabase/browser";

/** tylko ścieżki wewnętrzne */
function safeNext(next: string | null): string {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 18 18" className="size-[18px]" aria-hidden>
      <path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62z" />
      <path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.33-1.58-5.04-3.71H.96v2.33A9 9 0 0 0 9 18z" />
      <path fill="#FBBC05" d="M3.96 10.71a5.41 5.41 0 0 1 0-3.42V4.96H.96a9 9 0 0 0 0 8.08l3-2.33z" />
      <path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.96l3 2.33C4.67 5.16 6.66 3.58 9 3.58z" />
    </svg>
  );
}

export function LoginForm({ passwordEnabled }: { passwordEnabled: boolean }) {
  const params = useSearchParams();
  const router = useRouter();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(params.get("error_description"));
  const [busy, setBusy] = useState<"google" | "password" | null>(params.get("code") ? "google" : null);
  const exchanged = useRef(false);

  const next = safeNext(params.get("next"));
  const code = params.get("code");

  // Powrót z Google: kod -> sesja Supabase -> cookie panelu.
  useEffect(() => {
    if (!code || exchanged.current) return;
    exchanged.current = true;
    (async () => {
      try {
        const auth = supabaseAuth().auth;
        const { data, error: exchangeError } = await auth.exchangeCodeForSession(code);
        if (exchangeError || !data.session) throw new Error(exchangeError?.message ?? "Logowanie nie powiodło się");
        await api("/api/login/google", { body: { access_token: data.session.access_token } });
        await auth.signOut({ scope: "local" });
        router.replace(next);
        router.refresh();
      } catch (err) {
        await supabaseAuth().auth.signOut({ scope: "local" }).catch(() => {});
        setError((err as Error).message);
        setBusy(null);
        router.replace(`/login?next=${encodeURIComponent(next)}`);
      }
    })();
  }, [code, next, router]);

  async function google() {
    setBusy("google");
    setError(null);
    try {
      const { error: oauthError } = await supabaseAuth().auth.signInWithOAuth({
        provider: "google",
        options: { redirectTo: `${window.location.origin}/login?next=${encodeURIComponent(next)}` },
      });
      if (oauthError) throw oauthError;
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy("password");
    setError(null);
    try {
      await api("/api/login", { body: { password } });
      router.replace(next);
      router.refresh();
    } catch (err) {
      setError((err as Error).message);
      setBusy(null);
    }
  }

  return (
    <div className="w-full max-w-[400px] text-center">
      <Wordmark className="mx-auto h-9" />
      <h1 className="mt-10 text-4xl font-medium tracking-[-0.03em]">Witaj ponownie</h1>
      <p className="mt-3 text-lg text-ink-soft">Panel nauczyciela freeschool.</p>

      <button
        type="button"
        onClick={google}
        disabled={busy !== null}
        className="mt-10 flex h-14 w-full items-center justify-center gap-3 rounded-full border border-line text-lg font-medium transition-colors hover:bg-paper-deep disabled:opacity-50"
      >
        <GoogleIcon />
        {busy === "google" ? "Łączę z Google…" : "Zaloguj się przez Google"}
      </button>

      {error && <p className="mt-4 text-high" role="alert">{error}</p>}

      {passwordEnabled && (
        <form onSubmit={submit}>
          <p className="my-6 flex items-center gap-4 text-ink-soft">
            <span className="h-px flex-1 bg-line" /> lub <span className="h-px flex-1 bg-line" />
          </p>
          <label htmlFor="password" className="sr-only">Hasło awaryjne</label>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            placeholder="Hasło awaryjne"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-14 w-full rounded-2xl bg-paper-deep px-5 text-lg outline-none placeholder:text-ink-faint focus:ring-2 focus:ring-ink/40"
          />
          <button type="submit" disabled={busy !== null} className="mt-4 h-14 w-full rounded-full bg-ink text-lg font-medium text-paper transition-opacity hover:opacity-90 disabled:opacity-50">
            {busy === "password" ? "Sprawdzam…" : "Wejdź"}
          </button>
        </form>
      )}
    </div>
  );
}
