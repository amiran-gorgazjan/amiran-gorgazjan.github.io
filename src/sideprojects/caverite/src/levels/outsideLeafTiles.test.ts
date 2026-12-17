import { describe, expect, it } from "vitest";

import {
  OUTSIDE_LEAF_DIRECTIONS,
  resolveLevelOutsideLeafTiles,
  resolveOutsideLeafTiles,
  type OutsideLeafDirection,
} from "@/levels/outsideLeafTiles";
import {
  GROUND_TILE_GID,
  OUTSIDE_LEAF_DOWN_TILE_GID,
  OUTSIDE_LEAF_LEFT_TILE_GID,
  OUTSIDE_LEAF_RIGHT_TILE_GID,
  OUTSIDE_LEAF_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
} from "@/levels/tiles";
import { tileVariantPick, type CosmeticTileVariants } from "@/levels/tileVariants";

const LEGEND: Readonly<Record<string, number>> = {
  ".": 0,
  G: GROUND_TILE_GID,
  T: TREE_TRUNK_TILE_GID,
  L: TREE_LEAVES_TILE_GID,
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

function at(
  tiles: readonly number[],
  width: number,
  x: number,
  y: number,
): number {
  return tiles[y * width + x] ?? 0;
}

describe("resolveOutsideLeafTiles", () => {
  it("places one edge on each side of an isolated leaf", () => {
    const tiles = resolveOutsideLeafTiles(parseGrid(["...", ".L.", "..."]));
    expect(at(tiles.up, 3, 1, 0)).toBe(OUTSIDE_LEAF_UP_TILE_GID);
    expect(at(tiles.down, 3, 1, 2)).toBe(OUTSIDE_LEAF_DOWN_TILE_GID);
    expect(at(tiles.left, 3, 0, 1)).toBe(OUTSIDE_LEAF_LEFT_TILE_GID);
    expect(at(tiles.right, 3, 2, 1)).toBe(OUTSIDE_LEAF_RIGHT_TILE_GID);
  });

  it("leaves leaf cells and diagonal cells empty", () => {
    const tiles = resolveOutsideLeafTiles(parseGrid(["...", ".L.", "..."]));
    for (const direction of OUTSIDE_LEAF_DIRECTIONS) {
      expect(at(tiles[direction], 3, 1, 1)).toBe(0);
      expect(at(tiles[direction], 3, 0, 0)).toBe(0);
      expect(at(tiles[direction], 3, 2, 0)).toBe(0);
      expect(at(tiles[direction], 3, 0, 2)).toBe(0);
      expect(at(tiles[direction], 3, 2, 2)).toBe(0);
    }
  });

  it("stacks all four edges in a hole surrounded by leaves", () => {
    const tiles = resolveOutsideLeafTiles(
      parseGrid(["LLL", "L.L", "LLL"]),
    );
    expect(at(tiles.up, 3, 1, 1)).toBe(OUTSIDE_LEAF_UP_TILE_GID);
    expect(at(tiles.down, 3, 1, 1)).toBe(OUTSIDE_LEAF_DOWN_TILE_GID);
    expect(at(tiles.left, 3, 1, 1)).toBe(OUTSIDE_LEAF_LEFT_TILE_GID);
    expect(at(tiles.right, 3, 1, 1)).toBe(OUTSIDE_LEAF_RIGHT_TILE_GID);
  });

  it("places no edge between two adjacent leaves", () => {
    const tiles = resolveOutsideLeafTiles(parseGrid(["....", ".LL.", "...."]));
    expect(at(tiles.right, 4, 1, 1)).toBe(0);
    expect(at(tiles.left, 4, 2, 1)).toBe(0);
    expect(at(tiles.up, 4, 1, 0)).toBe(OUTSIDE_LEAF_UP_TILE_GID);
    expect(at(tiles.up, 4, 2, 0)).toBe(OUTSIDE_LEAF_UP_TILE_GID);
    expect(at(tiles.left, 4, 0, 1)).toBe(OUTSIDE_LEAF_LEFT_TILE_GID);
    expect(at(tiles.right, 4, 3, 1)).toBe(OUTSIDE_LEAF_RIGHT_TILE_GID);
  });

  it("draws edges over air and trunk cells but not over ground", () => {
    const overGround = resolveOutsideLeafTiles(parseGrid([".L.", ".G."]));
    expect(at(overGround.down, 3, 1, 1)).toBe(0);
    expect(at(overGround.up, 3, 1, 0)).toBe(0);
    const overTrunk = resolveOutsideLeafTiles(parseGrid([".T.", ".L."]));
    expect(at(overTrunk.up, 3, 1, 0)).toBe(OUTSIDE_LEAF_UP_TILE_GID);
  });

  it("places nothing without leaves and treats map edges as outside", () => {
    const empty = resolveOutsideLeafTiles(parseGrid(["...", "..."]));
    for (const direction of OUTSIDE_LEAF_DIRECTIONS) {
      expect(empty[direction]).toEqual([0, 0, 0, 0, 0, 0]);
    }

    const corner = resolveOutsideLeafTiles(parseGrid(["L.", ".."]));
    expect(at(corner.down, 2, 0, 1)).toBe(OUTSIDE_LEAF_DOWN_TILE_GID);
    expect(at(corner.right, 2, 1, 0)).toBe(OUTSIDE_LEAF_RIGHT_TILE_GID);
    expect(corner.up).toEqual([0, 0, 0, 0]);
  });

  it("exposes exactly the four cardinal directions", () => {
    expect([...OUTSIDE_LEAF_DIRECTIONS]).toEqual(["up", "down", "left", "right"]);
    const direction: OutsideLeafDirection = "up";
    expect(direction).toBe("up");
  });
});

describe("resolveLevelOutsideLeafTiles", () => {
  it("applies cosmetic banks to placed edges", () => {
    const variants: CosmeticTileVariants = {
      baseTileCount: 104,
      extraBanksByLocalId: { [OUTSIDE_LEAF_UP_TILE_GID - 1]: [1] },
    };
    const seed = 7;
    const pick = tileVariantPick(1, 0, 2, seed);
    const resolved = resolveLevelOutsideLeafTiles(
      {
        tileLayer: {
          data: [0, 0, 0, 0, TREE_LEAVES_TILE_GID, 0],
          width: 3,
          height: 2,
        },
        tileset: { firstGid: 1 },
      },
      variants,
      seed,
    );

    expect(resolved.up[1]).toBe(
      pick === 0 ? OUTSIDE_LEAF_UP_TILE_GID : OUTSIDE_LEAF_UP_TILE_GID + 104,
    );
    expect(resolved.down[1]).toBe(0);
  });
});
