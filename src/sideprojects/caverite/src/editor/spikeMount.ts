import { isStandableTileGid, spikeGidFromOrientation, type SpikeOrientation } from "@/levels/tiles";

function neighborGid(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  if (x < 0 || y < 0 || x >= width || y >= height) {
    return 0;
  }
  return data[y * width + x] ?? 0;
}

function isStandableNeighbor(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
): boolean {
  return isStandableTileGid(neighborGid(data, width, height, x, y));
}

function spikeOrientationAgainstNearestWall(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
): SpikeOrientation {
  if (isStandableNeighbor(data, width, height, x, y + 1)) {
    return "up";
  }
  if (isStandableNeighbor(data, width, height, x, y - 1)) {
    return "down";
  }
  if (isStandableNeighbor(data, width, height, x - 1, y)) {
    return "right";
  }
  if (isStandableNeighbor(data, width, height, x + 1, y)) {
    return "left";
  }
  return "up";
}

/**
 * Chooses a spike GID whose base sits on the nearest orthogonal standable tile.
 *
 * Priority: floor, ceiling, left wall, right wall. Isolated cells point up.
 */
export function spikeGidAgainstNearestWall(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  return spikeGidFromOrientation(
    spikeOrientationAgainstNearestWall(data, width, height, x, y),
  );
}
