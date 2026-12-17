import { describe, expect, it } from "vitest";

import { mergeSolidTiles } from "@/levels/mergeSolidTiles";
import type { Rect } from "@/levels/types";

function area(rects: readonly Rect[]): number {
  return rects.reduce((sum, rect) => sum + rect.width * rect.height, 0);
}

function solidCount(data: readonly number[], isSolid: (gid: number) => boolean): number {
  return data.filter(isSolid).length;
}

const isSolid = (gid: number): boolean => gid === 1;

describe("mergeSolidTiles", () => {
  it("returns no rects for an empty grid", () => {
    expect(
      mergeSolidTiles({
        data: [0, 0, 0, 0],
        width: 2,
        height: 2,
        tileSize: 16,
        isSolid,
      }),
    ).toEqual([]);
  });

  it("emits a single-tile rect", () => {
    expect(
      mergeSolidTiles({
        data: [0, 0, 0, 1],
        width: 2,
        height: 2,
        tileSize: 16,
        isSolid,
      }),
    ).toEqual([{ x: 16, y: 16, width: 16, height: 16 }]);
  });

  it("merges a full solid rectangle into one rect", () => {
    expect(
      mergeSolidTiles({
        data: [1, 1, 1, 1, 1, 1],
        width: 3,
        height: 2,
        tileSize: 8,
        isSolid,
      }),
    ).toEqual([{ x: 0, y: 0, width: 24, height: 16 }]);
  });

  it("merges an L-shape without emitting one invalid covering rect", () => {
    // ###
    // #..
    const data = [1, 1, 1, 1, 0, 0];
    const rects = mergeSolidTiles({
      data,
      width: 3,
      height: 2,
      tileSize: 10,
      isSolid,
    });

    expect(rects).toEqual([
      { x: 0, y: 0, width: 30, height: 10 },
      { x: 0, y: 10, width: 10, height: 10 },
    ]);
    expect(area(rects)).toBe(solidCount(data, isSolid) * 100);
  });

  it("keeps disconnected regions as separate rects", () => {
    // #.#
    // ...
    // #.#
    const data = [1, 0, 1, 0, 0, 0, 1, 0, 1];
    const rects = mergeSolidTiles({
      data,
      width: 3,
      height: 3,
      tileSize: 16,
      isSolid,
    });

    expect(rects).toEqual([
      { x: 0, y: 0, width: 16, height: 16 },
      { x: 32, y: 0, width: 16, height: 16 },
      { x: 0, y: 32, width: 16, height: 16 },
      { x: 32, y: 32, width: 16, height: 16 },
    ]);
    expect(area(rects)).toBe(solidCount(data, isSolid) * 256);
  });

  it("does not merge checkerboard cells into larger rects", () => {
    // #.#
    // .#.
    const data = [1, 0, 1, 0, 1, 0];
    const rects = mergeSolidTiles({
      data,
      width: 3,
      height: 2,
      tileSize: 4,
      isSolid,
    });

    expect(rects).toEqual([
      { x: 0, y: 0, width: 4, height: 4 },
      { x: 8, y: 0, width: 4, height: 4 },
      { x: 4, y: 4, width: 4, height: 4 },
    ]);
    expect(area(rects)).toBe(solidCount(data, isSolid) * 16);
  });

  it("preserves total solid area across merges", () => {
    // ##.
    // ##.
    // ..#
    const data = [1, 1, 0, 1, 1, 0, 0, 0, 1];
    const tileSize = 12;
    const rects = mergeSolidTiles({
      data,
      width: 3,
      height: 3,
      tileSize,
      isSolid,
    });

    expect(rects).toEqual([
      { x: 0, y: 0, width: 24, height: 24 },
      { x: 24, y: 24, width: 12, height: 12 },
    ]);
    expect(area(rects)).toBe(solidCount(data, isSolid) * tileSize * tileSize);
  });

  it("uses the provided isSolid predicate", () => {
    expect(
      mergeSolidTiles({
        data: [2, 3, 0, 2],
        width: 2,
        height: 2,
        tileSize: 16,
        isSolid: (gid) => gid === 2,
      }),
    ).toEqual([
      { x: 0, y: 0, width: 16, height: 16 },
      { x: 16, y: 16, width: 16, height: 16 },
    ]);
  });
});
