import { describe, expect, it } from "vitest";

import {
  CRUMBLE_BLOCK_TILE_GID,
  GRASS_LEFT_TRUNCATED_TILE_GID,
  GRASS_NARROW_TILE_GID,
  GRASS_RIGHT_TRUNCATED_TILE_GID,
  GRASS_TILE_GID,
  GROUND_PIPE_BOTTOM_LEFT_QUARTER_AIR_TILE_GID,
  GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID,
  GROUND_PIPE_BOTTOM_LEFT_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_QUARTER_AIR_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_TILE_GID,
  GROUND_PIPE_BOTTOM_TILE_GID,
  GROUND_PIPE_LEFT_TILE_GID,
  GROUND_PIPE_RIGHT_TILE_GID,
  GROUND_PIPE_TILE_GIDS,
  GROUND_PIPE_TOP_LEFT_QUARTER_AIR_TILE_GID,
  GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_LEFT_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_QUARTER_AIR_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  isGroundPipeTileGid,
  groundPipeGidFromKind,
  groundPipeKindFromGid,
  isSolidTileGid,
  nextGroundPipeGid,
  isGrassForegroundGid,
  isGrassTileGid,
  isMushroomOverlayGid,
  isOutsideLeafGid,
  isStandableTileGid,
  isStoneOverlayGid,
  isTreeLeavesTileGid,
  isVineForegroundGid,
  MUSHROOM_LEFT_TILE_GID,
  MUSHROOM_RIGHT_TILE_GID,
  MUSHROOM_UP_TILE_GID,
  nextSpikeGid,
  OUTSIDE_LEAF_DOWN_TILE_GID,
  OUTSIDE_LEAF_LEFT_TILE_GID,
  OUTSIDE_LEAF_RIGHT_TILE_GID,
  OUTSIDE_LEAF_UP_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SIGN_TILE_GID,
  SPIKE_DOWN_TILE_GID,
  SPIKE_LEFT_TILE_GID,
  SPIKE_RIGHT_TILE_GID,
  SPIKE_UP_TILE_GID,
  spikeGidFromOrientation,
  STONE_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
  VINE_TILE_GID,
} from "@/levels/tiles";

describe("isStandableTileGid", () => {
  it("treats ground, scaffolding, tree trunk, ice, crumble, and ground pipe as standable", () => {
    expect(isStandableTileGid(GROUND_TILE_GID)).toBe(true);
    expect(isStandableTileGid(SCAFFOLDING_TILE_GID)).toBe(true);
    expect(isStandableTileGid(TREE_TRUNK_TILE_GID)).toBe(true);
    expect(isStandableTileGid(ICE_BLOCK_TILE_GID)).toBe(true);
    expect(isStandableTileGid(CRUMBLE_BLOCK_TILE_GID)).toBe(true);
    for (const gid of GROUND_PIPE_TILE_GIDS) {
      expect(isStandableTileGid(gid)).toBe(true);
      expect(isSolidTileGid(gid)).toBe(true);
      expect(isGroundPipeTileGid(gid)).toBe(true);
    }
  });

  it("does not treat empty, signs, spikes, or tree leaves as standable", () => {
    expect(isStandableTileGid(0)).toBe(false);
    expect(isStandableTileGid(SIGN_TILE_GID)).toBe(false);
    expect(isStandableTileGid(SPIKE_UP_TILE_GID)).toBe(false);
    expect(isStandableTileGid(SPIKE_DOWN_TILE_GID)).toBe(false);
    expect(isStandableTileGid(SPIKE_LEFT_TILE_GID)).toBe(false);
    expect(isStandableTileGid(SPIKE_RIGHT_TILE_GID)).toBe(false);
    expect(isStandableTileGid(TREE_LEAVES_TILE_GID)).toBe(false);
    expect(isTreeLeavesTileGid(TREE_LEAVES_TILE_GID)).toBe(true);
    expect(isTreeLeavesTileGid(TREE_TRUNK_TILE_GID)).toBe(false);
  });
});

