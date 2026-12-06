import { describe, expect, it } from "vitest";
import { structureAt, horseShape, chariotBox } from "../src/engine/structures";
import type { Archer } from "../src/engine/types";

const archer = (facing: 1 | -1): Archer => ({ x: 1280, y: 600, facing, horsesDown: false, wrecked: false } as Archer);

describe("structures", () => {
  it("finds the horses ahead of the chariot and the chariot under the archer", () => {
    const a = archer(-1);
    const h = horseShape(a);
    expect(h.x).toBeLessThan(a.x);
    expect(structureAt(a, h.x, h.y, 7)).toBe("horse");
    const b = chariotBox(a);
    expect(structureAt(a, a.x + 100, (b.y0 + b.y1) / 2, 7)).toBe("chariot");
    expect(structureAt(a, a.x, a.y - 200, 7)).toBeNull();
  });
  it("ignores parts that are already gone", () => {
    const a = archer(1);
    const h = horseShape(a);
    a.horsesDown = true;
    expect(structureAt(a, h.x, h.y, 7)).toBeNull();
    a.wrecked = true;
    expect(structureAt(a, a.x, a.y + 60, 7)).toBeNull();
  });
});
