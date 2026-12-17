import {
  applyCosmeticTileVariants,
  type CosmeticTileVariants,
} from "@/levels/tileVariants";
import {
  GRASS_LEFT_TRUNCATED_TILE_GID,
  GRASS_NARROW_TILE_GID,
  GRASS_RIGHT_TRUNCATED_TILE_GID,
  GRASS_TILE_GID,
  GROUND_TILE_GID,
  VINE_TILE_GID,
  isStandableTileGid,
} from "@/levels/tiles";

export interface ForegroundTilesOptions {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
}

type LevelForegroundInput = {
  readonly tileLayer: ForegroundTilesOptions;
  readonly tileset: { readonly firstGid: number };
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

/**
 * Picks a grass tuft from the tiles to the left and right of the supporting
 * ground cell. Standable neighbors (ground, ice, scaffolding, tree trunk,
 * crumble, ground pipe) keep that side full-width; empty cells, spikes, signs,
 * tree leaves, and map edges truncate.
 */
function grassGidForBelowNeighbors(belowLeft: number, belowRight: number): number {
  const left = isStandableTileGid(belowLeft);
  const right = isStandableTileGid(belowRight);
  if (left && right) {
    return GRASS_TILE_GID;
  }
  if (!left && right) {
    return GRASS_LEFT_TRUNCATED_TILE_GID;
  }
  if (left && !right) {
    return GRASS_RIGHT_TRUNCATED_TILE_GID;
  }
  return GRASS_NARROW_TILE_GID;
}

/**
 * Fills empty cells with grass or vines from neighboring ground.
 *
 * Grass: empty cell, ground directly below, empty cell (or map edge) above.
 * The tuft is full-width, left-truncated, right-truncated, or narrow from the
 * standable tiles at bottom-left and bottom-right.
 * Vine: empty cell, ground directly above, empty cell (or map edge) below.
 * Ice, scaffolding, ground pipe, tree trunk, tree leaves, crumble, spikes, and
 * signs do not attach foliage.
 * Out-of-bounds neighbors count as air. Gameplay data is not modified.
 */
export function resolveForegroundTiles(
  options: ForegroundTilesOptions,
): readonly number[] {
  const { data, width, height } = options;
  return data.map((gid, index) => {
    if (!isAirGid(gid)) {
      return 0;
    }

    const x = index % width;
    const y = Math.floor(index / width);
    const above = tileAt(data, width, height, x, y - 1);
    const below = tileAt(data, width, height, x, y + 1);

    if (isGroundGid(below) && isAirGid(above)) {
      return grassGidForBelowNeighbors(
        tileAt(data, width, height, x - 1, y + 1),
        tileAt(data, width, height, x + 1, y + 1),
      );
    }
    if (isGroundGid(above) && isAirGid(below)) {
      return VINE_TILE_GID;
    }
    return 0;
  });
}

export function resolveLevelForegroundTiles(
  level: Pick<LevelForegroundInput, "tileLayer" | "tileset">,
  variants: CosmeticTileVariants,
  seed: number,
): readonly number[] {
  return applyCosmeticTileVariants({
    data: resolveForegroundTiles({
      data: level.tileLayer.data,
      width: level.tileLayer.width,
      height: level.tileLayer.height,
    }),
    width: level.tileLayer.width,
    firstGid: level.tileset.firstGid,
    variants,
    seed,
  });
}
