/** Tileset local IDs are 0-based; GIDs below assume tileset firstgid === 1 (true for all current maps). */
export const GROUND_TILE_GID = 1;
export const SIGN_TILE_GID = 2;
export const SPIKE_TILE_GID = 3;
export const SPIKE_UP_TILE_GID = SPIKE_TILE_GID;
export const SPIKE_DOWN_TILE_GID = 4;
export const SPIKE_LEFT_TILE_GID = 5;
export const SPIKE_RIGHT_TILE_GID = 6;
/** A single designer tile; contact direction determines its movement behavior. */
export const ICE_BLOCK_TILE_GID = 7;
/** Adjacent tiles are grouped into one Celeste-style crumble platform. */
export const CRUMBLE_BLOCK_TILE_GID = 8;
/** Visually open metal lattice with the same collision behavior as ground. */
export const SCAFFOLDING_TILE_GID = 9;
/** Brown bark; same collision behavior as ground. */
export const TREE_TRUNK_TILE_GID = 10;
/** Green canopy; enterable occupancy, not a solid. */
export const TREE_LEAVES_TILE_GID = 11;
/**
 * Ground pipe straights: full ground solids with a 6px metal pipe strip on
 * one edge and 10px of ground beside it. Paint horizontal runs with top /
 * bottom and vertical runs with left / right.
 */
export const GROUND_PIPE_TOP_TILE_GID = 12;
export const GROUND_PIPE_BOTTOM_TILE_GID = 13;
export const GROUND_PIPE_LEFT_TILE_GID = 14;
export const GROUND_PIPE_RIGHT_TILE_GID = 15;
/** Ground pipe corner: 6px pipe on the top and left edges (10x10 ground). */
export const GROUND_PIPE_TOP_LEFT_TILE_GID = 16;
/** Ground pipe corner: 6px pipe on the top and right edges. */
export const GROUND_PIPE_TOP_RIGHT_TILE_GID = 22;
/** Ground pipe corner: 6px pipe on the bottom and left edges. */
export const GROUND_PIPE_BOTTOM_LEFT_TILE_GID = 23;
/** Ground pipe corner: 6px pipe on the bottom and right edges. */
export const GROUND_PIPE_BOTTOM_RIGHT_TILE_GID = 24;
/**
 * Quarter corners live on atlas row 12 (after runtime overlay 89–92) so they
 * do not collide with autotiles 25–88. Each is a 6×6 pipe in one corner.
 */
export const GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID = 97;
export const GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID = 98;
export const GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID = 99;
export const GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID = 100;
export const GROUND_PIPE_TOP_LEFT_QUARTER_AIR_TILE_GID = 101;
export const GROUND_PIPE_TOP_RIGHT_QUARTER_AIR_TILE_GID = 102;
export const GROUND_PIPE_BOTTOM_RIGHT_QUARTER_AIR_TILE_GID = 103;
export const GROUND_PIPE_BOTTOM_LEFT_QUARTER_AIR_TILE_GID = 104;
/** Palette default; horizontal pipe along the top edge. */
export const GROUND_PIPE_TILE_GID = GROUND_PIPE_TOP_TILE_GID;
export const GROUND_PIPE_TILE_GIDS: readonly number[] = [
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_PIPE_BOTTOM_TILE_GID,
  GROUND_PIPE_LEFT_TILE_GID,
  GROUND_PIPE_RIGHT_TILE_GID,
  GROUND_PIPE_TOP_LEFT_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_TILE_GID,
  GROUND_PIPE_BOTTOM_LEFT_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_TILE_GID,
  GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID,
  GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_LEFT_QUARTER_AIR_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_QUARTER_AIR_TILE_GID,
  GROUND_PIPE_BOTTOM_RIGHT_QUARTER_AIR_TILE_GID,
  GROUND_PIPE_BOTTOM_LEFT_QUARTER_AIR_TILE_GID,
];
/**
 * Runtime full-width grass (atlas cell 16). Used when the supporting ground
 * tile has standable neighbors on both sides. Foreground only; not stored.
 */
export const GRASS_TILE_GID = 17;
/**
 * Runtime hanging vine (atlas cell 17). Placed on a separate foreground layer;
 * not an editor tile and not stored in map JSON.
 */
export const VINE_TILE_GID = 18;
/**
 * Runtime grass with the left 3px cleared (atlas cell 18). Supporting ground
 * has a standable neighbor on the right only.
 */
export const GRASS_LEFT_TRUNCATED_TILE_GID = 19;
/**
 * Runtime grass with the right 3px cleared (atlas cell 19). Supporting ground
 * has a standable neighbor on the left only.
 */
