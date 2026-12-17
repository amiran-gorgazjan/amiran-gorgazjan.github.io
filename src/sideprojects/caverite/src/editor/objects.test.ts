import { describe, expect, it } from "vitest";

import {
  applyObjectPatches,
  hitTestMapObject,
  linkedObjectIds,
  listMapObjects,
  snapToTileGrid,
  translateMapObjects,
} from "@/editor/objects";

function documentWithObjects(objects: readonly Record<string, unknown>[]): unknown {
  return {
    layers: [
      { type: "tilelayer", data: [0] },
      { type: "objectgroup", objects },
    ],
  };
}

describe("listMapObjects", () => {
  it("reads object-layer entries used by the cursor tool", () => {
    const objects = listMapObjects(
      documentWithObjects([
        { id: 6, name: "spawn", x: 24, y: 24, width: 16, height: 32 },
        {
          id: 11,
          name: "Enemy",
          type: "Enemy",
          x: 16,
          y: 0,
          width: 16,
          height: 16,
          properties: [{ name: "route", type: "object", value: 12 }],
        },
        {
          id: 12,
          polyline: [
            { x: 0, y: 0 },
            { x: 16, y: 0 },
          ],
          x: 16,
          y: 8,
        },
      ]),
    );
    expect(objects).toEqual([
      {
        id: 6,
        name: "spawn",
        type: "",
        x: 24,
        y: 24,
        width: 16,
        height: 32,
        point: false,
        polyline: null,
        routeObjectId: null,
        springDirection: null,
      },
      {
        id: 11,
        name: "Enemy",
        type: "Enemy",
        x: 16,
        y: 0,
        width: 16,
        height: 16,
        point: false,
        polyline: null,
        routeObjectId: 12,
        springDirection: null,
      },
      {
        id: 12,
        name: "",
        type: "",
        x: 16,
        y: 8,
        width: 0,
        height: 0,
        point: false,
        polyline: [
          { x: 0, y: 0 },
          { x: 16, y: 0 },
        ],
        routeObjectId: null,
        springDirection: null,
      },
    ]);
  });
});

describe("hitTestMapObject", () => {
  const objects = listMapObjects(
    documentWithObjects([
      { id: 6, name: "sign", point: true, x: 0, y: 0 },
      { id: 7, name: "goal", x: 32, y: 32, width: 32, height: 32 },
      {
        id: 8,
        name: "key",
        x: 32,
        y: 32,
        width: 16,
        height: 16,
      },
    ]),
  );

  it("hits a point object by its authored footprint", () => {
    expect(hitTestMapObject(objects, 8, 8)?.id).toBe(6);
  });

  it("prefers the smaller overlapping rectangle", () => {
    expect(hitTestMapObject(objects, 36, 36)?.id).toBe(8);
  });

  it("returns null when nothing is under the cursor", () => {
    expect(hitTestMapObject(objects, 80, 80)).toBeNull();
  });
});

describe("linkedObjectIds", () => {
  const objects = listMapObjects(
    documentWithObjects([
      {
        id: 11,
        type: "Enemy",
        x: 0,
        y: 0,
        width: 16,
        height: 16,
        properties: [{ name: "route", type: "object", value: 12 }],
      },
      {
        id: 12,
        polyline: [
          { x: 0, y: 0 },
          { x: 16, y: 0 },
        ],
        x: 0,
        y: 0,
      },
    ]),
  );

  it("groups an enemy with its route from either object", () => {
    expect(linkedObjectIds(objects, 11)).toEqual([11, 12]);
    expect(linkedObjectIds(objects, 12)).toEqual([12, 11]);
  });
});

describe("snapToTileGrid", () => {
  it("rounds origins to the nearest tile multiple", () => {
    expect(snapToTileGrid(0, 16)).toBe(0);
    expect(snapToTileGrid(7, 16)).toBe(0);
    expect(snapToTileGrid(8, 16)).toBe(16);
    expect(snapToTileGrid(20, 16)).toBe(16);
    expect(snapToTileGrid(24, 16)).toBe(32);
    expect(snapToTileGrid(32, 16)).toBe(32);
  });
});

describe("translateMapObjects", () => {
  it("shifts every object origin by the same delta and leaves the source alone", () => {
    const source = documentWithObjects([
      { id: 6, name: "spawn", x: 16, y: 32, width: 16, height: 32 },
      {
        id: 12,
        polyline: [
          { x: 0, y: 0 },
          { x: 16, y: 0 },
        ],
        x: 8,
        y: 8,
      },
    ]);
    const translated = translateMapObjects(source, 16, -16);
    expect(listMapObjects(translated)).toEqual([
      expect.objectContaining({ id: 6, x: 32, y: 16 }),
      expect.objectContaining({
        id: 12,
        x: 24,
        y: -8,
        polyline: [
          { x: 0, y: 0 },
          { x: 16, y: 0 },
        ],
      }),
    ]);
    expect(listMapObjects(source)[0]).toMatchObject({ x: 16, y: 32 });
    expect(translateMapObjects(source, 0, 0)).toBe(source);
  });
});

describe("applyObjectPatches", () => {
  it("restores object origins from a history patch", () => {
    const source = documentWithObjects([
      { id: 7, name: "goal", x: 48, y: 40, width: 16, height: 16 },
    ]);
    const restored = applyObjectPatches(
      source,
      [{ objectId: 7, from: { x: 32, y: 32 }, to: { x: 48, y: 40 } }],
      "from",
    );
    expect(listMapObjects(restored)[0]).toMatchObject({ x: 32, y: 32 });
    expect(listMapObjects(source)[0]).toMatchObject({ x: 48, y: 40 });
  });
});
