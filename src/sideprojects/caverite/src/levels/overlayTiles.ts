import {
  applyCosmeticTileVariants,
  tileHash,
  type CosmeticTileVariants,
} from "@/levels/tileVariants";
import {
  GROUND_TILE_GID,
  MUSHROOM_LEFT_TILE_GID,
  MUSHROOM_RIGHT_TILE_GID,
  MUSHROOM_UP_TILE_GID,
  STONE_UP_TILE_GID,
} from "@/levels/tiles";

/** Ten equal slots: one mushroom, one stone, eight empty. */
export const OVERLAY_SLOT_COUNT = 10;
export const OVERLAY_MUSHROOM_SLOT = 0;
export const OVERLAY_STONE_SLOT = 1;

/** Growth direction away from the supporting ground face. */
export type OverlayDirection = "up" | "right" | "left";

export interface OverlayMounts {
  readonly mushroom: readonly OverlayDirection[];
  readonly stone: readonly OverlayDirection[];
}

export interface OverlayTilesOptions {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly seed: number;
}

type LevelOverlayInput = {
  readonly tileLayer: {
    readonly data: readonly number[];
    readonly width: number;
    readonly height: number;
  };
  readonly tileset: { readonly firstGid: number };
};

const MUSHROOM_GID_BY_DIRECTION: Readonly<Record<OverlayDirection, number>> = {
  up: MUSHROOM_UP_TILE_GID,
  right: MUSHROOM_RIGHT_TILE_GID,
  left: MUSHROOM_LEFT_TILE_GID,
};

function tileAt(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  if (x < 0 || x >= width || y < 0 || y >= height) {
    return 0;
  }

  return data[y * width + x] ?? 0;
}

function isAirGid(gid: number): boolean {
  return gid === 0;
}

function isGroundGid(gid: number): boolean {
  return gid === GROUND_TILE_GID;
}

function pickDirectionGid(
  hash: number,
  directions: readonly OverlayDirection[],
  gids: Readonly<Record<OverlayDirection, number>>,
): number {
  if (directions.length === 0) {
    return 0;
  }

  const direction = directions[(hash >>> 8) % directions.length];
  if (direction === undefined) {
    return 0;
  }
  return gids[direction];
}

/**
 * Floor and wall mounts only. Stones need ground below; mushrooms also accept
 * a wall. Ground above is never a mount.
 */
export function overlayMountsForNeighbors(
  below: number,
  left: number,
  right: number,
): OverlayMounts {
  const mushroom: OverlayDirection[] = [];
  const stone: OverlayDirection[] = [];
  if (isGroundGid(below)) {
    mushroom.push("up");
    stone.push("up");
  }
  if (isGroundGid(left)) {
    mushroom.push("right");
  }
  if (isGroundGid(right)) {
    mushroom.push("left");
  }
  return { mushroom, stone };
}

/**
 * Picks mushroom (10%), stone (10%), or none (80%), then one overlay
 * direction valid for that decoration. A chosen kind with no mount is empty.
 */
export function pickOverlayGid(
  x: number,
  y: number,
  seed: number,
  mounts: OverlayMounts,
): number {
  if (mounts.mushroom.length === 0 && mounts.stone.length === 0) {
    return 0;
  }

  const hash = tileHash(x, y, seed);
  const slot = hash % OVERLAY_SLOT_COUNT;
  if (slot === OVERLAY_MUSHROOM_SLOT) {
    return pickDirectionGid(hash, mounts.mushroom, MUSHROOM_GID_BY_DIRECTION);
  }
  if (slot === OVERLAY_STONE_SLOT) {
    return mounts.stone.length > 0 ? STONE_UP_TILE_GID : 0;
  }
  return 0;
}

/**
 * Fills empty cells with mushrooms or stones from neighboring ground.
 *
 * Mushrooms: empty cell with ground below or to either side. Stones: empty
 * cell with ground below. Ice, scaffolding, ground pipe, tree trunk, tree leaves,
 * crumble, spikes, and signs do not attach decorations. Unlike grass and vines, the
 * opposite neighbor need not
 * be empty, so a one-tile gap can still take a floor overlay. Occupied cells
 * are skipped. Gameplay data is not modified. Placement is stable for a given
 * seed.
 */
export function resolveOverlayTiles(
  options: OverlayTilesOptions,
): readonly number[] {
  const { data, width, height, seed } = options;
  return data.map((gid, index) => {
    if (!isAirGid(gid)) {
      return 0;
    }

    const x = index % width;
    const y = Math.floor(index / width);
    return pickOverlayGid(
      x,
      y,
      seed,
      overlayMountsForNeighbors(
        tileAt(data, width, height, x, y + 1),
        tileAt(data, width, height, x - 1, y),
        tileAt(data, width, height, x + 1, y),
      ),
    );
  });
}

export function resolveLevelOverlayTiles(
  level: Pick<LevelOverlayInput, "tileLayer" | "tileset">,
  variants: CosmeticTileVariants,
  seed: number,
): readonly number[] {
  return applyCosmeticTileVariants({
    data: resolveOverlayTiles({
      data: level.tileLayer.data,
      width: level.tileLayer.width,
      height: level.tileLayer.height,
      seed,
    }),
    width: level.tileLayer.width,
    firstGid: level.tileset.firstGid,
    variants,
    seed,
  });
}
