import type { ReactNode } from "react";
import { LiquidGlass } from "@/app/(landing)/components/liquid-glass";
import { cx } from "./ui";

/** Tło ze zdjęciem sali – to ono załamuje się w szklanych panelach. */
export function GlassScene({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cx("relative min-h-screen overflow-hidden", className)}>
      <div aria-hidden className="absolute inset-0 scale-105 bg-[url(/classroom.jpg)] bg-cover bg-center blur-[2px]" />
      <div aria-hidden className="absolute inset-0 bg-gradient-to-b from-white/35 via-white/10 to-ink/30" />
      {children}
    </div>
  );
}

/** Panel z liquid glass; `radius` musi odpowiadać zaokrągleniu z klasy. */
export function GlassPanel({ children, className, radius = 28 }: { children: ReactNode; className?: string; radius?: number }) {
  return (
    <div className={cx("relative isolate", className)} style={{ borderRadius: radius }}>
      <LiquidGlass radius={radius} bezel={18} refraction={46} className="liquid-glass absolute inset-0 -z-10 rounded-[inherit]" />
      {children}
    </div>
  );
}
