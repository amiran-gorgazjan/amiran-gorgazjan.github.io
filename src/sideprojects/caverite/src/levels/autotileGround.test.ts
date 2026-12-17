import { describe, expect, it } from "vitest";

import { resolveTerrainAutotiles } from "@/levels/autotileGround";
import {
  CRUMBLE_BLOCK_TILE_GID,
  GROUND_PIPE_TILE_GIDS,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SIGN_TILE_GID,
} from "@/levels/tiles";

const MATERIALS = [
  {
    editorGid: GROUND_TILE_GID,
    variants: [
      25, 26, 27, 28,
      33, 34, 35, 36,
      41, 42, 43, 44,
      49, 50, 51, 52,
    ],
  },
  {
    editorGid: ICE_BLOCK_TILE_GID,
    variants: [
      29, 30, 31, 32,
      37, 38, 39, 40,
      45, 46, 47, 48,
      53, 54, 55, 56,
    ],
  },
  {
    editorGid: CRUMBLE_BLOCK_TILE_GID,
    variants: [
      57, 58, 59, 60,
      65, 66, 67, 68,
      73, 74, 75, 76,
      81, 82, 83, 84,
    ],
  },
  {
    editorGid: SCAFFOLDING_TILE_GID,
    variants: [
      61, 62, 63, 64,
      69, 70, 71, 72,
      77, 78, 79, 80,
      85, 86, 87, 88,
    ],
  },
] as const;

function dataForMask(mask: number, centerGid: number): number[] {
  const data = [
    0, 0, 0,
    0, centerGid, 0,
    0, 0, 0,
  ];
  if ((mask & 1) !== 0) {
    data[1] = GROUND_TILE_GID;
  }
  if ((mask & 2) !== 0) {
    data[5] = ICE_BLOCK_TILE_GID;
  }
  if ((mask & 4) !== 0) {
    data[7] = CRUMBLE_BLOCK_TILE_GID;
  }
  if ((mask & 8) !== 0) {
    data[3] = SCAFFOLDING_TILE_GID;
  }
  return data;
}

describe("resolveTerrainAutotiles", () => {
  it("maps every material's N/E/S/W bitmask to its 4x4 template", () => {
    for (const material of MATERIALS) {
      for (let mask = 0; mask < material.variants.length; mask += 1) {
        const data = dataForMask(mask, material.editorGid);
        const resolved = resolveTerrainAutotiles({
          data,
          width: 3,
          height: 3,
          firstGid: 1,
          tilesetColumns: 8,
        });

        expect(resolved[4]).toBe(material.variants[mask]);
        expect(data[4]).toBe(material.editorGid);
      }
    }
  });

  it("leaves non-terrain editor tiles unchanged", () => {
    const resolved = resolveTerrainAutotiles({
      data: [SIGN_TILE_GID, ...GROUND_PIPE_TILE_GIDS],
      width: 1 + GROUND_PIPE_TILE_GIDS.length,
      height: 1,
      firstGid: 1,
      tilesetColumns: 8,
    });

    expect(resolved).toEqual([SIGN_TILE_GID, ...GROUND_PIPE_TILE_GIDS]);
  });

  it("treats ground pipes as terrain for neighboring ground", () => {
    const resolved = resolveTerrainAutotiles({
      data: [GROUND_TILE_GID, GROUND_PIPE_TOP_TILE_GID],
      width: 2,
      height: 1,
      firstGid: 1,
      tilesetColumns: 8,
    });

    // Ground with a pipe to the east suppresses its east edge (mask E=2).
    expect(resolved[0]).toBe(27);
    expect(resolved[1]).toBe(GROUND_PIPE_TOP_TILE_GID);
  });

  it("treats out-of-bounds neighbors as terrain when asked", () => {
    const resolved = resolveTerrainAutotiles({
      data: [GROUND_TILE_GID],
      width: 1,
      height: 1,
      firstGid: 1,
      tilesetColumns: 8,
      outOfBoundsIsTerrain: true,
    });

    expect(resolved[0]).toBe(52);
  });
});
