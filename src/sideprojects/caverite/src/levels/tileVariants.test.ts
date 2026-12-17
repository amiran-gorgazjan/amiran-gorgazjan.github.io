import { describe, expect, it } from "vitest";

import {
  CRUMBLE_BLOCK_TILE_GID,
  GROUND_TILE_GID,
  SIGN_TILE_GID,
} from "@/levels/tiles";
import {
  applyCosmeticTileVariants,
  resolveLevelVisualTiles,
  seedFromString,
  tilesetFrameAt,
  tileVariantPick,
  type CosmeticTileVariants,
} from "@/levels/tileVariants";

const TWO_LOOKS: CosmeticTileVariants = {
  baseTileCount: 88,
  extraBanksByLocalId: { 0: [1] },
};

describe("tileVariantPick", () => {
  it("returns 0 when there is only one look", () => {
    expect(tileVariantPick(3, 4, 1, 1)).toBe(0);
  });

  it("is stable for the same cell and seed", () => {
    const first = tileVariantPick(3, 4, 2, 99);
    const second = tileVariantPick(3, 4, 2, 99);
    expect(first).toBe(second);
    expect(first).toBeGreaterThanOrEqual(0);
    expect(first).toBeLessThan(2);
  });
});

describe("applyCosmeticTileVariants", () => {
  it("leaves tiles unchanged when no extra banks exist", () => {
    const data = [GROUND_TILE_GID, SIGN_TILE_GID];
    expect(
      applyCosmeticTileVariants({
        data,
        width: 2,
        firstGid: 1,
        variants: { baseTileCount: 88, extraBanksByLocalId: {} },
        seed: 1,
      }),
    ).toBe(data);
  });

  it("picks bank 0 or an extra bank from the cell hash", () => {
    const seed = 1;
    const pick = tileVariantPick(0, 0, 2, seed);
    const resolved = applyCosmeticTileVariants({
      data: [GROUND_TILE_GID],
      width: 1,
      firstGid: 1,
      variants: TWO_LOOKS,
      seed,
    });

    expect(resolved[0]).toBe(pick === 0 ? GROUND_TILE_GID : 1 + 88);
  });

  it("does not variant empty cells or GIDs outside the base bank", () => {
    expect(
      applyCosmeticTileVariants({
        data: [0, 1 + 88],
        width: 2,
        firstGid: 1,
        variants: TWO_LOOKS,
        seed: 1,
      }),
    ).toEqual([0, 1 + 88]);
  });
});

describe("resolveLevelVisualTiles", () => {
  it("autotiles first, then applies cosmetic banks", () => {
    const seed = seedFromString("level");
    const resolved = resolveLevelVisualTiles(
      {
        tileLayer: {
          data: [GROUND_TILE_GID],
          width: 1,
          height: 1,
        },
        tileset: { firstGid: 1, columns: 8 },
      },
      { baseTileCount: 88, extraBanksByLocalId: { 24: [1] } },
      seed,
    );

    const isolatedGroundGid = 25;
    const pick = tileVariantPick(0, 0, 2, seed);
    expect(resolved[0]).toBe(
      pick === 0 ? isolatedGroundGid : isolatedGroundGid + 88,
    );
  });
});

describe("tilesetFrameAt", () => {
  function isolatedCrumbleVisuals(
    variants: CosmeticTileVariants,
    seed: number,
  ): readonly number[] {
    return resolveLevelVisualTiles(
      {
        tileLayer: {
          data: [CRUMBLE_BLOCK_TILE_GID],
          width: 1,
          height: 1,
        },
        tileset: { firstGid: 1, columns: 8 },
      },
      variants,
      seed,
    );
  }

  it("maps an isolated crumble visual GID to its atlas cell, not the neighbor mask", () => {
    const visualTiles = isolatedCrumbleVisuals(
      { baseTileCount: 88, extraBanksByLocalId: {} },
      1,
    );

    expect(visualTiles[0]).toBe(57);
    expect(tilesetFrameAt(visualTiles, 1, 1, 0, 0)).toBe(56);
  });

  it("follows a cosmetic bank when the autotiled cell has extra looks", () => {
    const seed = seedFromString("crumble");
    const visualTiles = isolatedCrumbleVisuals(
      { baseTileCount: 88, extraBanksByLocalId: { 56: [1] } },
      seed,
    );
    const pick = tileVariantPick(0, 0, 2, seed);

    expect(tilesetFrameAt(visualTiles, 1, 1, 0, 0)).toBe(
      pick === 0 ? 56 : 56 + 88,
    );
  });

  it("returns 0 for empty cells", () => {
    expect(tilesetFrameAt([0], 1, 1, 0, 0)).toBe(0);
  });
});
