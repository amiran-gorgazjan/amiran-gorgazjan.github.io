import type { CrumblePlatformData } from "@/levels/types";

const CARDINAL_NEIGHBORS = [
  { x: -1, y: 0 },
  { x: 1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 },
] as const;

/**
 * Groups four-way-adjacent designer tiles so each connected region crumbles as
 * one platform.
 */
export function groupCrumbleTiles(options: {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly isCrumble: (gid: number) => boolean;
}): readonly CrumblePlatformData[] {
  const { data, width, height, tileSize, isCrumble } = options;
  const visited = new Array<boolean>(width * height).fill(false);
  const platforms: CrumblePlatformData[] = [];

  for (let startY = 0; startY < height; startY += 1) {
    for (let startX = 0; startX < width; startX += 1) {
      const startIndex = startY * width + startX;
      if (visited[startIndex] || !isCrumble(data[startIndex] ?? 0)) {
        continue;
      }

      const queue = [{ x: startX, y: startY }];
      const tiles: CrumblePlatformData["tiles"][number][] = [];
      visited[startIndex] = true;

      for (let cursor = 0; cursor < queue.length; cursor += 1) {
        const cell = queue[cursor];
        if (cell === undefined) {
          continue;
        }
        tiles.push({
          x: cell.x * tileSize,
          y: cell.y * tileSize,
          width: tileSize,
          height: tileSize,
        });

        for (const neighbor of CARDINAL_NEIGHBORS) {
          const x = cell.x + neighbor.x;
          const y = cell.y + neighbor.y;
          if (x < 0 || x >= width || y < 0 || y >= height) {
            continue;
          }
          const index = y * width + x;
          if (visited[index] || !isCrumble(data[index] ?? 0)) {
            continue;
          }
          visited[index] = true;
          queue.push({ x, y });
        }
      }

      platforms.push({ tiles });
    }
  }

  return platforms;
}
