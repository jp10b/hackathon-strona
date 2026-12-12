import { Logo, nav } from "./brand";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-white/80 backdrop-blur-md">
      <div className="mx-auto grid h-[68px] max-w-[1100px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-5">
        <Logo />
        <nav className="hidden gap-8 text-[15px] text-mute md:flex">
          {nav.map(([label, id]) => (
            <a key={id} href={`#${id}`} className="transition-colors hover:text-ink">
              {label}
            </a>
          ))}
        </nav>
        <div className="col-start-3 flex items-center gap-5 justify-self-end text-[15px]">
          <a href="/login" className="hidden text-mute transition-colors hover:text-ink sm:block">
            Zaloguj się
          </a>
          <a href="/dashboard" className="inline-flex h-10 items-center rounded-lg bg-ink px-4 font-medium text-white transition-opacity hover:opacity-85">
            Otwórz panel
          </a>
        </div>
      </div>
    </header>
  );
}
