import { describe, expect, it } from "vitest";

import {
  computeVisibilityPolygon,
  raySegmentDistance,
  visibilityPolygonIntersectsRect,
} from "@/visibility/visibility";
import type { Rect, Vec2 } from "@/types";

const SOURCE: Vec2 = { x: 0, y: 0 };

describe("ray-segment distance", () => {
  it("returns the ray distance for a crossing finite segment", () => {
    expect(
      raySegmentDistance(SOURCE, { x: 1, y: 0 }, { x: 10, y: -5 }, { x: 10, y: 5 }),
    ).toBe(10);
  });

  it("rejects parallel, behind, and out-of-segment intersections", () => {
    expect(
      raySegmentDistance(SOURCE, { x: 1, y: 0 }, { x: 2, y: 1 }, { x: 8, y: 1 }),
    ).toBeNull();
    expect(
      raySegmentDistance(SOURCE, { x: 1, y: 0 }, { x: -10, y: -5 }, { x: -10, y: 5 }),
    ).toBeNull();
    expect(
      raySegmentDistance(SOURCE, { x: 1, y: 0 }, { x: 10, y: 2 }, { x: 10, y: 5 }),
    ).toBeNull();
  });

  it("includes segment endpoints", () => {
    expect(
      raySegmentDistance(SOURCE, { x: 1, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }),
    ).toBe(10);
  });
});

function triangularField(facing: -1 | 1 = 1): readonly Vec2[] {
  return [
    SOURCE,
    { x: facing * 100, y: -50 },
    { x: facing * 100, y: 50 },
  ];
}

function visiblePolygon(
  occluders: readonly Rect[] = [],
  facing: -1 | 1 = 1,
): readonly Vec2[] {
  return computeVisibilityPolygon({
    source: SOURCE,
    field: triangularField(facing),
    occluders,
  });
}

