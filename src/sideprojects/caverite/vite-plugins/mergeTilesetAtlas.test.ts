import { describe, expect, it } from "vitest";

import {
  mergeTilesetAtlas,
  packTilesetVariantBanks,
  TILESET_CLAIM_ALPHA,
  type AtlasRgba,
} from "./mergeTilesetAtlas.ts";

function atlas(
  width: number,
  height: number,
  fill: readonly [number, number, number, number],
): AtlasRgba {
  const data = new Uint8Array(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill[0];
    data[i + 1] = fill[1];
    data[i + 2] = fill[2];
    data[i + 3] = fill[3];
  }
  return { width, height, data };
}

function setPixel(
  target: AtlasRgba,
  x: number,
  y: number,
  pixel: readonly [number, number, number, number],
): void {
  const index = (y * target.width + x) * 4;
  target.data[index] = pixel[0];
  target.data[index + 1] = pixel[1];
  target.data[index + 2] = pixel[2];
  target.data[index + 3] = pixel[3];
}

function pixelAt(
  target: AtlasRgba,
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const index = (y * target.width + x) * 4;
  return [
    target.data[index] ?? 0,
    target.data[index + 1] ?? 0,
    target.data[index + 2] ?? 0,
    target.data[index + 3] ?? 0,
  ];
}

const RED: readonly [number, number, number, number] = [255, 0, 0, 255];
const BLUE: readonly [number, number, number, number] = [0, 0, 255, 255];
const CLEAR: readonly [number, number, number, number] = [0, 0, 0, 0];
const WHITE: readonly [number, number, number, number] = [255, 255, 255, 255];

describe("mergeTilesetAtlas", () => {
  it("returns a copy of the SVG atlas when overrides are absent", () => {
    const svg = atlas(16, 16, RED);
    const merged = mergeTilesetAtlas({ svg, overrides: null });

    expect(merged).toEqual(svg);
    expect(merged.data).not.toBe(svg.data);
  });

  it("keeps the SVG cell when every override pixel is below the claim threshold", () => {
    const svg = atlas(32, 16, RED);
    const overrides = atlas(32, 16, CLEAR);
    setPixel(overrides, 0, 0, [0, 255, 0, TILESET_CLAIM_ALPHA - 1]);
    setPixel(overrides, 16, 0, [0, 255, 0, TILESET_CLAIM_ALPHA - 1]);

    const merged = mergeTilesetAtlas({ svg, overrides });

    expect(pixelAt(merged, 0, 0)).toEqual(RED);
    expect(pixelAt(merged, 16, 0)).toEqual(RED);
  });

  it("replaces a whole cell once any override pixel meets the claim threshold", () => {
    const svg = atlas(32, 16, RED);
    const overrides = atlas(32, 16, CLEAR);
    setPixel(overrides, 17, 3, [0, 255, 0, TILESET_CLAIM_ALPHA]);

    const merged = mergeTilesetAtlas({ svg, overrides });

    expect(pixelAt(merged, 0, 0)).toEqual(RED);
    expect(pixelAt(merged, 15, 15)).toEqual(RED);
    expect(pixelAt(merged, 16, 0)).toEqual(CLEAR);
    expect(pixelAt(merged, 17, 3)).toEqual([0, 255, 0, TILESET_CLAIM_ALPHA]);
    expect(pixelAt(merged, 31, 15)).toEqual(CLEAR);
  });

  it("keeps override transparency inside a claimed cell instead of compositing", () => {
    const svg = atlas(16, 16, RED);
    const overrides = atlas(16, 16, CLEAR);
    setPixel(overrides, 8, 8, WHITE);

    const merged = mergeTilesetAtlas({ svg, overrides });

    expect(pixelAt(merged, 8, 8)).toEqual(WHITE);
    expect(pixelAt(merged, 0, 0)).toEqual(CLEAR);
  });

  it("can claim one autotile variant and leave its neighbors on the SVG", () => {
    const svg = atlas(32, 32, RED);
    const overrides = atlas(32, 32, CLEAR);
    for (let y = 16; y < 32; y += 1) {
      for (let x = 0; x < 16; x += 1) {
        setPixel(overrides, x, y, BLUE);
      }
    }

    const merged = mergeTilesetAtlas({ svg, overrides });

    expect(pixelAt(merged, 0, 0)).toEqual(RED);
    expect(pixelAt(merged, 16, 0)).toEqual(RED);
    expect(pixelAt(merged, 0, 16)).toEqual(BLUE);
    expect(pixelAt(merged, 16, 16)).toEqual(RED);
  });

  it("rejects an override atlas whose size does not match the SVG", () => {
    expect(() =>
      mergeTilesetAtlas({
        svg: atlas(16, 16, RED),
        overrides: atlas(32, 16, CLEAR),
      }),
    ).toThrow("does not match 16×16");
  });

  it("pads a shorter override atlas and keeps extra SVG rows", () => {
    const svg = atlas(16, 32, RED);
    const overrides = atlas(16, 16, CLEAR);
    setPixel(overrides, 8, 8, WHITE);

    const merged = mergeTilesetAtlas({ svg, overrides });

    expect(merged.height).toBe(32);
    expect(pixelAt(merged, 8, 8)).toEqual(WHITE);
    expect(pixelAt(merged, 8, 24)).toEqual(RED);
  });

  it("rejects an override atlas that is taller than the SVG", () => {
    expect(() =>
      mergeTilesetAtlas({
        svg: atlas(16, 16, RED),
        overrides: atlas(16, 32, CLEAR),
      }),
    ).toThrow("does not match 16×16");
  });

  it("rejects an atlas that is not a multiple of the tile size", () => {
    expect(() =>
      mergeTilesetAtlas({
        svg: atlas(20, 16, RED),
        overrides: null,
      }),
    ).toThrow("not a multiple of tile size");
  });
});

