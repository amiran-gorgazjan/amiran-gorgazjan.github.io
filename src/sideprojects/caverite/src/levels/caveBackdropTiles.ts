import { resolveTerrainAutotiles } from "@/levels/autotileGround";
import {
  applyCosmeticTileVariants,
  tileHash,
  type CosmeticTileVariants,
} from "@/levels/tileVariants";
import {
  CRUMBLE_BLOCK_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  isGroundPipeTileGid,
  SCAFFOLDING_TILE_GID,
} from "@/levels/tiles";

/** Halo distance from cave seeds. Padding is at least this so growth can leave the map. */
export const CAVE_BACKDROP_MAX_DISTANCE = 4;
/** Extra tiles around the map so the mountain continues off-screen for later parallax. */
export const CAVE_BACKDROP_PADDING_TILES = 16;
/** One- and two-tile air gaps between seeds stay empty. */
export const CAVE_BACKDROP_PRESERVED_GAP = 2;

const INF_DISTANCE = 0xffff;
const NORTH_EAST_SOUTH_WEST: readonly (readonly [number, number])[] = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0],
];

export type CaveBackdropGrowthDir = "up" | "down" | "side";

/** Sideways column matches 75/50/25; up is one step higher, down one step lower. */
export const CAVE_BACKDROP_CHANCE: Readonly<
  Record<number, Readonly<Record<CaveBackdropGrowthDir, number>>>
> = {
  1: { up: 100, side: 100, down: 100 },
  2: { up: 100, side: 75, down: 50 },
  3: { up: 75, side: 50, down: 25 },
  4: { up: 50, side: 25, down: 12 },
};

export interface CaveBackdropOccupancyOptions {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly seed: number;
  readonly padding?: number;
}

type LevelCaveBackdropInput = {
  readonly tileLayer: {
    readonly data: readonly number[];
    readonly width: number;
    readonly height: number;
  };
  readonly tileset: { readonly firstGid: number; readonly columns: number };
};

export function caveBackdropPaddedWidth(mapWidth: number, padding: number): number {
  return mapWidth + 2 * padding;
}

export function caveBackdropPaddedHeight(mapHeight: number, padding: number): number {
  return mapHeight + 2 * padding;
}

export function caveBackdropIndex(
  mapX: number,
  mapY: number,
  mapWidth: number,
  padding: number,
): number {
  return (
    (mapY + padding) * caveBackdropPaddedWidth(mapWidth, padding) + (mapX + padding)
  );
}

function seedMaterial(gid: number): number {
  if (gid === GROUND_TILE_GID || gid === ICE_BLOCK_TILE_GID) {
    return gid;
  }
  if (gid === CRUMBLE_BLOCK_TILE_GID || isGroundPipeTileGid(gid)) {
    return GROUND_TILE_GID;
  }
  return 0;
}

function isPlayable(mapX: number, mapY: number, mapW: number, mapH: number): boolean {
  return mapX >= 0 && mapY >= 0 && mapX < mapW && mapY < mapH;
}

function isGapWall(
  mapX: number,
  mapY: number,
  data: readonly number[],
  mapW: number,
  mapH: number,
): boolean {
  if (!isPlayable(mapX, mapY, mapW, mapH)) {
    return true;
  }
  return seedMaterial(data[mapY * mapW + mapX] ?? 0) !== 0;
}

function stepsToGapWall(
  mapX: number,
  mapY: number,
  dx: number,
  dy: number,
  data: readonly number[],
  mapW: number,
  mapH: number,
): number {
  let steps = 0;
  let x = mapX + dx;
  let y = mapY + dy;
  const limit = mapW + mapH + 2;
  while (steps < limit) {
    steps += 1;
    if (isGapWall(x, y, data, mapW, mapH)) {
      return steps;
    }
    x += dx;
    y += dy;
  }
  return steps;
}

function isPreservedGap(
  mapX: number,
  mapY: number,
  data: readonly number[],
  mapW: number,
  mapH: number,
): boolean {
  const horizontal =
    stepsToGapWall(mapX, mapY, -1, 0, data, mapW, mapH) +
    stepsToGapWall(mapX, mapY, 1, 0, data, mapW, mapH) -
    1;
  const vertical =
    stepsToGapWall(mapX, mapY, 0, -1, data, mapW, mapH) +
    stepsToGapWall(mapX, mapY, 0, 1, data, mapW, mapH) -
    1;
  return (
    (horizontal >= 1 && horizontal <= CAVE_BACKDROP_PRESERVED_GAP) ||
    (vertical >= 1 && vertical <= CAVE_BACKDROP_PRESERVED_GAP)
  );
}

