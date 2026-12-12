import { Wordmark } from "@/components/Wordmark";

export const nav = [
  ["Wagi", "wagi"],
  ["Jak działa", "jak-dziala"],
  ["Po co", "po-co"],
] as const;

export function Logo({ muted = false }: { muted?: boolean }) {
  return (
    <a href="#top" className={muted ? "text-mute transition-colors hover:text-ink" : "text-ink"} aria-label="freeschool">
      <Wordmark className={muted ? "h-5" : "h-7"} />
    </a>
  );
}

export function Arrow({ className = "size-4" }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={className} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M3 8h10M9 4l4 4-4 4" />
    </svg>
  );
}
