import { describe, expect, it } from "vitest";

import {
  resolveForegroundTiles,
  resolveLevelForegroundTiles,
} from "@/levels/foregroundTiles";
import {
  CRUMBLE_BLOCK_TILE_GID,
  GRASS_LEFT_TRUNCATED_TILE_GID,
  GRASS_NARROW_TILE_GID,
  GRASS_RIGHT_TRUNCATED_TILE_GID,
  GRASS_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SIGN_TILE_GID,
  SPIKE_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
  VINE_TILE_GID,
} from "@/levels/tiles";
import { tileVariantPick, type CosmeticTileVariants } from "@/levels/tileVariants";

const LEGEND: Readonly<Record<string, number>> = {
  ".": 0,
  G: GROUND_TILE_GID,
  I: ICE_BLOCK_TILE_GID,
  C: CRUMBLE_BLOCK_TILE_GID,
  S: SCAFFOLDING_TILE_GID,
  T: TREE_TRUNK_TILE_GID,
  L: TREE_LEAVES_TILE_GID,
  P: GROUND_PIPE_TOP_TILE_GID,
  "^": SPIKE_UP_TILE_GID,
  n: SIGN_TILE_GID,
};

function parseGrid(rows: readonly string[]): {
  readonly data: number[];
  readonly width: number;
  readonly height: number;
} {
  const height = rows.length;
  const width = rows[0]?.length ?? 0;
  const data: number[] = [];
  for (const row of rows) {
    expect(row.length).toBe(width);
    for (const cell of row) {
      const gid = LEGEND[cell];
      if (gid === undefined) {
        throw new Error(`Unknown grid cell "${cell}"`);
      }
      data.push(gid);
    }
  }
  return { data, width, height };
}

function resolveGrid(rows: readonly string[]): readonly number[] {
  return resolveForegroundTiles(parseGrid(rows));
}

function at(
  tiles: readonly number[],
  width: number,
  x: number,
  y: number,
): number {
  return tiles[y * width + x] ?? 0;
}

