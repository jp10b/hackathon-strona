"use client";
import { Fragment, useEffect, useId, useImperativeHandle, useRef, useState, type Ref } from "react";

/**
 * Mapa przesunięć: czerwony = oś X, niebieski = oś Y, szary środek = brak załamania.
 * Rozmyta granica szarego pola daje gładką, soczewkową krawędź.
 */
function displacementMap(w: number, h: number, bezel: number, radius?: number) {
  const r = Math.min(radius ?? h / 2, h / 2);
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs>
<linearGradient id="x"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#f00"/></linearGradient>
<linearGradient id="y" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000"/><stop offset="1" stop-color="#00f"/></linearGradient>
</defs>
<rect width="${w}" height="${h}" fill="#000"/>
<rect width="${w}" height="${h}" rx="${r}" fill="url(#x)"/>
<rect width="${w}" height="${h}" rx="${r}" fill="url(#y)" style="mix-blend-mode:screen"/>
<rect x="${bezel}" y="${bezel}" width="${w - 2 * bezel}" height="${h - 2 * bezel}" rx="${Math.max(0, r - bezel)}" fill="rgb(128,0,128)" style="filter:blur(${bezel / 2}px)"/>
</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/** Każdy kanał załamuje się odrobinę inaczej – stąd delikatna tęcza na krawędzi. */
const CHANNELS = [
  { name: "r", shift: 1, matrix: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { name: "g", shift: 0, matrix: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0" },
  { name: "b", shift: -1, matrix: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" },
];

/**
 * Tło w stylu liquid glass. Załamanie (filtr SVG w backdrop-filter) działa tylko w Chromium;
 * Safari i Firefox dostają zwykłe matowe szkło z klasy CSS.
 */
export function LiquidGlass({
  className = "liquid-glass absolute inset-0 -z-10 rounded-[inherit]",
  bezel = 14,
  refraction = 58,
  dispersion = 4,
  blur = 4,
  radius,
  ref: outerRef,
}: {
  className?: string;
  /** szerokość zakrzywionej krawędzi szkła (px) */
  bezel?: number;
  /** siła załamania (px) */
  refraction?: number;
  /** rozszczepienie barw na krawędzi (px) */
  dispersion?: number;
  blur?: number;
  /** promień narożników (px); domyślnie pigułka */
  radius?: number;
  ref?: Ref<HTMLSpanElement>;
}) {
  const ref = useRef<HTMLSpanElement>(null);
  useImperativeHandle(outerRef, () => ref.current!);
  const id = `glass-${useId().replace(/[^\w-]/g, "")}`;
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el || !("chrome" in window || "userAgentData" in navigator)) return;
    const observer = new ResizeObserver(() => setSize({ w: el.offsetWidth, h: el.offsetHeight }));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {size && size.w > 0 && (
        <svg className="absolute size-0" aria-hidden>
          <filter id={id} filterUnits="userSpaceOnUse" x="0" y="0" width={size.w} height={size.h} colorInterpolationFilters="sRGB">
            <feGaussianBlur in="SourceGraphic" stdDeviation={blur} result="soft" />
            <feImage href={displacementMap(size.w, size.h, bezel, radius)} x="0" y="0" width={size.w} height={size.h} preserveAspectRatio="none" result="map" />
            {CHANNELS.map((c) => (
              <Fragment key={c.name}>
                <feDisplacementMap in="soft" in2="map" scale={-(refraction + c.shift * dispersion)} xChannelSelector="R" yChannelSelector="B" result={`${c.name}-bent`} />
                <feColorMatrix in={`${c.name}-bent`} values={c.matrix} result={c.name} />
              </Fragment>
            ))}
            <feBlend in="r" in2="g" mode="screen" result="rg" />
            <feBlend in="rg" in2="b" mode="screen" />
          </filter>
        </svg>
      )}
      <span
        ref={ref}
        aria-hidden
        className={className}
        style={size ? { backdropFilter: `url(#${id}) saturate(1.5)` } : undefined}
      />
    </>
  );
}
