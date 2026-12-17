import { describe, expect, it } from "vitest";

import { rectsOverlap, resolveAabbMove } from "@/physics";
import type { Rect } from "@/types";

const BODY: Rect = { x: 0, y: 0, width: 10, height: 10 };

describe("rectsOverlap", () => {
  it("detects intersecting rectangles", () => {
    expect(rectsOverlap(BODY, { x: 5, y: 5, width: 10, height: 10 })).toBe(
      true,
    );
  });

  it("does not treat touching edges as overlap", () => {
    expect(rectsOverlap(BODY, { x: 10, y: 0, width: 10, height: 10 })).toBe(
      false,
    );
  });
});

describe("resolveAabbMove", () => {
  it("moves freely when no solid blocks the body", () => {
    const result = resolveAabbMove(BODY, { x: 3, y: 4 }, []);

    expect(result.rect).toEqual({ ...BODY, x: 3, y: 4 });
    expect(result.moved).toEqual({ x: 3, y: 4 });
    expect(result.collisions).toEqual({
      left: false,
      right: false,
      up: false,
      down: false,
    });
  });

  it("stops at a solid while moving right", () => {
    const result = resolveAabbMove(
      BODY,
      { x: 20, y: 0 },
      [{ x: 15, y: 0, width: 10, height: 10 }],
    );

    expect(result.rect.x).toBe(5);
    expect(result.collisions.right).toBe(true);
  });

  it("stops at a solid while moving left", () => {
    const result = resolveAabbMove(
      { ...BODY, x: 20 },
      { x: -20, y: 0 },
      [{ x: 5, y: 0, width: 10, height: 10 }],
    );

    expect(result.rect.x).toBe(15);
    expect(result.collisions.left).toBe(true);
  });

  it("lands on a floor", () => {
    const result = resolveAabbMove(
      BODY,
      { x: 0, y: 20 },
      [{ x: -10, y: 15, width: 30, height: 10 }],
    );

    expect(result.rect.y).toBe(5);
    expect(result.collisions.down).toBe(true);
  });

  it("stops at a ceiling", () => {
    const result = resolveAabbMove(
      { ...BODY, y: 20 },
      { x: 0, y: -20 },
      [{ x: 0, y: 5, width: 10, height: 10 }],
    );

    expect(result.rect.y).toBe(15);
    expect(result.collisions.up).toBe(true);
  });

  it("resolves X before Y", () => {
    const result = resolveAabbMove(
      BODY,
      { x: 10, y: 10 },
      [{ x: 10, y: 10, width: 10, height: 10 }],
    );

    expect(result.rect).toEqual({ ...BODY, x: 10, y: 0 });
    expect(result.collisions).toMatchObject({ right: false, down: true });
  });

  it("does not tunnel through a thin solid", () => {
    const result = resolveAabbMove(
      BODY,
      { x: 100, y: 0 },
      [{ x: 50, y: 0, width: 1, height: 10 }],
    );

    expect(result.rect.x).toBe(40);
    expect(result.collisions.right).toBe(true);
  });
});
