"use client";

import { useEffect, useState } from "react";
import { Logo, nav } from "./brand";

export function SiteHeader() {
  const [active, setActive] = useState<string | null>(null);

  useEffect(() => {
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setActive(entry.target.id);
          else setActive((current) => (current === entry.target.id ? null : current));
        }
      },
      { rootMargin: "-45% 0px -50% 0px" },
    );
    for (const [, id] of nav) {
      const el = document.getElementById(id);
      if (el) io.observe(el);
    }
    return () => io.disconnect();
  }, []);

  return (
    <header className="sticky top-0 z-20 bg-white/80 backdrop-blur-md">
      <div className="mx-auto grid h-[72px] max-w-[1440px] grid-cols-[1fr_auto_1fr] items-center gap-4 px-4">
        <Logo />
        <nav className="hidden items-center rounded-2xl border border-line bg-white p-[3px] shadow-[0_1px_3px_rgb(23_24_26/0.06)] md:flex">
          {nav.map(([label, id], i) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={active === id ? "true" : undefined}
              className={`relative rounded-[13px] px-5 py-2 text-[15px] font-medium transition-colors ${
                active === id ? "bg-well text-ink shadow-[inset_0_0_0_1px_var(--color-line)]" : "text-mute hover:text-ink"
              }`}
            >
              {i > 0 && active !== id && active !== nav[i - 1][1] && (
                <span className="absolute -left-px top-1/2 h-4 w-px -translate-y-1/2 bg-line" />
              )}
              {label}
            </a>
          ))}
        </nav>
        <a
          href="#wagi"
          className="col-start-3 inline-flex h-10 items-center justify-self-end rounded-xl bg-accent px-4 text-[15px] font-medium text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25)] transition-colors hover:bg-[#1d54d6]"
        >
          Poznaj wagi
        </a>
      </div>
    </header>
  );
}