function growthDirection(
  mapX: number,
  mapY: number,
  seedX: number,
  seedY: number,
): CaveBackdropGrowthDir {
  const dx = mapX - seedX;
  const dy = mapY - seedY;
  if (dy < 0 && Math.abs(dy) >= Math.abs(dx)) {
    return "up";
  }
  if (dy > 0 && Math.abs(dy) >= Math.abs(dx)) {
    return "down";
  }
  return "side";
}

function preferSeed(
  ax: number,
  ay: number,
  bx: number,
  by: number,
): boolean {
  if (ay !== by) {
    return ay < by;
  }
  return ax < bx;
}

function occupiedNeighborCount(
  occupancy: readonly number[],
  paddedW: number,
  paddedH: number,
  px: number,
  py: number,
): number {
  let count = 0;
  for (const [dx, dy] of NORTH_EAST_SOUTH_WEST) {
    const x = px + dx;
    const y = py + dy;
    if (x < 0 || y < 0 || x >= paddedW || y >= paddedH) {
      count += 1;
      continue;
    }
    if ((occupancy[y * paddedW + x] ?? 0) !== 0) {
      count += 1;
    }
  }
  return count;
}

/**
 * Occupied neighbors plus empty cells on the same Manhattan ring.
 * A floor's second row has one parent and two same-ring sides, so it can grow;
 * a one-tile finger has only the parent and is rejected.
 */
function wavefrontSupportCount(
  occupancy: readonly number[],
  dist: readonly number[],
  paddedW: number,
  paddedH: number,
  px: number,
  py: number,
  cellDist: number,
): number {
  let count = 0;
  for (const [dx, dy] of NORTH_EAST_SOUTH_WEST) {
    const x = px + dx;
    const y = py + dy;
    if (x < 0 || y < 0 || x >= paddedW || y >= paddedH) {
      count += 1;
      continue;
    }
    const neighbor = y * paddedW + x;
    if ((occupancy[neighbor] ?? 0) !== 0) {
      count += 1;
      continue;
    }
    if ((dist[neighbor] ?? INF_DISTANCE) === cellDist) {
      count += 1;
    }
  }
  return count;
}

function passesChance(
  mapX: number,
  mapY: number,
  seed: number,
  chance: number,
): boolean {
  if (chance >= 100) {
    return true;
  }
  if (chance <= 0) {
    return false;
  }
  return tileHash(mapX, mapY, seed) % 100 < chance;
}

/**
 * Padded occupancy of editor GIDs: ground, ice, or empty. Crumble seeds ground.
 * Scaffolding is never filled. Out-of-map padding becomes mountain after growth.
 */
