import { describe, expect, it } from "vitest";

import { EVENING_PARALLAX_DEPTH } from "@/levels/tileLayers";

import {
  coverSourceRect,
  EVENING_PARALLAX_SCROLL_FACTOR,
  eveningParallaxCoverSize,
  eveningParallaxPlacement,
} from "@/scenes/eveningParallax";

describe("eveningParallaxCoverSize", () => {
  it("matches the player camera world view at zoom 2", () => {
    expect(eveningParallaxCoverSize(960, 540, 2)).toEqual({
      width: 480,
      height: 270,
    });
  });
});

describe("eveningParallaxPlacement", () => {
  it("pins a camera-sized field to the zoomed viewport with no world scroll", () => {
    expect(eveningParallaxPlacement(960, 540, 2)).toEqual({
      x: 480,
      y: 270,
      width: 480,
      height: 270,
      origin: 0.5,
      scrollFactor: EVENING_PARALLAX_SCROLL_FACTOR,
      depth: EVENING_PARALLAX_DEPTH,
    });
    expect(EVENING_PARALLAX_DEPTH).toBe(-2);
    expect(EVENING_PARALLAX_SCROLL_FACTOR).toBe(0);
  });
});

describe("coverSourceRect", () => {
  it("crops the sides of a wider source", () => {
    expect(coverSourceRect(200, 100, 80, 80)).toEqual({
      sx: 50,
      sy: 0,
      sw: 100,
      sh: 100,
    });
  });

  it("crops the top and bottom of a taller source", () => {
    expect(coverSourceRect(1536, 1024, 960, 540)).toEqual({
      sx: 0,
      sy: 80,
      sw: 1536,
      sh: 864,
    });
  });

  it("uses the full frame when aspects match", () => {
    expect(coverSourceRect(960, 540, 960, 540)).toEqual({
      sx: 0,
      sy: 0,
      sw: 960,
      sh: 540,
    });
  });
});
