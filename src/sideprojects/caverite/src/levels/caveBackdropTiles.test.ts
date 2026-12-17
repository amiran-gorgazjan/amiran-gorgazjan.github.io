import { describe, expect, it } from "vitest";

import { resolveTerrainAutotiles } from "@/levels/autotileGround";
import {
  CAVE_BACKDROP_CHANCE,
  CAVE_BACKDROP_PADDING_TILES,
  caveBackdropIndex,
  caveBackdropPaddedHeight,
  caveBackdropPaddedWidth,
  resolveCaveBackdropOccupancy,
  resolveLevelCaveBackdropTiles,
} from "@/levels/caveBackdropTiles";
import {
  CRUMBLE_BLOCK_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SIGN_TILE_GID,
  SPIKE_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
} from "@/levels/tiles";
import { tileHash, tileVariantPick, type CosmeticTileVariants } from "@/levels/tileVariants";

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

function occupancy(
  rows: readonly string[],
  seed = 1,
  padding = 0,
): readonly number[] {
  return resolveCaveBackdropOccupancy({ ...parseGrid(rows), seed, padding });
}

function at(
  tiles: readonly number[],
  mapX: number,
  mapY: number,
  mapWidth: number,
  padding = 0,
): number {
  return tiles[caveBackdropIndex(mapX, mapY, mapWidth, padding)] ?? 0;
}

function seedWithRoll(
  x: number,
  y: number,
  chance: number,
  pass: boolean,
): number {
  return seedWithRolls([{ x, y, chance, pass }]);
}

function seedWithRolls(
  constraints: readonly {
    readonly x: number;
    readonly y: number;
    readonly chance: number;
    readonly pass: boolean;
  }[],
): number {
  for (let seed = 0; seed < 50_000; seed += 1) {
    if (
      constraints.every(({ x, y, chance, pass }) => {
        const roll = tileHash(x, y, seed) % 100;
        return pass ? roll < chance : roll >= chance;
      })
    ) {
      return seed;
    }
  }
  throw new Error("No seed produced the requested chance rolls");
}

const ISOLATED = [
  ".........",
  ".........",
  ".........",
  ".........",
  "....G....",
  ".........",
  ".........",
  ".........",
  ".........",
] as const;

const WIDE_FLOOR = [
  "...........",
  "...........",
  "...........",
  "...........",
  "GGGGGGGGGGG",
] as const;

const WIDE_CEILING = [
  "GGGGGGGGGGG",
  "...........",
  "...........",
  "...........",
  "...........",
] as const;