describe("resolveForegroundTiles", () => {
  it("places grass on an empty cell with ground below and air above", () => {
    const tiles = resolveGrid(["...", ".G."]);
    expect(at(tiles, 3, 1, 0)).toBe(GRASS_NARROW_TILE_GID);
    expect(at(tiles, 3, 1, 1)).toBe(0);
  });

  it("places a vine on an empty cell with ground above and air below", () => {
    const tiles = resolveGrid([".G.", "..."]);
    expect(at(tiles, 3, 1, 1)).toBe(VINE_TILE_GID);
    expect(at(tiles, 3, 1, 0)).toBe(0);
  });

  it("treats map edges as air, so top-row grass and bottom-row vines still place", () => {
    const vineAtBottom = resolveGrid([".G.", "..."]);
    expect(at(vineAtBottom, 3, 1, 1)).toBe(VINE_TILE_GID);

    const grassAtTop = resolveGrid(["...", ".G."]);
    expect(at(grassAtTop, 3, 1, 0)).toBe(GRASS_NARROW_TILE_GID);
  });

  it("does not decorate a one-tile gap between ground tiles", () => {
    const tiles = resolveGrid([".G.", "...", ".G."]);
    expect(at(tiles, 3, 1, 1)).toBe(0);
  });

  it("places a vine then grass in a two-tile gap", () => {
    const tiles = resolveGrid([".G.", "...", "...", ".G."]);
    expect(at(tiles, 3, 1, 1)).toBe(VINE_TILE_GID);
    expect(at(tiles, 3, 1, 2)).toBe(GRASS_NARROW_TILE_GID);
  });

  it("does not attach to ice, scaffolding, tree trunk, tree leaves, crumble, or ground pipe", () => {
    for (const block of ["I", "S", "T", "L", "C", "P"] as const) {
      expect(at(resolveGrid(["...", `.${block}.`]), 3, 1, 0)).toBe(0);
      expect(at(resolveGrid([`.${block}.`, "..."]), 3, 1, 1)).toBe(0);
    }
  });

  it("does not place foliage in occupied cells", () => {
    const spike = resolveGrid([".^.", ".G."]);
    expect(at(spike, 3, 1, 0)).toBe(0);

    const sign = resolveGrid([".n.", ".G."]);
    expect(at(sign, 3, 1, 0)).toBe(0);
  });

  it("treats spikes and signs as blocking air for headroom", () => {
    const tiles = resolveGrid([".^.", "...", ".G."]);
    expect(at(tiles, 3, 1, 1)).toBe(0);
  });

  it("does not grow grass beside ground, only above it", () => {
    const tiles = resolveGrid(["G..", "G.."]);
    expect(at(tiles, 3, 1, 0)).toBe(0);
    expect(at(tiles, 3, 1, 1)).toBe(0);
  });

  it("uses full-width grass over a three-wide ground strip", () => {
    const tiles = resolveGrid([".....", ".GGG."]);
    expect(at(tiles, 5, 1, 0)).toBe(GRASS_LEFT_TRUNCATED_TILE_GID);
    expect(at(tiles, 5, 2, 0)).toBe(GRASS_TILE_GID);
    expect(at(tiles, 5, 3, 0)).toBe(GRASS_RIGHT_TRUNCATED_TILE_GID);
  });

  it("uses left and right truncated grass on a two-wide strip", () => {
    const tiles = resolveGrid(["....", ".GG."]);
    expect(at(tiles, 4, 1, 0)).toBe(GRASS_LEFT_TRUNCATED_TILE_GID);
    expect(at(tiles, 4, 2, 0)).toBe(GRASS_RIGHT_TRUNCATED_TILE_GID);
  });

  it("truncates isolated grass on both sides", () => {
    const tiles = resolveGrid(["...", ".G."]);
    expect(at(tiles, 3, 1, 0)).toBe(GRASS_NARROW_TILE_GID);
  });

  it("truncates at map edges even when the strip continues inward", () => {
    const tiles = resolveGrid(["...", "GG."]);
    expect(at(tiles, 3, 0, 0)).toBe(GRASS_LEFT_TRUNCATED_TILE_GID);
    expect(at(tiles, 3, 1, 0)).toBe(GRASS_RIGHT_TRUNCATED_TILE_GID);
  });

  it("keeps grass full-width when ice, scaffolding, tree trunk, crumble, or ground pipe sit beside the support", () => {
    for (const block of ["I", "S", "T", "C", "P"] as const) {
      const tiles = resolveGrid(["...", `${block}G${block}`]);
      expect(at(tiles, 3, 1, 0)).toBe(GRASS_TILE_GID);
      expect(at(tiles, 3, 0, 0)).toBe(0);
      expect(at(tiles, 3, 2, 0)).toBe(0);
    }
  });

  it("truncates beside spikes, signs, and tree leaves", () => {
    expect(at(resolveGrid(["...", "^G."]), 3, 1, 0)).toBe(GRASS_NARROW_TILE_GID);
    expect(at(resolveGrid(["...", "nG."]), 3, 1, 0)).toBe(GRASS_NARROW_TILE_GID);
    expect(at(resolveGrid(["...", "LGL"]), 3, 1, 0)).toBe(GRASS_NARROW_TILE_GID);
  });
});

describe("resolveLevelForegroundTiles", () => {
  it("applies cosmetic banks to placed grass", () => {
    const variants: CosmeticTileVariants = {
      baseTileCount: 88,
      extraBanksByLocalId: { 16: [1] },
    };
    const seed = 7;
    const pick = tileVariantPick(1, 0, 2, seed);
    const resolved = resolveLevelForegroundTiles(
      {
        tileLayer: {
          data: [0, 0, 0, GROUND_TILE_GID, GROUND_TILE_GID, GROUND_TILE_GID],
          width: 3,
          height: 2,
        },
        tileset: { firstGid: 1 },
      },
      variants,
      seed,
    );

    expect(resolved[1]).toBe(pick === 0 ? GRASS_TILE_GID : GRASS_TILE_GID + 88);
  });
});
