import {
  applyCosmeticTileVariants,
  type CosmeticTileVariants,
} from "@/levels/tileVariants";
import {
  OUTSIDE_LEAF_DOWN_TILE_GID,
  OUTSIDE_LEAF_LEFT_TILE_GID,
  OUTSIDE_LEAF_RIGHT_TILE_GID,
  OUTSIDE_LEAF_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
  isStandableTileGid,
} from "@/levels/tiles";

/** Side of a tree-leaf tile the outside edge sits on. */
export type OutsideLeafDirection = "up" | "down" | "left" | "right";

export const OUTSIDE_LEAF_DIRECTIONS: readonly OutsideLeafDirection[] = [
  "up",
  "down",
  "left",
  "right",
];

/** One tile array per direction; a cell adjoining several leaves takes one edge per direction. */
export interface OutsideLeafTiles {
  readonly up: readonly number[];
  readonly down: readonly number[];
  readonly left: readonly number[];
  readonly right: readonly number[];
}

export interface OutsideLeafTilesOptions {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
}

type LevelOutsideLeafInput = {
  readonly tileLayer: OutsideLeafTilesOptions;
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

function isLeafGid(gid: number): boolean {
  return gid === TREE_LEAVES_TILE_GID;
}

/**
 * Fills the cells around tree leaves with canopy edge tiles.
 *
 * Every air or tree-trunk cell adjoining a leaf takes an edge tile on each
 * adjoining side: the cell above a leaf takes the up edge, below takes down,
 * left takes left, right takes right. Solid (standable) cells other than the
 * tree trunk — ground, scaffolding, pipes, ice, crumble, and so on — take no
 * edge, so the fringe never draws over solid blocks. Leaf cells themselves
 * stay empty, and out-of-bounds neighbors place nothing.
 * A cell surrounded by leaves (a hole in the canopy) takes all four edges,
 * one per direction layer. Gameplay data is not modified.
 */
export function resolveOutsideLeafTiles(
  options: OutsideLeafTilesOptions,
): OutsideLeafTiles {
  const { data, width, height } = options;
  const up: number[] = new Array<number>(data.length).fill(0);
  const down: number[] = new Array<number>(data.length).fill(0);
  const left: number[] = new Array<number>(data.length).fill(0);
  const right: number[] = new Array<number>(data.length).fill(0);

  for (let index = 0; index < data.length; index += 1) {
    const gid = data[index] ?? 0;
    if (isLeafGid(gid)) {
      continue;
    }
    // Edges never draw over solids — only air (and other non-standables)
    // plus the tree trunk count as outside.
    if (gid !== TREE_TRUNK_TILE_GID && isStandableTileGid(gid)) {
      continue;
    }

    const x = index % width;
    const y = Math.floor(index / width);
    if (isLeafGid(tileAt(data, width, height, x, y + 1))) {
      up[index] = OUTSIDE_LEAF_UP_TILE_GID;
    }
    if (isLeafGid(tileAt(data, width, height, x, y - 1))) {
      down[index] = OUTSIDE_LEAF_DOWN_TILE_GID;
    }
    if (isLeafGid(tileAt(data, width, height, x + 1, y))) {
      left[index] = OUTSIDE_LEAF_LEFT_TILE_GID;
    }
    if (isLeafGid(tileAt(data, width, height, x - 1, y))) {
      right[index] = OUTSIDE_LEAF_RIGHT_TILE_GID;
    }
  }

  return { up, down, left, right };
}

export function resolveLevelOutsideLeafTiles(
  level: Pick<LevelOutsideLeafInput, "tileLayer" | "tileset">,
  variants: CosmeticTileVariants,
  seed: number,
): OutsideLeafTiles {
  const resolved = resolveOutsideLeafTiles({
    data: level.tileLayer.data,
    width: level.tileLayer.width,
    height: level.tileLayer.height,
  });
  const apply = (data: readonly number[]): readonly number[] =>
    applyCosmeticTileVariants({
      data,
      width: level.tileLayer.width,
      firstGid: level.tileset.firstGid,
      variants,
      seed,
    });
  return {
    up: apply(resolved.up),
    down: apply(resolved.down),
    left: apply(resolved.left),
    right: apply(resolved.right),
  };
}