describe("packTilesetVariantBanks", () => {
  it("returns a copy of the base atlas when no extra sheets are claimed", () => {
    const base = atlas(32, 16, RED);
    const empty = atlas(32, 16, CLEAR);
    const packed = packTilesetVariantBanks({
      base,
      extraSheets: [empty],
    });

    expect(packed.atlas.height).toBe(16);
    expect(packed.baseTileCount).toBe(2);
    expect(packed.extraBanksByLocalId).toEqual({});
    expect(pixelAt(packed.atlas, 0, 0)).toEqual(RED);
    expect(packed.atlas.data).not.toBe(base.data);
  });

  it("packs a claimed extra cell into the bank below the base atlas", () => {
    const base = atlas(32, 16, RED);
    const extra = atlas(32, 16, CLEAR);
    setPixel(extra, 17, 3, BLUE);

    const packed = packTilesetVariantBanks({
      base,
      extraSheets: [extra],
    });

    expect(packed.atlas.height).toBe(32);
    expect(packed.extraBanksByLocalId).toEqual({ 1: [1] });
    expect(pixelAt(packed.atlas, 0, 0)).toEqual(RED);
    expect(pixelAt(packed.atlas, 16, 0)).toEqual(RED);
    expect(pixelAt(packed.atlas, 17, 3)).toEqual(RED);
    expect(pixelAt(packed.atlas, 17, 19)).toEqual(BLUE);
    expect(pixelAt(packed.atlas, 16, 16)).toEqual(CLEAR);
  });

  it("skips an empty extra sheet and still packs a later claimed sheet densely", () => {
    const base = atlas(32, 16, RED);
    const empty = atlas(32, 16, CLEAR);
    const extra = atlas(32, 16, CLEAR);
    setPixel(extra, 0, 0, WHITE);

    const packed = packTilesetVariantBanks({
      base,
      extraSheets: [empty, extra],
    });

    expect(packed.atlas.height).toBe(32);
    expect(packed.extraBanksByLocalId).toEqual({ 0: [1] });
    expect(pixelAt(packed.atlas, 0, 16)).toEqual(WHITE);
  });

  it("records two extra banks when two sheets claim the same cell", () => {
    const base = atlas(16, 16, RED);
    const first = atlas(16, 16, CLEAR);
    const second = atlas(16, 16, CLEAR);
    setPixel(first, 0, 0, BLUE);
    setPixel(second, 8, 8, WHITE);

    const packed = packTilesetVariantBanks({
      base,
      extraSheets: [first, second],
    });

    expect(packed.atlas.height).toBe(48);
    expect(packed.extraBanksByLocalId).toEqual({ 0: [1, 2] });
    expect(pixelAt(packed.atlas, 0, 16)).toEqual(BLUE);
    expect(pixelAt(packed.atlas, 8, 40)).toEqual(WHITE);
  });

  it("rejects an extra sheet whose size does not match the base atlas", () => {
    expect(() =>
      packTilesetVariantBanks({
        base: atlas(16, 16, RED),
        extraSheets: [atlas(32, 16, CLEAR)],
      }),
    ).toThrow("does not match 16×16");
  });

  it("pads a shorter extra sheet before packing claimed cells", () => {
    const base = atlas(32, 32, RED);
    const extra = atlas(32, 16, CLEAR);
    setPixel(extra, 17, 3, BLUE);

    const packed = packTilesetVariantBanks({
      base,
      extraSheets: [extra],
    });

    expect(packed.atlas.height).toBe(64);
    expect(packed.baseTileCount).toBe(4);
    expect(packed.extraBanksByLocalId).toEqual({ 1: [1] });
    expect(pixelAt(packed.atlas, 17, 35)).toEqual(BLUE);
  });
});