export const GRASS_RIGHT_TRUNCATED_TILE_GID = 20;
/**
 * Runtime narrow grass (atlas cell 20). Supporting ground is isolated on both
 * sides, including at map edges.
 */
export const GRASS_NARROW_TILE_GID = 21;
export const GRASS_TILE_GIDS: readonly number[] = [
  GRASS_TILE_GID,
  GRASS_LEFT_TRUNCATED_TILE_GID,
  GRASS_RIGHT_TRUNCATED_TILE_GID,
  GRASS_NARROW_TILE_GID,
];
/**
 * Runtime mushroom sitting on the floor (atlas cell 88). Overlay only; not
 * stored. Wall siblings occupy the next two cells.
 */
export const MUSHROOM_UP_TILE_GID = 89;
export const MUSHROOM_RIGHT_TILE_GID = 90;
export const MUSHROOM_LEFT_TILE_GID = 91;
export const MUSHROOM_TILE_GIDS: readonly number[] = [
  MUSHROOM_UP_TILE_GID,
  MUSHROOM_RIGHT_TILE_GID,
  MUSHROOM_LEFT_TILE_GID,
];
/**
 * Runtime stone sitting on the floor (atlas cell 91). Overlay only; not
 * stored. Stones have no wall or ceiling siblings.
 */
export const STONE_UP_TILE_GID = 92;
export const STONE_TILE_GIDS: readonly number[] = [STONE_UP_TILE_GID];
/**
 * Runtime outside leaf edges (atlas cells 92–95, row 11 after the overlay
 * mushroom/stone cells). Each sits in the cell on one side of a tree-leaf
 * tile with its fringe anchored at the edge touching the leaf:
 * up lives above a leaf, down below it, left to its left, right to its
 * right. Foreground only; not stored. Directions stack: a cell adjoining
 * several leaves takes one edge tile per direction on separate layers.
 */
export const OUTSIDE_LEAF_UP_TILE_GID = 93;
export const OUTSIDE_LEAF_DOWN_TILE_GID = 94;
export const OUTSIDE_LEAF_LEFT_TILE_GID = 95;
export const OUTSIDE_LEAF_RIGHT_TILE_GID = 96;
export const OUTSIDE_LEAF_TILE_GIDS: readonly number[] = [
  OUTSIDE_LEAF_UP_TILE_GID,
  OUTSIDE_LEAF_DOWN_TILE_GID,
  OUTSIDE_LEAF_LEFT_TILE_GID,
  OUTSIDE_LEAF_RIGHT_TILE_GID,
];
/** Local IDs matching {@link GRASS_TILE_GIDS} when the tileset firstgid is 1. */
const GRASS_LOCAL_IDS: ReadonlySet<number> = new Set(
  GRASS_TILE_GIDS.map((gid) => gid - 1),
);
/** Local ID matching {@link VINE_TILE_GID} when the tileset firstgid is 1. */
const VINE_LOCAL_ID = VINE_TILE_GID - 1;
const MUSHROOM_LOCAL_IDS: ReadonlySet<number> = new Set(
  MUSHROOM_TILE_GIDS.map((gid) => gid - 1),
);
const STONE_LOCAL_IDS: ReadonlySet<number> = new Set(
  STONE_TILE_GIDS.map((gid) => gid - 1),
);
const OUTSIDE_LEAF_LOCAL_IDS: ReadonlySet<number> = new Set(
  OUTSIDE_LEAF_TILE_GIDS.map((gid) => gid - 1),
);

export const SOLID_TILE_GIDS: readonly number[] = [
  GROUND_TILE_GID,
  SCAFFOLDING_TILE_GID,
  TREE_TRUNK_TILE_GID,
  ...GROUND_PIPE_TILE_GIDS,
];
export const DEFAULT_SIGN_TEXT = "Jump: C  ·  Dash: X  ·  Climb: Z";

export type SpikeOrientation = "up" | "down" | "left" | "right";

/** Depth of the deadly hitbox along the spike tip axis. */
export const SPIKE_HITBOX_HEIGHT = 4;
export const SPIKE_HITBOX_INSET = 2;

const SPIKE_ORIENTATION_BY_GID: Readonly<Record<number, SpikeOrientation>> = {
  [SPIKE_UP_TILE_GID]: "up",
  [SPIKE_DOWN_TILE_GID]: "down",
  [SPIKE_LEFT_TILE_GID]: "left",
  [SPIKE_RIGHT_TILE_GID]: "right",
};

const SPIKE_GID_BY_ORIENTATION: Readonly<Record<SpikeOrientation, number>> = {
  up: SPIKE_UP_TILE_GID,
  down: SPIKE_DOWN_TILE_GID,
  left: SPIKE_LEFT_TILE_GID,
  right: SPIKE_RIGHT_TILE_GID,
};