describe("resolveCaveBackdropOccupancy", () => {
  it("copies ground and grows a four-neighbor ring", () => {
    const tiles = occupancy(ISOLATED);
    expect(at(tiles, 4, 4, 9)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 4, 3, 9)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 5, 4, 9)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 4, 5, 9)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 3, 4, 9)).toBe(GROUND_TILE_GID);
  });

  it("keeps ice as ice, including grown neighbors", () => {
    const tiles = occupancy([
      ".......",
      ".......",
      ".......",
      "...I...",
      ".......",
      ".......",
      ".......",
    ]);
    expect(at(tiles, 3, 3, 7)).toBe(ICE_BLOCK_TILE_GID);
    expect(at(tiles, 3, 2, 7)).toBe(ICE_BLOCK_TILE_GID);
    expect(at(tiles, 4, 3, 7)).toBe(ICE_BLOCK_TILE_GID);
  });

  it("seeds crumble as ground so a dropped block shows cave rock", () => {
    const tiles = occupancy([
      ".......",
      ".......",
      ".......",
      "...C...",
      ".......",
      ".......",
      ".......",
    ]);
    expect(at(tiles, 3, 3, 7)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 3, 2, 7)).toBe(GROUND_TILE_GID);
  });

  it("does not seed or fill scaffolding", () => {
    const tiles = occupancy([
      ".......",
      ".......",
      ".......",
      "...S...",
      ".......",
      ".......",
      ".......",
    ]);
    expect(at(tiles, 3, 3, 7)).toBe(0);
    expect(at(tiles, 3, 2, 7)).toBe(0);
  });

  it("does not seed tree trunk or tree leaves", () => {
    for (const block of ["T", "L"] as const) {
      const tiles = occupancy([
        ".......",
        ".......",
        ".......",
        `...${block}...`,
        ".......",
        ".......",
        ".......",
      ]);
      expect(at(tiles, 3, 3, 7)).toBe(0);
      expect(at(tiles, 3, 2, 7)).toBe(0);
    }
  });

  it("seeds ground behind ground pipes like ground", () => {
    const tiles = occupancy([
      ".......",
      ".......",
      ".......",
      "...P...",
      ".......",
      ".......",
      ".......",
    ]);
    expect(at(tiles, 3, 3, 7)).toBe(GROUND_TILE_GID);
  });

  it("does not fill scaffolding beside ground", () => {
    const tiles = occupancy([
      ".......",
      ".......",
      ".......",
      "...GS..",
      ".......",
      ".......",
      ".......",
    ]);
    expect(at(tiles, 3, 3, 7)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 4, 3, 7)).toBe(0);
  });

  it("grows behind spikes and signs", () => {
    const tiles = occupancy([
      ".......",
      ".......",
      "...^...",
      "...G...",
      "...n...",
      ".......",
      ".......",
    ]);
    expect(at(tiles, 3, 2, 7)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 3, 4, 7)).toBe(GROUND_TILE_GID);
  });

  it("leaves a one-tile gap empty", () => {
    const tiles = occupancy([".....", ".G.G.", "....."]);
    expect(at(tiles, 2, 1, 5)).toBe(0);
  });

  it("leaves a two-tile gap empty", () => {
    const tiles = occupancy(["......", ".G..G.", "......"]);
    expect(at(tiles, 2, 1, 6)).toBe(0);
    expect(at(tiles, 3, 1, 6)).toBe(0);
  });

  it("can grow into a three-tile gap", () => {
    const tiles = occupancy([".......", ".G...G.", "......."]);
    expect(at(tiles, 2, 1, 7)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 4, 1, 7)).toBe(GROUND_TILE_GID);
  });

  it("fills the up-diagonals of an isolated seed (two neighbors, upward chance 100%)", () => {
    const tiles = occupancy(ISOLATED);
    expect(at(tiles, 3, 3, 9)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 5, 3, 9)).toBe(GROUND_TILE_GID);
  });

  it("does not grow a one-tile finger two cells below an isolated seed", () => {
    const tiles = occupancy(ISOLATED);
    expect(at(tiles, 4, 6, 9)).toBe(0);
  });

  it("applies downward chance on a two-neighbor down-diagonal", () => {
    const chance = CAVE_BACKDROP_CHANCE[2]?.down ?? 0;
    expect(chance).toBe(50);
    const pass = seedWithRoll(5, 5, chance, true);
    const fail = seedWithRoll(5, 5, chance, false);
    expect(at(occupancy(ISOLATED, pass), 5, 5, 9)).toBe(GROUND_TILE_GID);
    expect(at(occupancy(ISOLATED, fail), 5, 5, 9)).toBe(0);
  });

  it("fills two tiles above a floor (up chance 100% at distance 2)", () => {
    const tiles = occupancy(WIDE_FLOOR);
    expect(at(tiles, 5, 3, 11)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 5, 2, 11)).toBe(GROUND_TILE_GID);
  });

  it("applies up chance three tiles above a floor", () => {
    const chance = CAVE_BACKDROP_CHANCE[3]?.up ?? 0;
    expect(chance).toBe(75);
    const pass = seedWithRoll(5, 1, chance, true);
    const fail = seedWithRoll(5, 1, chance, false);
    expect(at(occupancy(WIDE_FLOOR, pass), 5, 1, 11)).toBe(GROUND_TILE_GID);
    expect(at(occupancy(WIDE_FLOOR, fail), 5, 1, 11)).toBe(0);
  });

  it("applies down chance two tiles below a ceiling", () => {
    const chance = CAVE_BACKDROP_CHANCE[2]?.down ?? 0;
    expect(chance).toBe(50);
    const pass = seedWithRoll(5, 2, chance, true);
    const fail = seedWithRoll(5, 2, chance, false);
    expect(at(occupancy(WIDE_CEILING, pass), 5, 1, 11)).toBe(GROUND_TILE_GID);
    expect(at(occupancy(WIDE_CEILING, pass), 5, 2, 11)).toBe(GROUND_TILE_GID);
    expect(at(occupancy(WIDE_CEILING, fail), 5, 1, 11)).toBe(GROUND_TILE_GID);
    expect(at(occupancy(WIDE_CEILING, fail), 5, 2, 11)).toBe(0);
  });

  it("does not grow a third row below a ceiling when the second row failed", () => {
    const dist2 = CAVE_BACKDROP_CHANCE[2]?.down ?? 0;
    const dist3 = CAVE_BACKDROP_CHANCE[3]?.down ?? 0;
    const seed = seedWithRolls([
      { x: 5, y: 2, chance: dist2, pass: false },
      { x: 5, y: 3, chance: dist3, pass: true },
    ]);
    expect(at(occupancy(WIDE_CEILING, seed), 5, 2, 11)).toBe(0);
    expect(at(occupancy(WIDE_CEILING, seed), 5, 3, 11)).toBe(0);
  });

  it("applies down chance on a third row below a ceiling when the second row passed", () => {
    const dist2 = CAVE_BACKDROP_CHANCE[2]?.down ?? 0;
    const dist3 = CAVE_BACKDROP_CHANCE[3]?.down ?? 0;
    const pass = seedWithRolls([
      { x: 5, y: 2, chance: dist2, pass: true },
      { x: 5, y: 3, chance: dist3, pass: true },
    ]);
    const fail = seedWithRolls([
      { x: 5, y: 2, chance: dist2, pass: true },
      { x: 5, y: 3, chance: dist3, pass: false },
    ]);
    expect(at(occupancy(WIDE_CEILING, pass), 5, 3, 11)).toBe(GROUND_TILE_GID);
    expect(at(occupancy(WIDE_CEILING, fail), 5, 3, 11)).toBe(0);
  });

  it("fills padding with mountain and grows off the map", () => {
    const padding = 2;
    const tiles = occupancy(["G"], 1, padding);
    expect(at(tiles, 0, 0, 1, padding)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 0, -1, 1, padding)).toBe(GROUND_TILE_GID);
    expect(at(tiles, -2, -2, 1, padding)).toBe(GROUND_TILE_GID);
    expect(tiles).toHaveLength(
      caveBackdropPaddedWidth(1, padding) * caveBackdropPaddedHeight(1, padding),
    );
  });

  it("leaves playable air empty on a map with no seeds, filling only padding", () => {
    const padding = 1;
    const tiles = occupancy(["."], 1, padding);
    expect(at(tiles, 0, 0, 1, padding)).toBe(0);
    expect(at(tiles, -1, 0, 1, padding)).toBe(GROUND_TILE_GID);
    expect(at(tiles, 1, 0, 1, padding)).toBe(GROUND_TILE_GID);
  });

  it("is stable for a given seed", () => {
    expect(occupancy(ISOLATED, 42)).toEqual(occupancy(ISOLATED, 42));
  });
});

