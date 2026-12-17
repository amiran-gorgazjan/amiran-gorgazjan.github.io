import {
  CRUMBLE_BLOCK_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  isGroundPipeTileGid,
  SCAFFOLDING_TILE_GID,
} from "@/levels/tiles";

const AUTOTILE_COLUMNS = 4;

const NORTH_BIT = 1;
const EAST_BIT = 2;
const SOUTH_BIT = 4;
const WEST_BIT = 8;

interface AutotileMaterial {
  readonly editorGid: number;
  readonly startColumn: number;
  readonly startRow: number;
}

const AUTOTILE_MATERIALS: readonly AutotileMaterial[] = [
  { editorGid: GROUND_TILE_GID, startColumn: 0, startRow: 3 },
  { editorGid: ICE_BLOCK_TILE_GID, startColumn: 4, startRow: 3 },
  { editorGid: CRUMBLE_BLOCK_TILE_GID, startColumn: 0, startRow: 7 },
  { editorGid: SCAFFOLDING_TILE_GID, startColumn: 4, startRow: 7 },
];

export interface TerrainAutotileOptions {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly firstGid: number;
  readonly tilesetColumns: number;
  /** When true, neighbors outside the grid count as terrain (cave backdrop). */
  readonly outOfBoundsIsTerrain?: boolean;
}

function isTerrainTileGid(gid: number): boolean {
  return (
    AUTOTILE_MATERIALS.some((material) => material.editorGid === gid) ||
    isGroundPipeTileGid(gid)
  );
}

function neighborIsTerrain(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
  outOfBoundsIsTerrain: boolean,
): boolean {
  if (x < 0 || x >= width || y < 0 || y >= height) {
    return outOfBoundsIsTerrain;
  }
  return isTerrainTileGid(data[y * width + x] ?? 0);
}

export function terrainNeighborMask(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
  outOfBoundsIsTerrain = false,
): number {
  let mask = 0;
  if (neighborIsTerrain(data, width, height, x, y - 1, outOfBoundsIsTerrain)) {
    mask |= NORTH_BIT;
  }
  if (neighborIsTerrain(data, width, height, x + 1, y, outOfBoundsIsTerrain)) {
    mask |= EAST_BIT;
  }
  if (neighborIsTerrain(data, width, height, x, y + 1, outOfBoundsIsTerrain)) {
    mask |= SOUTH_BIT;
  }
  if (neighborIsTerrain(data, width, height, x - 1, y, outOfBoundsIsTerrain)) {
    mask |= WEST_BIT;
  }
  return mask;
}

function variantGid(
  material: AutotileMaterial,
  mask: number,
  firstGid: number,
  tilesetColumns: number,
): number {
  const row = material.startRow + Math.floor(mask / AUTOTILE_COLUMNS);
  const column = material.startColumn + (mask % AUTOTILE_COLUMNS);
  return firstGid + row * tilesetColumns + column;
}

/**
 * Replaces each terrain material's editor tile with a four-neighbor runtime variant.
 *
 * Ground, ice, crumble, and scaffolding tiles suppress one another's shared
 * edges while each keeps its own material. Ground pipes count as terrain for
 * their neighbors so adjacent ground blends into them, but pipes keep their
 * fixed pipe visuals. Only the returned rendering data is changed; gameplay
 * keeps using the original editor GIDs.
 */
export function resolveTerrainAutotiles(options: TerrainAutotileOptions): readonly number[] {
  const { data, width, height, firstGid, tilesetColumns } = options;
  const outOfBoundsIsTerrain = options.outOfBoundsIsTerrain === true;
  return data.map((gid, index) => {
    const material = AUTOTILE_MATERIALS.find((candidate) => candidate.editorGid === gid);
    if (material === undefined) {
      return gid;
    }

    const x = index % width;
    const y = Math.floor(index / width);
    const mask = terrainNeighborMask(
      data,
      width,
      height,
      x,
      y,
      outOfBoundsIsTerrain,
    );
    return variantGid(material, mask, firstGid, tilesetColumns);
  });
}

export function resolveLevelAutotiles(level: {
  readonly tileLayer: {
    readonly data: readonly number[];
    readonly width: number;
    readonly height: number;
  };
  readonly tileset: { readonly firstGid: number; readonly columns: number };
}): readonly number[] {
  return resolveTerrainAutotiles({
    data: level.tileLayer.data,
    width: level.tileLayer.width,
    height: level.tileLayer.height,
    firstGid: level.tileset.firstGid,
    tilesetColumns: level.tileset.columns,
  });
}
