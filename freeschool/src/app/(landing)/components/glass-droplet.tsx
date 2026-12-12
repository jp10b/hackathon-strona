"use client";
import { useEffect, useRef } from "react";
import { LiquidGlass } from "./liquid-glass";

/** Sprężyna: wartość goni cel i lekko go przestrzeliwuje – stąd galaretowaty ruch szkła. */
class Spring {
  v = 0;
  constructor(public x: number, private stiffness: number, private damping: number) {}
  step(target: number, dt: number) {
    this.v += ((target - this.x) * this.stiffness - this.v * this.damping) * dt;
    this.x += this.v * dt;
  }
  set(x: number) {
    this.x = x;
    this.v = 0;
  }
  settled(target: number, eps: number) {
    return Math.abs(target - this.x) < eps && Math.abs(this.v) < eps * 20;
  }
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/**
 * Interakcja szklanej wyspy. Wstaw do elementu z linkami (position ≠ static):
 *  - kropla szkła przeskakuje między linkami, rozciąga się w ruchu i załamuje tekst pod sobą,
 *  - naciśnięcie ją nadyma, a po wyspie rozchodzi się fala,
 *  - poblask na krawędzi idzie za kursorem.
 */
export function GlassDroplet() {
  const dropRef = useRef<HTMLSpanElement>(null);
  const rippleRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const drop = dropRef.current;
    const ripple = rippleRef.current;
    const host = drop?.parentElement;
    if (!drop || !ripple || !host) return;

    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    const cx = new Spring(0, 420, 26);
    const cy = new Spring(0, 420, 30);
    const width = new Spring(0, 420, 28);
    const height = new Spring(0, 420, 28);
    const show = new Spring(0, 300, 30);
    const swell = new Spring(1, 520, 17);
    const island = new Spring(1, 480, 16);

    let item: HTMLElement | null = null;
    let target = { x: 0, y: 0, w: 1, h: 1 };
    let lean = 0;
    let visible = false;
    let pressed = false;
    let frame = 0;
    let last = 0;

    function paint() {
      const stretch = clamp(Math.abs(cx.v) / 4200, 0, 0.32);
      const sx = (width.x / target.w) * swell.x * (1 + stretch);
      const sy = (height.x / target.h) * swell.x * (1 - stretch * 0.55);
      drop!.style.transform = `translate3d(${cx.x - target.w / 2}px, ${cy.x - target.h / 2}px, 0) scale(${sx}, ${sy})`;
      drop!.style.opacity = String(clamp(show.x, 0, 1));
      host!.style.scale = Math.abs(island.x - 1) < 0.0004 ? "" : String(island.x);
    }

    function tick(now: number) {
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      const goalX = target.x + lean;
      const goalShow = visible ? 1 : 0;
      const goalSwell = pressed ? 1.16 : visible ? 1 : 0.8;
      const goalIsland = pressed ? 0.985 : 1;
      for (let i = 0; i < 4; i++) {
        cx.step(goalX, dt / 4);
        cy.step(target.y, dt / 4);
        width.step(target.w, dt / 4);
        height.step(target.h, dt / 4);
        show.step(goalShow, dt / 4);
        swell.step(goalSwell, dt / 4);
        island.step(goalIsland, dt / 4);
      }
      const done =
        cx.settled(goalX, 0.05) && cy.settled(target.y, 0.05) && width.settled(target.w, 0.05) && height.settled(target.h, 0.05) &&
        show.settled(goalShow, 0.004) && swell.settled(goalSwell, 0.001) && island.settled(goalIsland, 0.0003);
      paint();
      frame = done ? 0 : requestAnimationFrame(tick);
    }

    function wake() {
      if (calm.matches) {
        cx.set(target.x);
        cy.set(target.y);
        width.set(target.w);
        height.set(target.h);
        show.set(visible ? 1 : 0);
        swell.set(1);
        island.set(1);
        paint();
      } else if (!frame) {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }

    function moveTo(next: HTMLElement) {
      if (next !== item || !visible) {
        item = next;
        const w = next.offsetWidth + 6;
        const h = Math.max(next.offsetHeight + 6, 44);
        target = { x: next.offsetLeft + next.offsetWidth / 2, y: next.offsetTop + next.offsetHeight / 2, w, h };
        drop!.style.width = `${w}px`;
        drop!.style.height = `${h}px`;
        if (show.x < 0.05) {
          cx.set(target.x);
          cy.set(target.y);
          width.set(w);
          height.set(h);
          swell.set(0.7);
        }
      }
      visible = true;
      wake();
    }

    function hide() {
      visible = false;
      pressed = false;
      lean = 0;
      host!.removeAttribute("data-glass-active");
      wake();
    }

    const linkAt = (node: EventTarget | null) => (node instanceof Element ? node.closest<HTMLElement>("a, button") : null);

    // załamane logo przestaje być czytelne, więc kropla je omija
    const isLogo = (link: HTMLElement) => link.querySelector("svg") !== null;

    function onMove(e: PointerEvent) {
      const box = host!.getBoundingClientRect();
      const x = e.clientX - box.left;
      host!.style.setProperty("--gx", `${x}px`);
      host!.style.setProperty("--gy", `${e.clientY - box.top}px`);
      host!.setAttribute("data-glass-active", "");
      const link = linkAt(e.target);
      if (link && isLogo(link)) visible = false;
      else if (link) moveTo(link);
      // kropla lekko ciągnie za kursorem, także w przerwach między linkami
      lean = item ? clamp((x - target.x) * 0.14, -9, 9) : 0;
      wake();
    }

    function onDown(e: PointerEvent) {
      const link = linkAt(e.target);
      onMove(e);
      if (!link || e.button !== 0) return;
      pressed = true;
      wake();
      if (calm.matches) return;
      const box = host!.getBoundingClientRect();
      ripple!.style.left = `${e.clientX - box.left}px`;
      ripple!.style.top = `${e.clientY - box.top}px`;
      ripple!.animate(
        [
          { transform: "translate(-50%, -50%) scale(0.05)", opacity: 1 },
          { transform: "translate(-50%, -50%) scale(1)", opacity: 0 },
        ],
        { duration: 900, easing: "cubic-bezier(0.15, 0.6, 0.3, 1)" },
      );
    }

    function onUp(e: PointerEvent) {
      if (pressed) {
        pressed = false;
        wake();
      }
      if (e.pointerType !== "mouse") hide();
    }

    function onFocus(e: FocusEvent) {
      const link = linkAt(e.target);
      if (link?.matches(":focus-visible") && !isLogo(link)) {
        lean = 0;
        moveTo(link);
      }
    }

    // kliknięcie też przenosi fokus – nie chowamy kropli, gdy kursor nadal jest nad wyspą
    function onBlur() {
      if (!host!.matches(":hover")) hide();
    }

    const noGhost = (e: Event) => e.preventDefault();

    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointerleave", hide);
    host.addEventListener("focusin", onFocus);
    host.addEventListener("focusout", onBlur);
    host.addEventListener("dragstart", noGhost);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", hide);
    return () => {
      cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointerleave", hide);
      host.removeEventListener("focusin", onFocus);
      host.removeEventListener("focusout", onBlur);
      host.removeEventListener("dragstart", noGhost);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", hide);
    };
  }, []);

  return (
    <>
      <span aria-hidden className="glass-rim pointer-events-none absolute inset-0 rounded-[inherit]" />
      <span aria-hidden className="pointer-events-none absolute inset-0 -z-10 overflow-hidden rounded-[inherit]">
        <span ref={rippleRef} className="glass-ripple absolute size-[520px] rounded-full opacity-0" />
      </span>
      <LiquidGlass
        ref={dropRef}
        className="glass-droplet pointer-events-none absolute left-0 top-0 z-10 rounded-full opacity-0"
        bezel={9}
        refraction={20}
        dispersion={1.5}
        blur={0.4}
      />
    </>
  );
}
