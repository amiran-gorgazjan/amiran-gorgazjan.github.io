import type { Rect } from "@/levels/types";

export function mergeSolidTiles(options: {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly isSolid: (gid: number) => boolean;
}): readonly Rect[] {
  const { data, width, height, tileSize, isSolid } = options;
  const solid = new Array<boolean>(width * height);
  for (let i = 0; i < data.length; i += 1) {
    solid[i] = isSolid(data[i] ?? 0);
  }

  const visited = new Array<boolean>(width * height).fill(false);
  const rects: Rect[] = [];

  for (let ty = 0; ty < height; ty += 1) {
    for (let tx = 0; tx < width; tx += 1) {
      const start = ty * width + tx;
      if (!solid[start] || visited[start]) {
        continue;
      }

      let w = 1;
      while (
        tx + w < width &&
        solid[ty * width + tx + w] &&
        !visited[ty * width + tx + w]
      ) {
        w += 1;
      }

      let h = 1;
      extendDown: while (ty + h < height) {
        for (let dx = 0; dx < w; dx += 1) {
          const index = (ty + h) * width + tx + dx;
          if (!solid[index] || visited[index]) {
            break extendDown;
          }
        }
        h += 1;
      }

      for (let dy = 0; dy < h; dy += 1) {
        for (let dx = 0; dx < w; dx += 1) {
          visited[(ty + dy) * width + tx + dx] = true;
        }
      }

      rects.push({
        x: tx * tileSize,
        y: ty * tileSize,
        width: w * tileSize,
        height: h * tileSize,
      });
    }
  }

  return rects;
}