export function resolveCaveBackdropOccupancy(
  options: CaveBackdropOccupancyOptions,
): readonly number[] {
  const padding = options.padding ?? CAVE_BACKDROP_PADDING_TILES;
  const { data, width: mapW, height: mapH, seed } = options;
  const paddedW = caveBackdropPaddedWidth(mapW, padding);
  const paddedH = caveBackdropPaddedHeight(mapH, padding);
  const cellCount = paddedW * paddedH;
  const occupancy = new Array<number>(cellCount).fill(0);
  const dist = new Array<number>(cellCount).fill(INF_DISTANCE);
  const seedXOf = new Array<number>(cellCount).fill(0);
  const seedYOf = new Array<number>(cellCount).fill(0);
  const materialOf = new Array<number>(cellCount).fill(0);
  const queue: number[] = [];

  for (let mapY = 0; mapY < mapH; mapY += 1) {
    for (let mapX = 0; mapX < mapW; mapX += 1) {
      const material = seedMaterial(data[mapY * mapW + mapX] ?? 0);
      if (material === 0) {
        continue;
      }
      const index = caveBackdropIndex(mapX, mapY, mapW, padding);
      occupancy[index] = material;
      dist[index] = 0;
      seedXOf[index] = mapX;
      seedYOf[index] = mapY;
      materialOf[index] = material;
      queue.push(index);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const index = queue[head];
    head += 1;
    if (index === undefined) {
      continue;
    }
    const px = index % paddedW;
    const py = Math.floor(index / paddedW);
    const nextDist = (dist[index] ?? INF_DISTANCE) + 1;
    for (const [dx, dy] of NORTH_EAST_SOUTH_WEST) {
      const nx = px + dx;
      const ny = py + dy;
      if (nx < 0 || ny < 0 || nx >= paddedW || ny >= paddedH) {
        continue;
      }
      const neighbor = ny * paddedW + nx;
      const previous = dist[neighbor] ?? INF_DISTANCE;
      const fromX = seedXOf[index] ?? 0;
      const fromY = seedYOf[index] ?? 0;
      const fromMaterial = materialOf[index] ?? GROUND_TILE_GID;
      if (nextDist < previous) {
        dist[neighbor] = nextDist;
        seedXOf[neighbor] = fromX;
        seedYOf[neighbor] = fromY;
        materialOf[neighbor] = fromMaterial;
        queue.push(neighbor);
      } else if (
        nextDist === previous &&
        preferSeed(fromX, fromY, seedXOf[neighbor] ?? 0, seedYOf[neighbor] ?? 0)
      ) {
        seedXOf[neighbor] = fromX;
        seedYOf[neighbor] = fromY;
        materialOf[neighbor] = fromMaterial;
      }
    }
  }

  for (
    let distance = 1;
    distance <= CAVE_BACKDROP_MAX_DISTANCE;
    distance += 1
  ) {
    const chanceByDir = CAVE_BACKDROP_CHANCE[distance];
    if (chanceByDir === undefined) {
      continue;
    }
    const pending: number[] = [];
    for (let index = 0; index < cellCount; index += 1) {
      if ((dist[index] ?? INF_DISTANCE) !== distance) {
        continue;
      }
      if ((occupancy[index] ?? 0) !== 0) {
        continue;
      }
      const px = index % paddedW;
      const py = Math.floor(index / paddedW);
      const mapX = px - padding;
      const mapY = py - padding;
      if (
        isPlayable(mapX, mapY, mapW, mapH) &&
        (data[mapY * mapW + mapX] ?? 0) === SCAFFOLDING_TILE_GID
      ) {
        continue;
      }
      if (isPlayable(mapX, mapY, mapW, mapH) && isPreservedGap(mapX, mapY, data, mapW, mapH)) {
        continue;
      }
      if (
        distance >= 2 &&
        (occupiedNeighborCount(occupancy, paddedW, paddedH, px, py) < 1 ||
          wavefrontSupportCount(
            occupancy,
            dist,
            paddedW,
            paddedH,
            px,
            py,
            distance,
          ) < 2)
      ) {
        continue;
      }
      const direction = growthDirection(
        mapX,
        mapY,
        seedXOf[index] ?? mapX,
        seedYOf[index] ?? mapY,
      );
      if (!passesChance(mapX, mapY, seed, chanceByDir[direction])) {
        continue;
      }
      pending.push(index);
    }
    for (const index of pending) {
      occupancy[index] = materialOf[index] ?? GROUND_TILE_GID;
    }
  }

  if (padding > 0) {
    for (let py = 0; py < paddedH; py += 1) {
      for (let px = 0; px < paddedW; px += 1) {
        const mapX = px - padding;
        const mapY = py - padding;
        if (isPlayable(mapX, mapY, mapW, mapH)) {
          continue;
        }
        const index = py * paddedW + px;
        if ((occupancy[index] ?? 0) === 0) {
          occupancy[index] = GROUND_TILE_GID;
        }
      }
    }
  }

  return occupancy;
}

export function resolveLevelCaveBackdropTiles(
  level: Pick<LevelCaveBackdropInput, "tileLayer" | "tileset">,
  variants: CosmeticTileVariants,
  seed: number,
  padding: number = CAVE_BACKDROP_PADDING_TILES,
): readonly number[] {
  const occupancy = resolveCaveBackdropOccupancy({
    data: level.tileLayer.data,
    width: level.tileLayer.width,
    height: level.tileLayer.height,
    seed,
    padding,
  });
  const width = caveBackdropPaddedWidth(level.tileLayer.width, padding);
  const height = caveBackdropPaddedHeight(level.tileLayer.height, padding);
  return applyCosmeticTileVariants({
    data: resolveTerrainAutotiles({
      data: occupancy,
      width,
      height,
      firstGid: level.tileset.firstGid,
      tilesetColumns: level.tileset.columns,
      outOfBoundsIsTerrain: true,
    }),
    width,
    firstGid: level.tileset.firstGid,
    variants,
    seed,
  });
}
