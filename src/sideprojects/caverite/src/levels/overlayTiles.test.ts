import { describe, expect, it } from "vitest";

import {
  overlayMountsForNeighbors,
  pickOverlayGid,
  resolveLevelOverlayTiles,
  resolveOverlayTiles,
  OVERLAY_MUSHROOM_SLOT,
  OVERLAY_SLOT_COUNT,
  OVERLAY_STONE_SLOT,
  type OverlayMounts,
} from "@/levels/overlayTiles";
import {
  CRUMBLE_BLOCK_TILE_GID,
  GRASS_NARROW_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  MUSHROOM_LEFT_TILE_GID,
  MUSHROOM_RIGHT_TILE_GID,
  MUSHROOM_UP_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SIGN_TILE_GID,
  SPIKE_UP_TILE_GID,
  STONE_UP_TILE_GID,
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

const FLOOR: OverlayMounts = { mushroom: ["up"], stone: ["up"] };
const EMPTY_MOUNTS: OverlayMounts = { mushroom: [], stone: [] };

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

function resolveGrid(rows: readonly string[], seed: number): readonly number[] {
  return resolveOverlayTiles({ ...parseGrid(rows), seed });
}

function at(
  tiles: readonly number[],
  width: number,
  x: number,
  y: number,
): number {
  return tiles[y * width + x] ?? 0;
}

function seedWithSlot(x: number, y: number, slot: number): number {
  for (let seed = 0; seed < 20_000; seed += 1) {
    if (tileHash(x, y, seed) % OVERLAY_SLOT_COUNT === slot) {
      return seed;
    }
  }
  throw new Error(`No seed produced overlay slot ${slot} at (${x}, ${y})`);
}

describe("pickOverlayGid", () => {
  it("places nothing when no overlay mount is possible", () => {
    expect(pickOverlayGid(0, 0, 1, EMPTY_MOUNTS)).toBe(0);
  });

  it("places a mushroom, a stone, or nothing from ten equal slots", () => {
    const mushroomSeed = seedWithSlot(2, 3, OVERLAY_MUSHROOM_SLOT);
    const stoneSeed = seedWithSlot(2, 3, OVERLAY_STONE_SLOT);
    const emptySeed = seedWithSlot(2, 3, 2);

    expect(pickOverlayGid(2, 3, mushroomSeed, FLOOR)).toBe(MUSHROOM_UP_TILE_GID);
    expect(pickOverlayGid(2, 3, stoneSeed, FLOOR)).toBe(STONE_UP_TILE_GID);
    expect(pickOverlayGid(2, 3, emptySeed, FLOOR)).toBe(0);
  });

  it("picks one mushroom overlay direction from the cell hash", () => {
    const mounts: OverlayMounts = { mushroom: ["up", "left"], stone: ["up"] };
    const seed = seedWithSlot(1, 1, OVERLAY_MUSHROOM_SLOT);
    const direction =
      mounts.mushroom[(tileHash(1, 1, seed) >>> 8) % mounts.mushroom.length];

    expect(pickOverlayGid(1, 1, seed, mounts)).toBe(
      direction === "up" ? MUSHROOM_UP_TILE_GID : MUSHROOM_LEFT_TILE_GID,
    );
  });

  it("skips a stone on a wall-only cell and a mushroom on a ceiling-only cell", () => {
    const wall: OverlayMounts = { mushroom: ["right"], stone: [] };
    const stoneSeed = seedWithSlot(1, 1, OVERLAY_STONE_SLOT);
    const mushroomSeed = seedWithSlot(1, 1, OVERLAY_MUSHROOM_SLOT);

    expect(pickOverlayGid(1, 1, stoneSeed, wall)).toBe(0);
    expect(pickOverlayGid(1, 1, mushroomSeed, wall)).toBe(MUSHROOM_RIGHT_TILE_GID);
    expect(pickOverlayGid(1, 1, mushroomSeed, EMPTY_MOUNTS)).toBe(0);
  });
});

describe("overlayMountsForNeighbors", () => {
  it("mounts mushrooms on floors and walls, stones on floors only", () => {
    expect(overlayMountsForNeighbors(GROUND_TILE_GID, 0, 0)).toEqual({
      mushroom: ["up"],
      stone: ["up"],
    });
    expect(overlayMountsForNeighbors(0, GROUND_TILE_GID, 0)).toEqual({
      mushroom: ["right"],
      stone: [],
    });
    expect(overlayMountsForNeighbors(0, 0, GROUND_TILE_GID)).toEqual({
      mushroom: ["left"],
      stone: [],
    });
    expect(overlayMountsForNeighbors(0, 0, 0)).toEqual(EMPTY_MOUNTS);
    expect(
      overlayMountsForNeighbors(
        GROUND_TILE_GID,
        GROUND_TILE_GID,
        GROUND_TILE_GID,
      ),
    ).toEqual({
      mushroom: ["up", "right", "left"],
      stone: ["up"],
    });
  });
});

describe("resolveOverlayTiles", () => {
  it("can place a floor mushroom or stone in the empty cell above ground", () => {
    const seed = seedWithSlot(1, 0, OVERLAY_MUSHROOM_SLOT);
    const tiles = resolveGrid(["...", ".G."], seed);
    expect(at(tiles, 3, 1, 0)).toBe(MUSHROOM_UP_TILE_GID);
    expect(at(tiles, 3, 1, 1)).toBe(0);
  });

  it("grows mushrooms from either wall and never hangs from a ceiling", () => {
    const downSeed = seedWithSlot(1, 1, OVERLAY_STONE_SLOT);
    expect(at(resolveGrid([".G.", "..."], downSeed), 3, 1, 1)).toBe(0);

    const rightSeed = seedWithSlot(1, 0, OVERLAY_MUSHROOM_SLOT);
    expect(at(resolveGrid(["G."], rightSeed), 2, 1, 0)).toBe(
      MUSHROOM_RIGHT_TILE_GID,
    );

    const leftSeed = seedWithSlot(0, 0, OVERLAY_MUSHROOM_SLOT);
    expect(at(resolveGrid([".G"], leftSeed), 2, 0, 0)).toBe(
      MUSHROOM_LEFT_TILE_GID,
    );
  });

  it("does not put stones on walls", () => {
    const rightSeed = seedWithSlot(1, 0, OVERLAY_STONE_SLOT);
    expect(at(resolveGrid(["G."], rightSeed), 2, 1, 0)).toBe(0);

    const leftSeed = seedWithSlot(0, 0, OVERLAY_STONE_SLOT);
    expect(at(resolveGrid([".G"], leftSeed), 2, 0, 0)).toBe(0);
  });

  it("still decorates a one-tile gap from the floor, not the ceiling", () => {
    const seed = seedWithSlot(1, 1, OVERLAY_MUSHROOM_SLOT);
    const tiles = resolveGrid([".G.", "...", ".G."], seed);
    expect(at(tiles, 3, 1, 1)).toBe(pickOverlayGid(1, 1, seed, FLOOR));
    expect(at(tiles, 3, 1, 1)).toBe(MUSHROOM_UP_TILE_GID);
  });

  it("can decorate a cell boxed in by ground on every side", () => {
    const seed = seedWithSlot(1, 1, OVERLAY_STONE_SLOT);
    const tiles = resolveGrid(["GGG", "G.G", "GGG"], seed);
    const mounts = overlayMountsForNeighbors(
      GROUND_TILE_GID,
      GROUND_TILE_GID,
      GROUND_TILE_GID,
    );
    expect(at(tiles, 3, 1, 1)).toBe(pickOverlayGid(1, 1, seed, mounts));
    expect(at(tiles, 3, 1, 1)).toBe(STONE_UP_TILE_GID);
  });

  it("does not attach to ice, scaffolding, tree trunk, tree leaves, crumble, or ground pipe", () => {
    for (const block of ["I", "S", "T", "L", "C", "P"] as const) {
      const seed = seedWithSlot(1, 0, OVERLAY_MUSHROOM_SLOT);
      expect(at(resolveGrid(["...", `.${block}.`], seed), 3, 1, 0)).toBe(0);
      expect(at(resolveGrid([`.${block}.`, "..."], seed), 3, 1, 1)).toBe(0);
    }
  });

  it("does not decorate occupied cells", () => {
    const seed = seedWithSlot(1, 0, OVERLAY_MUSHROOM_SLOT);
    expect(at(resolveGrid([".^.", ".G."], seed), 3, 1, 0)).toBe(0);
    expect(at(resolveGrid([".n.", ".G."], seed), 3, 1, 0)).toBe(0);
  });

  it("can share a cell that grass would also occupy", () => {
    const seed = seedWithSlot(1, 0, OVERLAY_STONE_SLOT);
    const tiles = resolveGrid(["...", ".G."], seed);
    expect(at(tiles, 3, 1, 0)).toBe(STONE_UP_TILE_GID);
    expect(GRASS_NARROW_TILE_GID).not.toBe(STONE_UP_TILE_GID);
  });

  it("is stable for a given seed", () => {
    const rows = [".G.", "...", ".G."] as const;
    expect(resolveGrid(rows, 42)).toEqual(resolveGrid(rows, 42));
  });
});

describe("resolveLevelOverlayTiles", () => {
  it("applies cosmetic banks to placed overlay decorations", () => {
    const variants: CosmeticTileVariants = {
      baseTileCount: 96,
      extraBanksByLocalId: { 88: [1] },
    };
    const seed = seedWithSlot(1, 0, OVERLAY_MUSHROOM_SLOT);
    const pick = tileVariantPick(1, 0, 2, seed);
    const resolved = resolveLevelOverlayTiles(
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

    expect(resolved[1]).toBe(
      pick === 0 ? MUSHROOM_UP_TILE_GID : MUSHROOM_UP_TILE_GID + 96,
    );
  });
});