describe("isGrassTileGid", () => {
  it("treats the four grass tuft GIDs as grass and vines as not grass", () => {
    expect(isGrassTileGid(GRASS_TILE_GID)).toBe(true);
    expect(isGrassTileGid(GRASS_LEFT_TRUNCATED_TILE_GID)).toBe(true);
    expect(isGrassTileGid(GRASS_RIGHT_TRUNCATED_TILE_GID)).toBe(true);
    expect(isGrassTileGid(GRASS_NARROW_TILE_GID)).toBe(true);
    expect(isGrassTileGid(VINE_TILE_GID)).toBe(false);
    expect(isGrassTileGid(0)).toBe(false);
  });

  it("treats cosmetic grass banks as grass and vine banks as not grass", () => {
    expect(isGrassForegroundGid(GRASS_TILE_GID + 88, 1, 88)).toBe(true);
    expect(isGrassForegroundGid(VINE_TILE_GID + 88, 1, 88)).toBe(false);
    expect(isGrassForegroundGid(GRASS_TILE_GID, 1, 88)).toBe(true);
  });
});

describe("isVineForegroundGid", () => {
  it("treats vines and cosmetic vine banks as vines, and grass as not vines", () => {
    expect(isVineForegroundGid(VINE_TILE_GID, 1, 88)).toBe(true);
    expect(isVineForegroundGid(VINE_TILE_GID + 88, 1, 88)).toBe(true);
    expect(isVineForegroundGid(GRASS_TILE_GID, 1, 88)).toBe(false);
    expect(isVineForegroundGid(0, 1, 88)).toBe(false);
  });
});

describe("overlay GIDs", () => {
  it("treats mushroom and stone overlay GIDs, including cosmetic banks", () => {
    expect(isMushroomOverlayGid(MUSHROOM_UP_TILE_GID, 1, 96)).toBe(true);
    expect(isMushroomOverlayGid(MUSHROOM_RIGHT_TILE_GID, 1, 96)).toBe(true);
    expect(isMushroomOverlayGid(MUSHROOM_LEFT_TILE_GID, 1, 96)).toBe(true);
    expect(isMushroomOverlayGid(MUSHROOM_UP_TILE_GID + 96, 1, 96)).toBe(true);
    expect(isMushroomOverlayGid(STONE_UP_TILE_GID, 1, 96)).toBe(false);
    expect(isStoneOverlayGid(STONE_UP_TILE_GID, 1, 96)).toBe(true);
    expect(isStoneOverlayGid(STONE_UP_TILE_GID + 96, 1, 96)).toBe(true);
    expect(isStoneOverlayGid(MUSHROOM_UP_TILE_GID, 1, 96)).toBe(false);
    expect(isStoneOverlayGid(MUSHROOM_LEFT_TILE_GID, 1, 96)).toBe(false);
  });

  it("treats outside leaf edge GIDs, including cosmetic banks", () => {
    expect(isOutsideLeafGid(OUTSIDE_LEAF_UP_TILE_GID, 1, 104)).toBe(true);
    expect(isOutsideLeafGid(OUTSIDE_LEAF_DOWN_TILE_GID, 1, 104)).toBe(true);
    expect(isOutsideLeafGid(OUTSIDE_LEAF_LEFT_TILE_GID, 1, 104)).toBe(true);
    expect(isOutsideLeafGid(OUTSIDE_LEAF_RIGHT_TILE_GID, 1, 104)).toBe(true);
    expect(isOutsideLeafGid(OUTSIDE_LEAF_UP_TILE_GID + 104, 1, 104)).toBe(true);
    expect(isOutsideLeafGid(MUSHROOM_UP_TILE_GID, 1, 104)).toBe(false);
    expect(isOutsideLeafGid(0, 1, 104)).toBe(false);
  });
});

describe("nextSpikeGid", () => {
  it("cycles clockwise through spike orientations", () => {
    expect(nextSpikeGid(SPIKE_UP_TILE_GID)).toBe(SPIKE_RIGHT_TILE_GID);
    expect(nextSpikeGid(SPIKE_RIGHT_TILE_GID)).toBe(SPIKE_DOWN_TILE_GID);
    expect(nextSpikeGid(SPIKE_DOWN_TILE_GID)).toBe(SPIKE_LEFT_TILE_GID);
    expect(nextSpikeGid(SPIKE_LEFT_TILE_GID)).toBe(SPIKE_UP_TILE_GID);
  });

  it("leaves non-spike GIDs unchanged", () => {
    expect(nextSpikeGid(0)).toBe(0);
    expect(nextSpikeGid(GROUND_TILE_GID)).toBe(GROUND_TILE_GID);
  });
});

