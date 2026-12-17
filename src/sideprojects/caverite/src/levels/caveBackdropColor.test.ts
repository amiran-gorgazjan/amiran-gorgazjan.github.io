import { describe, expect, it } from "vitest";

import {
  CAVE_BACKDROP_KEEP,
  CAVE_BACKDROP_VOID,
  darkenCaveBackdropPixels,
} from "@/levels/caveBackdropColor";

function rgba(
  r: number,
  g: number,
  b: number,
  a: number,
): Uint8ClampedArray {
  return new Uint8ClampedArray([r, g, b, a]);
}

function mixTowardVoid(channel: number, voidChannel: number): number {
  return Math.round(channel * CAVE_BACKDROP_KEEP + voidChannel * (1 - CAVE_BACKDROP_KEEP));
}

describe("darkenCaveBackdropPixels", () => {
  it("mixes opaque texels toward the void and keeps them opaque", () => {
    const pixels = rgba(200, 100, 40, 255);
    darkenCaveBackdropPixels(pixels);
    expect([...pixels]).toEqual([
      mixTowardVoid(200, CAVE_BACKDROP_VOID.r),
      mixTowardVoid(100, CAVE_BACKDROP_VOID.g),
      mixTowardVoid(40, CAVE_BACKDROP_VOID.b),
      255,
    ]);
  });

  it("leaves fully transparent texels untouched", () => {
    const pixels = rgba(200, 100, 40, 0);
    darkenCaveBackdropPixels(pixels);
    expect([...pixels]).toEqual([200, 100, 40, 0]);
  });

  it("preserves partial coverage instead of punching holes", () => {
    const pixels = rgba(180, 180, 180, 128);
    darkenCaveBackdropPixels(pixels);
    expect(pixels[3]).toBe(128);
    expect(pixels[0]).toBe(mixTowardVoid(180, CAVE_BACKDROP_VOID.r));
  });
});
