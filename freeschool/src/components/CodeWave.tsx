"use client";
import { useEffect, useRef } from "react";

const CELL_W = 13;
const CELL_H = 23;
const GLYPHS = "abcdefghijklmnopqrstuvwxyz{}[]()<>=;:,._";
/** Czoło fali przechodzi ekran, potem chwila pełnego zakrycia, na końcu ekran odsłania ogon. */
const COVER_MS = 650;
const HOLD_MS = 350;
const REVEAL_MS = 750;
/** Poziomy jasności znaków – rysujemy partiami, żeby rzadko zmieniać kolor pędzla */
const LEVELS = 6;

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);
/** Tani, stały szum dla komórki: ten sam znak i ta sama iskra w kolejnych klatkach */
const hash = (a: number, b: number) => {
  const n = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return n - Math.floor(n);
};

/**
 * Przejście z listy klas na tablicę: przez ekran przetacza się fala znaków.
 * `onCovered` woła się, gdy ekran jest w całości zakryty (wtedy podmieniamy widok pod spodem),
 * `onDone`, gdy fala zejdzie z ekranu.
 */
export function CodeWave({ onCovered, onDone }: { onCovered: () => void; onDone: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const callbacks = useRef({ onCovered, onDone });
  useEffect(() => {
    callbacks.current = { onCovered, onDone };
  });

  useEffect(() => {
    const el = canvas.current;
    const ctx = el?.getContext("2d");
    if (!el || !ctx || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      // bez animacji: od razu właściwy widok
      callbacks.current.onCovered();
      callbacks.current.onDone();
      return;
    }

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    el.width = w * dpr;
    el.height = h * dpr;
    ctx.scale(dpr, dpr);
    ctx.font = `500 15px ${getComputedStyle(document.body).getPropertyValue("--font-mono") || "ui-monospace, monospace"}`;
    ctx.textBaseline = "top";

    const rows = Math.ceil(h / CELL_H) + 1;
    const span = w + 260; // zapas na pofalowaną krawędź
    const start = performance.now();
    let covered = false;
    let frame = 0;

    const draw = (now: number) => {
      const t = now - start;
      const lead = ease(Math.min(1, t / COVER_MS)) * span - 130;
      const trail = ease(Math.max(0, Math.min(1, (t - COVER_MS - HOLD_MS) / REVEAL_MS))) * span - 130;
      if (!covered && t >= COVER_MS) {
        covered = true;
        callbacks.current.onCovered();
      }
      if (t >= COVER_MS + HOLD_MS + REVEAL_MS) {
        callbacks.current.onDone();
        return;
      }

      ctx.clearRect(0, 0, w, h);
      const tick = Math.floor(t / 90);
      const batches: number[][] = Array.from({ length: LEVELS }, () => []);

      for (let r = 0; r < rows; r++) {
        const y = r * CELL_H;
        // krawędzie fali falują niezależnie w każdym wierszu
        const wobble = Math.sin(y * 0.012 + t * 0.006) * 70 + Math.sin(y * 0.045 - t * 0.004) * 22;
        const from = trail + wobble * 0.8;
        const to = lead + wobble;
        if (to <= 0 || from >= w) continue;
        const x0 = Math.max(0, Math.floor(from / CELL_W) * CELL_W);
        const x1 = Math.min(w, Math.ceil(to / CELL_W) * CELL_W);
        ctx.fillStyle = "#12110f";
        ctx.fillRect(x0, y, x1 - x0, CELL_H + 1);

        for (let x = x0; x < x1; x += CELL_W) {
          const c = x / CELL_W;
          // jaśniej przy grzbietach fali, do tego pojedyncze iskry w środku
          const crest = Math.exp(-(to - x) / 110) + Math.exp(-(x - from) / 110) * 0.8;
          const spark = hash(c + tick * 0.37, r) > 0.9 ? 0.45 : 0;
          const light = Math.min(1, 0.14 + hash(c, r) * 0.12 + crest * 0.75 + spark);
          batches[Math.min(LEVELS - 1, Math.floor(light * LEVELS))].push(x, y, Math.floor(hash(c * 1.7 + Math.floor(tick / 3 + hash(r, c) * 3), r * 2.3) * GLYPHS.length));
        }
      }

      batches.forEach((cells, level) => {
        const shade = 0.16 + (level / (LEVELS - 1)) * 0.84;
        ctx.fillStyle = `rgb(245 240 228 / ${shade.toFixed(2)})`;
        for (let i = 0; i < cells.length; i += 3) ctx.fillText(GLYPHS[cells[i + 2]], cells[i] + 2, cells[i + 1] + 4);
      });

      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, []);

  return <canvas ref={canvas} aria-hidden className="pointer-events-auto fixed inset-0 z-[60] size-full" />;
}