describe("spikeGidFromOrientation", () => {
  it("maps each orientation to its Tiled GID", () => {
    expect(spikeGidFromOrientation("up")).toBe(SPIKE_UP_TILE_GID);
    expect(spikeGidFromOrientation("down")).toBe(SPIKE_DOWN_TILE_GID);
    expect(spikeGidFromOrientation("left")).toBe(SPIKE_LEFT_TILE_GID);
    expect(spikeGidFromOrientation("right")).toBe(SPIKE_RIGHT_TILE_GID);
  });
});

describe("groundPipeKindFromGid", () => {
  it("maps straights, corners, quarters, and non-pipes", () => {
    expect(groundPipeKindFromGid(GROUND_PIPE_TOP_TILE_GID)).toBe("top");
    expect(groundPipeKindFromGid(GROUND_PIPE_TOP_RIGHT_TILE_GID)).toBe(
      "topRight",
    );
    expect(groundPipeKindFromGid(GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID)).toBe(
      "topRightQuarter",
    );
    expect(
      groundPipeKindFromGid(GROUND_PIPE_TOP_RIGHT_QUARTER_AIR_TILE_GID),
    ).toBe("topRightQuarterAir");
    expect(groundPipeKindFromGid(GROUND_PIPE_RIGHT_TILE_GID)).toBe("right");
    expect(groundPipeKindFromGid(GROUND_PIPE_BOTTOM_RIGHT_TILE_GID)).toBe(
      "bottomRight",
    );
    expect(groundPipeKindFromGid(GROUND_PIPE_BOTTOM_TILE_GID)).toBe("bottom");
    expect(groundPipeKindFromGid(GROUND_PIPE_BOTTOM_LEFT_TILE_GID)).toBe(
      "bottomLeft",
    );
    expect(groundPipeKindFromGid(GROUND_PIPE_LEFT_TILE_GID)).toBe("left");
    expect(groundPipeKindFromGid(GROUND_PIPE_TOP_LEFT_TILE_GID)).toBe(
      "topLeft",
    );
    expect(groundPipeKindFromGid(GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID)).toBe(
      "topLeftQuarter",
    );
    expect(
      groundPipeKindFromGid(GROUND_PIPE_TOP_LEFT_QUARTER_AIR_TILE_GID),
    ).toBe("topLeftQuarterAir");
    expect(groundPipeKindFromGid(GROUND_TILE_GID)).toBe(null);
    expect(groundPipeKindFromGid(0)).toBe(null);
    expect(isGroundPipeTileGid(GROUND_TILE_GID)).toBe(false);
  });

  it("round-trips every kind through its GID", () => {
    for (const gid of GROUND_PIPE_TILE_GIDS) {
      const kind = groundPipeKindFromGid(gid);
      expect(kind).not.toBe(null);
      if (kind !== null) {
        expect(groundPipeGidFromKind(kind)).toBe(gid);
      }
    }
  });
});

describe("nextGroundPipeGid", () => {
  it("cycles clockwise through outer corners then ground and air quarters", () => {
    const cycle = [
      GROUND_PIPE_TOP_TILE_GID,
      GROUND_PIPE_TOP_RIGHT_TILE_GID,
      GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
      GROUND_PIPE_TOP_RIGHT_QUARTER_AIR_TILE_GID,
      GROUND_PIPE_RIGHT_TILE_GID,
      GROUND_PIPE_BOTTOM_RIGHT_TILE_GID,
      GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID,
      GROUND_PIPE_BOTTOM_RIGHT_QUARTER_AIR_TILE_GID,
      GROUND_PIPE_BOTTOM_TILE_GID,
      GROUND_PIPE_BOTTOM_LEFT_TILE_GID,
      GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID,
      GROUND_PIPE_BOTTOM_LEFT_QUARTER_AIR_TILE_GID,
      GROUND_PIPE_LEFT_TILE_GID,
      GROUND_PIPE_TOP_LEFT_TILE_GID,
      GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID,
      GROUND_PIPE_TOP_LEFT_QUARTER_AIR_TILE_GID,
    ];
    for (const [index, gid] of cycle.entries()) {
      const next = cycle[(index + 1) % cycle.length];
      expect(next).toBeDefined();
      expect(nextGroundPipeGid(gid)).toBe(next);
    }
  });

  it("leaves non-pipe GIDs unchanged", () => {
    expect(nextGroundPipeGid(0)).toBe(0);
    expect(nextGroundPipeGid(GROUND_TILE_GID)).toBe(GROUND_TILE_GID);
  });
});
