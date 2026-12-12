"use client";
import { useEffect, useRef, useState } from "react";

/**
 * Wartość, która „dochodzi” do celu jak sprężyna (lekki przechył i kołysanie wagi).
 * Przy prefers-reduced-motion przeskakuje od razu.
 */
export function useSpring(target: number, { stiffness = 60, damping = 7 } = {}): number {
  const [value, setValue] = useState(target);
  const pos = useRef(target);
  const vel = useRef(0);

  useEffect(() => {
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    let raf = 0;
    let last = performance.now();

    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (reduce) {
        pos.current = target;
        vel.current = 0;
      } else {
        const force = -stiffness * (pos.current - target) - damping * vel.current;
        vel.current += force * dt;
        pos.current += vel.current * dt;
      }
      const settled = Math.abs(pos.current - target) < 0.01 && Math.abs(vel.current) < 0.01;
      if (settled) pos.current = target;
      setValue(pos.current);
      if (!settled) raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [target, stiffness, damping]);

  return value;
}
