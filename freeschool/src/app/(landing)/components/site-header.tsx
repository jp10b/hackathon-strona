import { Logo, nav } from "./brand";
import { GlassDroplet } from "./glass-droplet";
import { LiquidGlass } from "./liquid-glass";

export function SiteHeader() {
  return (
    <header className="sticky top-3 z-30 mx-auto mt-3 grid h-[60px] w-[calc(100%-24px)] max-w-[860px] grid-cols-[1fr_auto] items-center gap-2 rounded-full pl-5 pr-2.5 max-sm:[&>a_svg]:h-6 [&>a]:justify-self-start sm:pl-6 md:grid-cols-[1fr_auto_1fr] md:gap-4 sm:top-4 sm:mt-4">
      <LiquidGlass />
      <Logo />
      <nav className="hidden gap-1 text-[15px] font-medium text-ink md:flex">
        {nav.map(([label, id]) => (
          <a key={id} href={`#${id}`} className="rounded-full px-3.5 py-2">
            {label}
          </a>
        ))}
      </nav>
      <div className="flex items-center gap-1 justify-self-end text-[15px]">
        <a href="/login" className="hidden whitespace-nowrap rounded-full px-3.5 py-2 font-medium sm:block">
          Zaloguj się
        </a>
        <a href="/dashboard" className="inline-flex h-10 items-center whitespace-nowrap rounded-full bg-ink px-3.5 font-medium text-white sm:px-5">
          Otwórz panel
        </a>
      </div>
      <GlassDroplet />
    </header>
  );
}
