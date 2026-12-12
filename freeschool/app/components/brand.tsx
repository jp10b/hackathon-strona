export const nav = [
  ["Problem", "problem"],
  ["Wagi", "wagi"],
  ["Jak działa", "jak-dziala"],
  ["Architektura", "architektura"],
  ["Rozwój", "rozwoj"],
] as const;

export function Logo({ dark = false }: { dark?: boolean }) {
  return (
    <a
      href="#top"
      className={`flex items-center gap-2 font-semibold tracking-tight ${dark ? "text-white" : "text-ink"}`}
    >
      <svg viewBox="0 0 24 24" className="size-7" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        <path d="M4 9h16M12 5v14M8 19h8" />
        <path d="M4 9l-2 5a2.5 2.5 0 0 0 4 0zM20 9l-2 5a2.5 2.5 0 0 0 4 0z" strokeWidth="1.5" strokeLinejoin="round" />
      </svg>
      <span className="max-sm:sr-only">równowaga</span>
    </a>
  );
}