/** Clockwise from tips-up: floor → right wall → ceiling → left wall. */
const SPIKE_ORIENTATION_CYCLE: readonly SpikeOrientation[] = [
  "up",
  "right",
  "down",
  "left",
];

export function isSolidTileGid(gid: number): boolean {
  return SOLID_TILE_GIDS.includes(gid) || isIceBlockTileGid(gid);
}

export function isIceBlockTileGid(gid: number): boolean {
  return gid === ICE_BLOCK_TILE_GID;
}

export function isCrumbleBlockTileGid(gid: number): boolean {
  return gid === CRUMBLE_BLOCK_TILE_GID;
}

export function isTreeLeavesTileGid(gid: number): boolean {
  return gid === TREE_LEAVES_TILE_GID;
}

/** Ground, scaffolding, tree trunk, ice, crumble, and ground pipe — tiles the player can stand on. */
export function isStandableTileGid(gid: number): boolean {
  return isSolidTileGid(gid) || isCrumbleBlockTileGid(gid);
}

/** True for every ground-pipe solid (straights, outer corners, and quarters). */
export function isGroundPipeTileGid(gid: number): boolean {
  return groundPipeKindFromGid(gid) !== null;
}

export function isGrassTileGid(gid: number): boolean {
  return GRASS_TILE_GIDS.includes(gid);
}

/** True for grass, including cosmetic atlas banks. Vines are not grass. */
export function isGrassForegroundGid(
  gid: number,
  firstGid: number,
  baseTileCount: number,
): boolean {
  if (gid < firstGid || baseTileCount <= 0) {
    return false;
  }
  return GRASS_LOCAL_IDS.has((gid - firstGid) % baseTileCount);
}

/** True for hanging vines, including cosmetic atlas banks. */
export function isVineForegroundGid(
  gid: number,
  firstGid: number,
  baseTileCount: number,
): boolean {
  if (gid < firstGid || baseTileCount <= 0) {
    return false;
  }
  return (gid - firstGid) % baseTileCount === VINE_LOCAL_ID;
}

/** True for overlay mushrooms, including cosmetic atlas banks. */
export function isMushroomOverlayGid(
  gid: number,
  firstGid: number,
  baseTileCount: number,
): boolean {
  if (gid < firstGid || baseTileCount <= 0) {
    return false;
  }
  return MUSHROOM_LOCAL_IDS.has((gid - firstGid) % baseTileCount);
}

/** True for overlay stones, including cosmetic atlas banks. */
export function isStoneOverlayGid(
  gid: number,
  firstGid: number,
  baseTileCount: number,
): boolean {
  if (gid < firstGid || baseTileCount <= 0) {
    return false;
  }
  return STONE_LOCAL_IDS.has((gid - firstGid) % baseTileCount);
}

/** True for outside leaf edges, including cosmetic atlas banks. */
export function isOutsideLeafGid(
  gid: number,
  firstGid: number,
  baseTileCount: number,
): boolean {
  if (gid < firstGid || baseTileCount <= 0) {
    return false;
  }
  return OUTSIDE_LEAF_LOCAL_IDS.has((gid - firstGid) % baseTileCount);
}

export function isSignTileGid(gid: number): boolean {
  return gid === SIGN_TILE_GID;
}

export function isSpikeTileGid(gid: number): boolean {
  return spikeOrientationFromGid(gid) !== null;
}

export function spikeOrientationFromGid(gid: number): SpikeOrientation | null {
  return SPIKE_ORIENTATION_BY_GID[gid] ?? null;
}

export function spikeGidFromOrientation(orientation: SpikeOrientation): number {
  return SPIKE_GID_BY_ORIENTATION[orientation];
}

export function nextSpikeGid(gid: number): number {
  const orientation = spikeOrientationFromGid(gid);
  if (orientation === null) {
    return gid;
  }

  const index = SPIKE_ORIENTATION_CYCLE.indexOf(orientation);
  const next = SPIKE_ORIENTATION_CYCLE[(index + 1) % SPIKE_ORIENTATION_CYCLE.length];
  if (next === undefined) {
    return gid;
  }
  return spikeGidFromOrientation(next);
}

/**
 * Which edge(s) carry the 6px pipe. Straights cover one edge; outer corners
 * cover two adjacent edges; quarter corners put a 6×6 pipe in one corner,
 * with the rest of the tile either ground or air.
 */
export type GroundPipeKind =
  | "top"
  | "topRight"
  | "topRightQuarter"
  | "topRightQuarterAir"
  | "right"
  | "bottomRight"
  | "bottomRightQuarter"
  | "bottomRightQuarterAir"
  | "bottom"
  | "bottomLeft"
  | "bottomLeftQuarter"
  | "bottomLeftQuarterAir"
  | "left"
  | "topLeft"
  | "topLeftQuarter"
  | "topLeftQuarterAir";

