import { describe, expect, it } from "vitest";

import {
  combineExtents,
  cropTileData,
  expandTileData,
  extentChanged,
  extentToIncludeCells,
  identityExtent,
  remapTileCell,
  remapTileIndex,
  remapTilePatches,
} from "@/editor/mapExtent";

describe("extentToIncludeCells", () => {
  it("is a no-op when every cell is already on the grid", () => {
    expect(
      extentToIncludeCells(4, 3, [
        { x: 0, y: 0 },
        { x: 3, y: 2 },
      ]),
    ).toEqual(identityExtent(4, 3));
  });

  it("grows right and down without moving the origin", () => {
    expect(extentToIncludeCells(4, 3, [{ x: 5, y: 4 }])).toEqual({
      fromWidth: 4,
      fromHeight: 3,
      toWidth: 6,
      toHeight: 5,
      padLeft: 0,
      padTop: 0,
    });
  });

  it("grows left and up by padding the origin", () => {
    expect(extentToIncludeCells(4, 3, [{ x: -2, y: -1 }])).toEqual({
      fromWidth: 4,
      fromHeight: 3,
      toWidth: 6,
      toHeight: 4,
      padLeft: 2,
      padTop: 1,
    });
  });

  it("covers a stroke that leaves on several sides at once", () => {
    expect(
      extentToIncludeCells(2, 2, [
        { x: -1, y: 0 },
        { x: 2, y: 3 },
      ]),
    ).toEqual({
      fromWidth: 2,
      fromHeight: 2,
      toWidth: 4,
      toHeight: 4,
      padLeft: 1,
      padTop: 0,
    });
  });
});

describe("expandTileData and cropTileData", () => {
  const data = [1, 2, 3, 4];

  it("fills new cells with gid 0 when growing right and down", () => {
    const extent = extentToIncludeCells(2, 2, [{ x: 2, y: 2 }]);
    expect(expandTileData(data, extent)).toEqual([
      1, 2, 0,
      3, 4, 0,
      0, 0, 0,
    ]);
  });

  it("pads gid 0 on the origin sides when growing left and up", () => {
    const extent = extentToIncludeCells(2, 2, [{ x: -1, y: -1 }]);
    expect(expandTileData(data, extent)).toEqual([
      0, 0, 0,
      0, 1, 2,
      0, 3, 4,
    ]);
  });

  it("crops back to the original tiles", () => {
    const extent = extentToIncludeCells(2, 2, [{ x: -1, y: 2 }]);
    const expanded = expandTileData(data, extent);
    expect(cropTileData(expanded, extent)).toEqual(data);
  });

  it("copies when the extent does not change", () => {
    const extent = identityExtent(2, 2);
    expect(extentChanged(extent)).toBe(false);
    expect(expandTileData(data, extent)).toEqual(data);
    expect(cropTileData(data, extent)).toEqual(data);
  });
});

describe("index and cell remapping", () => {
  it("shifts a row-major index after a left pad and wider grid", () => {
    expect(remapTileIndex(2, 2, 1, 0, 3)).toBe(4);
  });

  it("offsets a cell by the origin pad", () => {
    expect(remapTileCell({ x: -1, y: 2 }, 1, 0)).toEqual({ x: 0, y: 2 });
  });

  it("remaps patch indices onto the expanded grid", () => {
    expect(
      remapTilePatches([{ index: 1, from: 0, to: 9 }], 2, 1, 1, 4),
    ).toEqual([{ index: 6, from: 0, to: 9 }]);
  });
});

describe("combineExtents", () => {
  it("keeps the original from-size and accumulates origin pads", () => {
    const first = extentToIncludeCells(2, 2, [{ x: 2, y: 0 }]);
    const second = extentToIncludeCells(first.toWidth, first.toHeight, [
      { x: -1, y: 0 },
    ]);
    expect(combineExtents(first, second)).toEqual({
      fromWidth: 2,
      fromHeight: 2,
      toWidth: 4,
      toHeight: 2,
      padLeft: 1,
      padTop: 0,
    });
  });
});
