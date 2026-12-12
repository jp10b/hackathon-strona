import { describe, expect, it } from "vitest";
import { ROOM_D, ROOM_H, ROOM_W, floorPlan } from "./floor-plan";

describe("floorPlan", () => {
  it.each([
    [1, 1000, 800],
    [6, 1000, 800],
    [6, 375, 380],
    [13, 1000, 800],
  ])("%i sal mieści się w obszarze %i×%i", (count, width, height) => {
    const plan = floorPlan(count, width, height)!;
    expect(plan.rooms).toHaveLength(count);
    for (const { x, y } of plan.rooms) {
      for (const dx of [0, ROOM_W])
        for (const dy of [0, ROOM_D])
          for (const z of [0, ROOM_H]) {
            const [px, py] = plan.project([x + dx, y + dy, z]);
            expect(px).toBeGreaterThanOrEqual(0);
            expect(px).toBeLessThanOrEqual(width);
            expect(py).toBeGreaterThanOrEqual(0);
            expect(py).toBeLessThanOrEqual(height);
          }
    }
  });

  it("nie rysuje niczego bez sal albo bez miejsca", () => {
    expect(floorPlan(0, 1000, 800)).toBeNull();
    expect(floorPlan(3, 0, 0)).toBeNull();
  });
});