const GROUND_PIPE_KIND_BY_GID: Readonly<Record<number, GroundPipeKind>> = {
  [GROUND_PIPE_TOP_TILE_GID]: "top",
  [GROUND_PIPE_TOP_RIGHT_TILE_GID]: "topRight",
  [GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID]: "topRightQuarter",
  [GROUND_PIPE_TOP_RIGHT_QUARTER_AIR_TILE_GID]: "topRightQuarterAir",
  [GROUND_PIPE_RIGHT_TILE_GID]: "right",
  [GROUND_PIPE_BOTTOM_RIGHT_TILE_GID]: "bottomRight",
  [GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID]: "bottomRightQuarter",
  [GROUND_PIPE_BOTTOM_RIGHT_QUARTER_AIR_TILE_GID]: "bottomRightQuarterAir",
  [GROUND_PIPE_BOTTOM_TILE_GID]: "bottom",
  [GROUND_PIPE_BOTTOM_LEFT_TILE_GID]: "bottomLeft",
  [GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID]: "bottomLeftQuarter",
  [GROUND_PIPE_BOTTOM_LEFT_QUARTER_AIR_TILE_GID]: "bottomLeftQuarterAir",
  [GROUND_PIPE_LEFT_TILE_GID]: "left",
  [GROUND_PIPE_TOP_LEFT_TILE_GID]: "topLeft",
  [GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID]: "topLeftQuarter",
  [GROUND_PIPE_TOP_LEFT_QUARTER_AIR_TILE_GID]: "topLeftQuarterAir",
};

const GROUND_PIPE_GID_BY_KIND: Readonly<Record<GroundPipeKind, number>> = {
  top: GROUND_PIPE_TOP_TILE_GID,
  topRight: GROUND_PIPE_TOP_RIGHT_TILE_GID,
  topRightQuarter: GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
  topRightQuarterAir: GROUND_PIPE_TOP_RIGHT_QUARTER_AIR_TILE_GID,
  right: GROUND_PIPE_RIGHT_TILE_GID,
  bottomRight: GROUND_PIPE_BOTTOM_RIGHT_TILE_GID,
  bottomRightQuarter: GROUND_PIPE_BOTTOM_RIGHT_QUARTER_TILE_GID,
  bottomRightQuarterAir: GROUND_PIPE_BOTTOM_RIGHT_QUARTER_AIR_TILE_GID,
  bottom: GROUND_PIPE_BOTTOM_TILE_GID,
  bottomLeft: GROUND_PIPE_BOTTOM_LEFT_TILE_GID,
  bottomLeftQuarter: GROUND_PIPE_BOTTOM_LEFT_QUARTER_TILE_GID,
  bottomLeftQuarterAir: GROUND_PIPE_BOTTOM_LEFT_QUARTER_AIR_TILE_GID,
  left: GROUND_PIPE_LEFT_TILE_GID,
  topLeft: GROUND_PIPE_TOP_LEFT_TILE_GID,
  topLeftQuarter: GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID,
  topLeftQuarterAir: GROUND_PIPE_TOP_LEFT_QUARTER_AIR_TILE_GID,
};

/** Clockwise: straight, outer corner, ground quarter, air quarter. */
const GROUND_PIPE_KIND_CYCLE: readonly GroundPipeKind[] = [
  "top",
  "topRight",
  "topRightQuarter",
  "topRightQuarterAir",
  "right",
  "bottomRight",
  "bottomRightQuarter",
  "bottomRightQuarterAir",
  "bottom",
  "bottomLeft",
  "bottomLeftQuarter",
  "bottomLeftQuarterAir",
  "left",
  "topLeft",
  "topLeftQuarter",
  "topLeftQuarterAir",
];

export function groundPipeKindFromGid(gid: number): GroundPipeKind | null {
  return GROUND_PIPE_KIND_BY_GID[gid] ?? null;
}

export function groundPipeGidFromKind(kind: GroundPipeKind): number {
  return GROUND_PIPE_GID_BY_KIND[kind];
}

export function nextGroundPipeGid(gid: number): number {
  const kind = groundPipeKindFromGid(gid);
  if (kind === null) {
    return gid;
  }

  const index = GROUND_PIPE_KIND_CYCLE.indexOf(kind);
  const next =
    GROUND_PIPE_KIND_CYCLE[(index + 1) % GROUND_PIPE_KIND_CYCLE.length];
  if (next === undefined) {
    return gid;
  }
  return groundPipeGidFromKind(next);
}
