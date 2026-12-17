import { isSolidTileGid, groundPipeGidFromKind } from "@/levels/tiles";

/**
 * Ground pipes are full ground solids whose 6px pipe trim faces air. When
 * painting, the trim is chosen from the empty neighbors so a run along a
 * surface gets the right straight, outer corner, or ground quarter: one
 * empty side paints a straight, two adjacent empty sides paint an outer
 * corner, and a single empty diagonal paints a quarter.
 */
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

function isAir(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
): boolean {
  return !isSolidTileGid(neighborGid(data, width, height, x, y));
}

/**
 * Chooses a ground-pipe GID whose pipe faces the empty neighbors. Priority is
 * outer corners (two adjacent air sides), then straights (one air side), then
 * ground quarter corners (all cardinals solid, exactly one diagonal air).
 * Isolated cells, interiors, and opposite-air shafts default to the top edge.
 * Air-fill quarters are cycle-only.
 */
export function groundPipeGidForNeighbors(
  data: readonly number[],
  width: number,
  height: number,
  x: number,
  y: number,
): number {
  const airTop = isAir(data, width, height, x, y - 1);
  const airRight = isAir(data, width, height, x + 1, y);
  const airBottom = isAir(data, width, height, x, y + 1);
  const airLeft = isAir(data, width, height, x - 1, y);

  if (airTop && airLeft && !airRight && !airBottom) {
    return groundPipeGidFromKind("topLeft");
  }
  if (airTop && airRight && !airLeft && !airBottom) {
    return groundPipeGidFromKind("topRight");
  }
  if (airBottom && airLeft && !airRight && !airTop) {
    return groundPipeGidFromKind("bottomLeft");
  }
  if (airBottom && airRight && !airLeft && !airTop) {
    return groundPipeGidFromKind("bottomRight");
  }
  if (airTop) {
    return groundPipeGidFromKind("top");
  }
  if (airBottom) {
    return groundPipeGidFromKind("bottom");
  }
  if (airLeft) {
    return groundPipeGidFromKind("left");
  }
  if (airRight) {
    return groundPipeGidFromKind("right");
  }

  const airTopLeft = isAir(data, width, height, x - 1, y - 1);
  const airTopRight = isAir(data, width, height, x + 1, y - 1);
  const airBottomRight = isAir(data, width, height, x + 1, y + 1);
  const airBottomLeft = isAir(data, width, height, x - 1, y + 1);
  const diagonalAirCount =
    Number(airTopLeft) +
    Number(airTopRight) +
    Number(airBottomRight) +
    Number(airBottomLeft);
  if (diagonalAirCount === 1) {
    if (airTopLeft) {
      return groundPipeGidFromKind("topLeftQuarter");
    }
    if (airTopRight) {
      return groundPipeGidFromKind("topRightQuarter");
    }
    if (airBottomRight) {
      return groundPipeGidFromKind("bottomRightQuarter");
    }
    return groundPipeGidFromKind("bottomLeftQuarter");
  }

  return groundPipeGidFromKind("top");
}
