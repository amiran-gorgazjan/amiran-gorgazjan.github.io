import { describe, expect, it } from "vitest";

import {
  INNER_STROKE_WIDTH,
  innerFillRadius,
  innerFillSize,
} from "@/scenes/innerStrokedShape";

describe("innerFillSize", () => {
  it("insets a 1px border on each side of the standing player hitbox", () => {
    expect(INNER_STROKE_WIDTH).toBe(1);
    expect(innerFillSize(14)).toBe(12);
    expect(innerFillSize(22)).toBe(20);
  });

  it("insets a 1px border on each side of the enemy hitbox", () => {
    expect(innerFillSize(16)).toBe(14);
    expect(innerFillSize(22)).toBe(20);
  });

  it("does not go negative for tiny sizes", () => {
    expect(innerFillSize(1)).toBe(0);
    expect(innerFillSize(0)).toBe(0);
  });
});

describe("innerFillRadius", () => {
  it("keeps a 1px ring inside the rolling player circle", () => {
    expect(innerFillRadius(7)).toBe(6);
  });

  it("does not go negative for tiny radii", () => {
    expect(innerFillRadius(0.5)).toBe(0);
  });
});