describe("visibility polygon", () => {
  it("returns the complete finite field without occluders", () => {
    expect(visiblePolygon()).toEqual([
      SOURCE,
      { x: 100, y: -50 },
      { x: 100, y: 50 },
    ]);
  });

  it("clips the complete field to the nearest opaque rectangle", () => {
    const polygon = visiblePolygon([{ x: 40, y: -100, width: 10, height: 200 }]);

    expect(polygon).toHaveLength(3);
    expect(polygon[0]).toEqual(SOURCE);
    expect(polygon[1]?.x).toBeCloseTo(40);
    expect(polygon[1]?.y).toBeCloseTo(-20);
    expect(polygon[2]?.x).toBeCloseTo(40);
    expect(polygon[2]?.y).toBeCloseTo(20);
  });

  it("keeps exit edges when the source is inside or on an occluder", () => {
    const surrounding = computeVisibilityPolygon({
      source: SOURCE,
      field: [
        { x: -100, y: -100 },
        { x: 100, y: -100 },
        { x: 100, y: 100 },
        { x: -100, y: 100 },
      ],
      occluders: [{ x: -10, y: -10, width: 20, height: 20 }],
    });
    const boundary = visiblePolygon([
      { x: 0, y: -10, width: 20, height: 20 },
    ]);

    expect(
      surrounding.every(
        (point) => Math.abs(point.x) <= 10.001 && Math.abs(point.y) <= 10.001,
      ),
    ).toBe(true);
    expect(Math.max(...boundary.map((point) => point.x))).toBeCloseTo(20);
  });

  it("ignores occluders wholly outside the finite field bounds", () => {
    const relevant = { x: 40, y: -100, width: 10, height: 200 };
    const outside = [
      { x: -30, y: -10, width: 10, height: 20 },
      { x: 110, y: -10, width: 10, height: 20 },
      { x: 30, y: -70, width: 20, height: 10 },
      { x: 30, y: 60, width: 20, height: 10 },
    ];

    expect(visiblePolygon([relevant, ...outside])).toEqual(
      visiblePolygon([relevant]),
    );
  });

  it("ignores AABB candidates wholly beyond either diagonal field edge", () => {
    const outsideDiagonals = [
      { x: 20, y: -40, width: 10, height: 10 },
      { x: 20, y: 30, width: 10, height: 10 },
    ];

    expect(visiblePolygon(outsideDiagonals)).toEqual(visiblePolygon());
  });

  it("classifies every inclusive rectangle-field overlap route", () => {
    const cornerInsideField = { x: 20, y: -5, width: 10, height: 10 };
    const fieldVertexInsideRect = { x: 90, y: -60, width: 20, height: 120 };
    const edgesCrossWithoutContainedVertices = {
      x: 40,
      y: -100,
      width: 10,
      height: 200,
    };
    const boundaryContact = { x: 40, y: 20, width: 10, height: 10 };
    const narrowlySeparated = { x: 20, y: -40, width: 10, height: 10 };

    for (const touching of [
      cornerInsideField,
      fieldVertexInsideRect,
      edgesCrossWithoutContainedVertices,
      boundaryContact,
    ]) {
      expect(visiblePolygon([touching])).not.toEqual(visiblePolygon());
    }
    expect(visiblePolygon([narrowlySeparated])).toEqual(visiblePolygon());
  });

  it("keeps an occluder touching a diagonal field edge", () => {
    const polygon = visiblePolygon([
      { x: 40, y: 25, width: 10, height: 10 },
    ]);

    expect(polygon).not.toEqual(visiblePolygon());
    expect(polygon).toContainEqual({ x: 50, y: 25 });
  });

  it("keeps an occluder that crosses the field bounds", () => {
    const polygon = visiblePolygon([
      { x: 90, y: -55, width: 20, height: 15 },
    ]);

    expect(polygon).not.toEqual(visiblePolygon());
    expect(
      visibilityPolygonIntersectsRect(polygon, {
        x: 96,
        y: -48,
        width: 2,
        height: 2,
      }),
    ).toBe(false);
  });

  it("clips against a crossing occluder whose corners are all outside the field", () => {
    const polygon = visiblePolygon([
      { x: -50, y: 20, width: 200, height: 50 },
    ]);

    expect(polygon).toHaveLength(4);
    expect(polygon[0]).toEqual(SOURCE);
    expect(polygon[1]?.x).toBeCloseTo(100);
    expect(polygon[1]?.y).toBeCloseTo(-50);
    expect(polygon[2]?.x).toBeCloseTo(100);
    expect(polygon[2]?.y).toBeCloseTo(20);
    expect(polygon[3]?.x).toBeCloseTo(40);
    expect(polygon[3]?.y).toBeCloseTo(20);
    expect(
      visibilityPolygonIntersectsRect(polygon, {
        x: 70,
        y: 18,
        width: 2,
        height: 2,
      }),
    ).toBe(true);
    expect(
      visibilityPolygonIntersectsRect(polygon, {
        x: 70,
        y: 22,
        width: 2,
        height: 2,
      }),
    ).toBe(false);
  });

  it("casts around obstacle corners for a partially blocked field", () => {
    const polygon = visiblePolygon([{ x: 40, y: 0, width: 10, height: 100 }]);

    expect(visibilityPolygonIntersectsRect(polygon, { x: 70, y: -10, width: 4, height: 4 })).toBe(
      true,
    );
    expect(visibilityPolygonIntersectsRect(polygon, { x: 70, y: 10, width: 4, height: 4 })).toBe(
      false,
    );
  });

  it("follows an occluder edge where it crosses the field boundary", () => {
    const polygon = visiblePolygon([{ x: 50, y: -100, width: 100, height: 75 }]);

    expect(
      polygon.some(
        (point) =>
          Math.abs(point.x - 100) < 0.001 && Math.abs(point.y + 25) < 0.001,
      ),
    ).toBe(true);
    expect(
      visibilityPolygonIntersectsRect(polygon, {
        x: 88,
        y: -23,
        width: 2,
        height: 2,
      }),
    ).toBe(true);
  });

  it("treats any positive-area player overlap as visible", () => {
    const polygon = visiblePolygon();

    expect(
      visibilityPolygonIntersectsRect(polygon, {
        x: 98,
        y: 48,
        width: 8,
        height: 8,
      }),
    ).toBe(true);
    expect(
      visibilityPolygonIntersectsRect(polygon, {
        x: 101,
        y: -2,
        width: 8,
        height: 4,
      }),
    ).toBe(false);
  });

  it("does not see a target through or exactly along a solid", () => {
    const polygon = visiblePolygon([{ x: 40, y: -8, width: 1, height: 16 }]);

    expect(
      visibilityPolygonIntersectsRect(polygon, {
        x: 41,
        y: -2,
        width: 8,
        height: 4,
      }),
    ).toBe(false);
  });

  it("mirrors fields and occlusion to the left", () => {
    const polygon = visiblePolygon(
      [{ x: -50, y: -100, width: 10, height: 200 }],
      -1,
    );

    expect(polygon).toHaveLength(3);
    expect(polygon[0]).toEqual(SOURCE);
    expect(polygon[1]?.x).toBeCloseTo(-40);
    expect(polygon[1]?.y).toBeCloseTo(20);
    expect(polygon[2]?.x).toBeCloseTo(-40);
    expect(polygon[2]?.y).toBeCloseTo(-20);
  });

  it("rejects fields that do not contain their source", () => {
    expect(() =>
      computeVisibilityPolygon({
        source: SOURCE,
        field: [
          { x: 10, y: -5 },
          { x: 20, y: 0 },
          { x: 10, y: 5 },
        ],
        occluders: [],
      }),
    ).toThrow("Visibility source must be inside its field");
  });
});
