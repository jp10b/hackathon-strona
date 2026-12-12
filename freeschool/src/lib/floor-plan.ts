/** Geometria planu szkoły: rzut izometryczny sal ułożonych w siatkę. Bez Reacta, w pikselach. */

/** Wymiary sali i odstępy w jednostkach planu. */
export const ROOM_W = 4;
export const ROOM_D = 3;
export const ROOM_H = 1.5;
const STEP_X = ROOM_W + 2.2;
const STEP_Y = ROOM_D + 2.2;

const COS = Math.cos(Math.PI / 6);
const MAX_UNIT = 92;

/** Miejsce na etykietę nad najwyższą salą i oddech przy krawędziach (px). */
const PAD = { x: 20, top: 56, bottom: 24 };

export type Point3 = [x: number, y: number, z: number];

export interface FloorPlan {
  /** piksele na jednostkę planu */
  unit: number;
  /** przesunięcie każdej sali w jednostkach planu */
  rooms: { x: number; y: number }[];
  project: (p: Point3) => [number, number];
}

function place(count: number, cols: number) {
  return Array.from({ length: count }, (_, i) => ({ x: (i % cols) * STEP_X, y: Math.floor(i / cols) * STEP_Y }));
}

/** Obrys sal dla skali 1. */
function bounds(rooms: { x: number; y: number }[]) {
  let left = Infinity;
  let right = -Infinity;
  let top = Infinity;
  let bottom = -Infinity;
  for (const r of rooms) {
    left = Math.min(left, (r.x - r.y - ROOM_D) * COS);
    right = Math.max(right, (r.x + ROOM_W - r.y) * COS);
    top = Math.min(top, (r.x + r.y) / 2 - ROOM_H);
    bottom = Math.max(bottom, (r.x + r.y + ROOM_W + ROOM_D) / 2);
  }
  return { left, right, top, bottom };
}

/** Wybiera liczbę kolumn, przy której sale są największe, i wyśrodkowuje plan w danym obszarze. */
export function floorPlan(count: number, width: number, height: number): FloorPlan | null {
  const w = width - PAD.x * 2;
  const h = height - PAD.top - PAD.bottom;
  if (count < 1 || w <= 0 || h <= 0) return null;

  let best = { unit: 0, rooms: place(count, 1) };
  for (let cols = 1; cols <= count; cols++) {
    const rooms = place(count, cols);
    const b = bounds(rooms);
    const unit = Math.min(MAX_UNIT, w / (b.right - b.left), h / (b.bottom - b.top));
    if (unit > best.unit) best = { unit, rooms };
  }

  const { unit, rooms } = best;
  const b = bounds(rooms);
  const ox = PAD.x + w / 2 - ((b.left + b.right) / 2) * unit;
  const oy = PAD.top + h / 2 - ((b.top + b.bottom) / 2) * unit;
  return { unit, rooms, project: ([x, y, z]) => [ox + (x - y) * COS * unit, oy + ((x + y) / 2 - z) * unit] };
}