describe("resolveLevelCaveBackdropTiles", () => {
  it("autotiles occupancy then applies cosmetic banks", () => {
    const seed = 1;
    const variants: CosmeticTileVariants = {
      baseTileCount: 88,
      extraBanksByLocalId: { 51: [1] },
    };
    const grid = parseGrid(ISOLATED);
    const resolved = resolveLevelCaveBackdropTiles(
      {
        tileLayer: {
          data: grid.data,
          width: grid.width,
          height: grid.height,
        },
        tileset: { firstGid: 1, columns: 8 },
      },
      variants,
      seed,
      0,
    );
    const autotiled = resolveTerrainAutotiles({
      data: occupancy(ISOLATED),
      width: 9,
      height: 9,
      firstGid: 1,
      tilesetColumns: 8,
      outOfBoundsIsTerrain: true,
    });
    const center = caveBackdropIndex(4, 4, 9, 0);
    expect(autotiled[center]).toBe(52);
    const pick = tileVariantPick(4, 4, 2, seed);
    expect(resolved[center]).toBe(pick === 0 ? 52 : 52 + 88);
  });

  it("uses the default padding so the grid is larger than the map", () => {
    const resolved = resolveLevelCaveBackdropTiles(
      {
        tileLayer: {
          data: [GROUND_TILE_GID],
          width: 1,
          height: 1,
        },
        tileset: { firstGid: 1, columns: 8 },
      },
      { baseTileCount: 88, extraBanksByLocalId: {} },
      1,
    );
    const padded = CAVE_BACKDROP_PADDING_TILES * 2 + 1;
    expect(resolved).toHaveLength(padded * padded);
    expect(resolved.every((gid) => gid !== 0)).toBe(true);
  });
});
