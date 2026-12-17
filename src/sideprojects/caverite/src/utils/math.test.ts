import { describe, expect, it } from "vitest";

import { clamp } from "@/utils/math";

describe("clamp", () => {
  it("limits values to the provided range", () => {
    expect(clamp(-1, 0, 10)).toBe(0);
    expect(clamp(5, 0, 10)).toBe(5);
    expect(clamp(11, 0, 10)).toBe(10);
  });
});
