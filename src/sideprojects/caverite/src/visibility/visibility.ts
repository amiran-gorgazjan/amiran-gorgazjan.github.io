import type { Rect, Vec2 } from "@/types";

const INTERSECTION_EPSILON = 0.000_000_1;
const ANGLE_EPSILON = 0.000_001;
const POINT_MERGE_EPSILON = 0.000_01;
const TWO_PI = Math.PI * 2;

interface AngularHit {
  readonly angle: number;
  readonly point: Vec2;
}

export interface VisibilityOptions {
  readonly source: Vec2;
  /**
   * Finite polygon that limits the unobstructed region. The source must be
   * inside or on its edge.
   */
  readonly field: readonly Vec2[];
  readonly occluders: readonly Rect[];
}

function cross(first: Vec2, second: Vec2): number {
  return first.x * second.y - first.y * second.x;
}

function subtract(first: Vec2, second: Vec2): Vec2 {
  return { x: first.x - second.x, y: first.y - second.y };
}

function squaredDistance(first: Vec2, second: Vec2): number {
  const x = first.x - second.x;
  const y = first.y - second.y;
  return x * x + y * y;
}

function normalizedAngle(angle: number): number {
  const normalized = angle % TWO_PI;
  return normalized < 0 ? normalized + TWO_PI : normalized;
}

function pointOnSegment(point: Vec2, start: Vec2, end: Vec2): boolean {
  const segment = subtract(end, start);
  const offset = subtract(point, start);
  if (Math.abs(cross(segment, offset)) > INTERSECTION_EPSILON) {
    return false;
  }

  const dot = offset.x * segment.x + offset.y * segment.y;
  const lengthSquared = segment.x * segment.x + segment.y * segment.y;
  return dot >= -INTERSECTION_EPSILON && dot <= lengthSquared + INTERSECTION_EPSILON;
}

function pointInPolygon(point: Vec2, polygon: readonly Vec2[]): boolean {
  let inside = false;
  for (let index = 0; index < polygon.length; index += 1) {
    const start = polygon[index];
    const end = polygon[(index + 1) % polygon.length];
    if (start === undefined || end === undefined) {
      continue;
    }
    if (pointOnSegment(point, start, end)) {
      return true;
    }

    const crossesY = start.y > point.y !== end.y > point.y;
    if (
      crossesY &&
      point.x <
        ((end.x - start.x) * (point.y - start.y)) / (end.y - start.y) + start.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function polygonEdges(polygon: readonly Vec2[]): readonly (readonly [Vec2, Vec2])[] {
  return polygon.map((start, index) => [
    start,
    polygon[(index + 1) % polygon.length] as Vec2,
  ]);
}

function rectCorners(rect: Rect): readonly Vec2[] {
  return [
    { x: rect.x, y: rect.y },
    { x: rect.x + rect.width, y: rect.y },
    { x: rect.x + rect.width, y: rect.y + rect.height },
    { x: rect.x, y: rect.y + rect.height },
  ];
}

function rectEdges(rect: Rect): readonly (readonly [Vec2, Vec2])[] {
  return polygonEdges(rectCorners(rect));
}

function rectEdgesFacingSource(
  rect: Rect,
  source: Vec2,
): readonly (readonly [Vec2, Vec2])[] {
  // A source inside or on the rectangle can reach a nominally back-facing edge
  // without first crossing a positive-distance entry edge.
  if (pointInRect(source, rect)) {
    return rectEdges(rect);
  }

  const corners = rectCorners(rect);
  const topLeft = corners[0] as Vec2;
  const topRight = corners[1] as Vec2;
  const bottomRight = corners[2] as Vec2;
  const bottomLeft = corners[3] as Vec2;
  const maxX = rect.x + rect.width;
  const maxY = rect.y + rect.height;
  const edges: (readonly [Vec2, Vec2])[] = [];

  // From outside an AABB, a first intersection can only occur on an edge whose
  // outward half-plane contains the source. Preserve rectangle edge order.
  if (source.y <= rect.y) {
    edges.push([topLeft, topRight]);
  }
  if (source.x >= maxX) {
    edges.push([topRight, bottomRight]);
  }
  if (source.y >= maxY) {
    edges.push([bottomRight, bottomLeft]);
  }
  if (source.x <= rect.x) {
    edges.push([bottomLeft, topLeft]);
  }
  return edges;
}

function fieldBounds(field: readonly Vec2[]): Rect {
  let minX = Number.POSITIVE_INFINITY;
  let minY = Number.POSITIVE_INFINITY;
  let maxX = Number.NEGATIVE_INFINITY;
  let maxY = Number.NEGATIVE_INFINITY;
  for (const point of field) {
    minX = Math.min(minX, point.x);
    minY = Math.min(minY, point.y);
    maxX = Math.max(maxX, point.x);
    maxY = Math.max(maxY, point.y);
  }
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}

function rectTouchesBounds(rect: Rect, bounds: Rect): boolean {
  return (
    rect.x + rect.width >= bounds.x &&
    rect.x <= bounds.x + bounds.width &&
    rect.y + rect.height >= bounds.y &&
    rect.y <= bounds.y + bounds.height
  );
}

function pointOnSegmentCoordinates(
  pointX: number,
  pointY: number,
  startX: number,
  startY: number,
  endX: number,
  endY: number,
): boolean {
  const segmentX = endX - startX;
  const segmentY = endY - startY;
  const offsetX = pointX - startX;
  const offsetY = pointY - startY;
  if (
    Math.abs(segmentX * offsetY - segmentY * offsetX) >
    INTERSECTION_EPSILON
  ) {
    return false;
  }

  const dot = offsetX * segmentX + offsetY * segmentY;
  const lengthSquared = segmentX * segmentX + segmentY * segmentY;
  return dot >= -INTERSECTION_EPSILON && dot <= lengthSquared + INTERSECTION_EPSILON;
}

function pointInPolygonCoordinates(
  pointX: number,
  pointY: number,
  polygon: readonly Vec2[],
): boolean {
  let inside = false;
  for (let index = 0; index < polygon.length; index += 1) {
    const start = polygon[index];
    const end = polygon[(index + 1) % polygon.length];
    if (start === undefined || end === undefined) {
      continue;
    }
    if (
      pointOnSegmentCoordinates(
        pointX,
        pointY,
        start.x,
        start.y,
        end.x,
        end.y,
      )
    ) {
      return true;
    }

    const crossesY = start.y > pointY !== end.y > pointY;
    if (
      crossesY &&
      pointX <
        ((end.x - start.x) * (pointY - start.y)) / (end.y - start.y) + start.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}

function segmentsIntersectCoordinates(
  firstStartX: number,
  firstStartY: number,
  firstEndX: number,
  firstEndY: number,
  secondStartX: number,
  secondStartY: number,
  secondEndX: number,
  secondEndY: number,
): boolean {
  const firstX = firstEndX - firstStartX;
  const firstY = firstEndY - firstStartY;
  const secondX = secondEndX - secondStartX;
  const secondY = secondEndY - secondStartY;
  const firstSideStart =
    firstX * (secondStartY - firstStartY) -
    firstY * (secondStartX - firstStartX);
  const firstSideEnd =
    firstX * (secondEndY - firstStartY) -
    firstY * (secondEndX - firstStartX);
  const secondSideStart =
    secondX * (firstStartY - secondStartY) -
    secondY * (firstStartX - secondStartX);
  const secondSideEnd =
    secondX * (firstEndY - secondStartY) -
    secondY * (firstEndX - secondStartX);

  if (
    ((firstSideStart > INTERSECTION_EPSILON &&
      firstSideEnd < -INTERSECTION_EPSILON) ||
      (firstSideStart < -INTERSECTION_EPSILON &&
        firstSideEnd > INTERSECTION_EPSILON)) &&
    ((secondSideStart > INTERSECTION_EPSILON &&
      secondSideEnd < -INTERSECTION_EPSILON) ||
      (secondSideStart < -INTERSECTION_EPSILON &&
        secondSideEnd > INTERSECTION_EPSILON))
  ) {
    return true;
  }

  return (
    (Math.abs(firstSideStart) <= INTERSECTION_EPSILON &&
      pointOnSegmentCoordinates(
        secondStartX,
        secondStartY,
        firstStartX,
        firstStartY,
        firstEndX,
        firstEndY,
      )) ||
    (Math.abs(firstSideEnd) <= INTERSECTION_EPSILON &&
      pointOnSegmentCoordinates(
        secondEndX,
        secondEndY,
        firstStartX,
        firstStartY,
        firstEndX,
        firstEndY,
      )) ||
    (Math.abs(secondSideStart) <= INTERSECTION_EPSILON &&
      pointOnSegmentCoordinates(
        firstStartX,
        firstStartY,
        secondStartX,
        secondStartY,
        secondEndX,
        secondEndY,
      )) ||
    (Math.abs(secondSideEnd) <= INTERSECTION_EPSILON &&
      pointOnSegmentCoordinates(
        firstEndX,
        firstEndY,
        secondStartX,
        secondStartY,
        secondEndX,
        secondEndY,
      ))
  );
}

function rectTouchesPolygon(rect: Rect, polygon: readonly Vec2[]): boolean {
  const minX = rect.x;
  const minY = rect.y;
  const maxX = rect.x + rect.width;
  const maxY = rect.y + rect.height;
  if (
    pointInPolygonCoordinates(minX, minY, polygon) ||
    pointInPolygonCoordinates(maxX, minY, polygon) ||
    pointInPolygonCoordinates(maxX, maxY, polygon) ||
    pointInPolygonCoordinates(minX, maxY, polygon)
  ) {
    return true;
  }

  for (let index = 0; index < polygon.length; index += 1) {
    const start = polygon[index];
    const end = polygon[(index + 1) % polygon.length];
    if (start === undefined || end === undefined) {
      continue;
    }
    if (
      (start.x >= minX &&
        start.x <= maxX &&
        start.y >= minY &&
        start.y <= maxY) ||
      segmentsIntersectCoordinates(
        start.x,
        start.y,
        end.x,
        end.y,
        minX,
        minY,
        maxX,
        minY,
      ) ||
      segmentsIntersectCoordinates(
        start.x,
        start.y,
        end.x,
        end.y,
        maxX,
        minY,
        maxX,
        maxY,
      ) ||
      segmentsIntersectCoordinates(
        start.x,
        start.y,
        end.x,
        end.y,
        maxX,
        maxY,
        minX,
        maxY,
      ) ||
      segmentsIntersectCoordinates(
        start.x,
        start.y,
        end.x,
        end.y,
        minX,
        maxY,
        minX,
        minY,
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Returns the positive distance from a ray source to a finite segment, or
 * `null` when the ray does not cross the segment. Exported so this hot-path
 * primitive can be benchmarked directly against its production implementation.
 */
export function raySegmentDistance(
  source: Vec2,
  direction: Vec2,
  segmentStart: Vec2,
  segmentEnd: Vec2,
): number | null {
  const segment = subtract(segmentEnd, segmentStart);
  const denominator = cross(direction, segment);
  if (Math.abs(denominator) <= INTERSECTION_EPSILON) {
    return null;
  }

  const offset = subtract(segmentStart, source);
  const distance = cross(offset, segment) / denominator;
  const segmentProgress = cross(offset, direction) / denominator;
  if (
    distance <= INTERSECTION_EPSILON ||
    segmentProgress < -INTERSECTION_EPSILON ||
    segmentProgress > 1 + INTERSECTION_EPSILON
  ) {
    return null;
  }
  return distance;
}

function segmentIntersectionPoint(
  firstStart: Vec2,
  firstEnd: Vec2,
  secondStart: Vec2,
  secondEnd: Vec2,
): Vec2 | null {
  const first = subtract(firstEnd, firstStart);
  const second = subtract(secondEnd, secondStart);
  const denominator = cross(first, second);
  if (Math.abs(denominator) <= INTERSECTION_EPSILON) {
    return null;
  }

  const offset = subtract(secondStart, firstStart);
  const firstProgress = cross(offset, second) / denominator;
  const secondProgress = cross(offset, first) / denominator;
  if (
    firstProgress < -INTERSECTION_EPSILON ||
    firstProgress > 1 + INTERSECTION_EPSILON ||
    secondProgress < -INTERSECTION_EPSILON ||
    secondProgress > 1 + INTERSECTION_EPSILON
  ) {
    return null;
  }

  return {
    x: firstStart.x + first.x * firstProgress,
    y: firstStart.y + first.y * firstProgress,
  };
}

function nearestHit(
  source: Vec2,
  angle: number,
  fieldEdges: readonly (readonly [Vec2, Vec2])[],
  occluderEdges: readonly (readonly [Vec2, Vec2])[],
): Vec2 | null {
  const direction = { x: Math.cos(angle), y: Math.sin(angle) };
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const [start, end] of fieldEdges) {
    const distance = raySegmentDistance(source, direction, start, end);
    if (distance !== null && distance < nearestDistance) {
      nearestDistance = distance;
    }
  }
  if (!Number.isFinite(nearestDistance)) {
    return null;
  }

  for (const [start, end] of occluderEdges) {
    const distance = raySegmentDistance(source, direction, start, end);
    if (distance !== null && distance < nearestDistance) {
      nearestDistance = distance;
    }
  }

  return {
    x: source.x + direction.x * nearestDistance,
    y: source.y + direction.y * nearestDistance,
  };
}

function orderedAroundLargestGap(hits: readonly AngularHit[]): readonly AngularHit[] {
  if (hits.length < 2) {
    return hits;
  }

  const sorted = [...hits].sort((first, second) => first.angle - second.angle);
  let largestGap = Number.NEGATIVE_INFINITY;
  let startIndex = 0;
  for (let index = 0; index < sorted.length; index += 1) {
    const current = sorted[index];
    const next = sorted[(index + 1) % sorted.length];
    if (current === undefined || next === undefined) {
      continue;
    }
    const nextAngle = index === sorted.length - 1 ? next.angle + TWO_PI : next.angle;
    const gap = nextAngle - current.angle;
    if (gap > largestGap) {
      largestGap = gap;
      startIndex = (index + 1) % sorted.length;
    }
  }

  return [...sorted.slice(startIndex), ...sorted.slice(0, startIndex)];
}

function mergeAdjacentPoints(points: readonly Vec2[]): readonly Vec2[] {
  const merged: Vec2[] = [];
  const mergeDistanceSquared = POINT_MERGE_EPSILON * POINT_MERGE_EPSILON;
  for (const point of points) {
    const previous = merged[merged.length - 1];
    if (
      previous === undefined ||
      squaredDistance(previous, point) > mergeDistanceSquared
    ) {
      merged.push(point);
    }
  }
  if (
    merged.length > 1 &&
    squaredDistance(merged[0] as Vec2, merged[merged.length - 1] as Vec2) <=
      mergeDistanceSquared
  ) {
    merged.pop();
  }
  return merged;
}

/**
 * Computes the portion of a finite field visible from one point. Occluders are
 * opaque AABBs; the returned points are ordered for direct polygon rendering.
 */
export function computeVisibilityPolygon(
  options: VisibilityOptions,
): readonly Vec2[] {
  const { source, field, occluders } = options;
  if (field.length < 3) {
    throw new RangeError("Visibility fields require at least three points");
  }
  if (!pointInPolygon(source, field)) {
    throw new RangeError("Visibility source must be inside its field");
  }

  const fieldEdges = polygonEdges(field);
  const bounds = fieldBounds(field);
  const activeOccluders = occluders.filter(
    (occluder) =>
      occluder.width > 0 &&
      occluder.height > 0 &&
      rectTouchesBounds(occluder, bounds) &&
      rectTouchesPolygon(occluder, field),
  );
  const occluderEdges = activeOccluders.flatMap((occluder) =>
    rectEdgesFacingSource(occluder, source),
  );
  const candidateAngles: number[] = [];

  for (const point of field) {
    if (squaredDistance(source, point) > INTERSECTION_EPSILON ** 2) {
      candidateAngles.push(Math.atan2(point.y - source.y, point.x - source.x));
    }
  }
  for (const occluder of activeOccluders) {
    for (const corner of rectCorners(occluder)) {
      if (
        !pointInPolygon(corner, field) ||
        squaredDistance(source, corner) <= INTERSECTION_EPSILON ** 2
      ) {
        continue;
      }
      const angle = Math.atan2(corner.y - source.y, corner.x - source.x);
      candidateAngles.push(angle - ANGLE_EPSILON, angle, angle + ANGLE_EPSILON);
    }
  }
  for (const [fieldStart, fieldEnd] of fieldEdges) {
    for (const [occluderStart, occluderEnd] of occluderEdges) {
      const intersection = segmentIntersectionPoint(
        fieldStart,
        fieldEnd,
        occluderStart,
        occluderEnd,
      );
      if (
        intersection === null ||
        squaredDistance(source, intersection) <= INTERSECTION_EPSILON ** 2
      ) {
        continue;
      }
      const angle = Math.atan2(intersection.y - source.y, intersection.x - source.x);
      candidateAngles.push(angle);
    }
  }

  const hits = candidateAngles.flatMap((angle): AngularHit[] => {
    const point = nearestHit(source, angle, fieldEdges, occluderEdges);
    return point === null
      ? []
      : [{ angle: normalizedAngle(angle), point }];
  });
  const points = mergeAdjacentPoints(
    orderedAroundLargestGap(hits).map((hit) => hit.point),
  );
  const sourceOnBoundary = fieldEdges.some(([start, end]) =>
    pointOnSegment(source, start, end),
  );

  return sourceOnBoundary ? [{ ...source }, ...points] : points;
}

function orientation(first: Vec2, second: Vec2, third: Vec2): number {
  return cross(subtract(second, first), subtract(third, first));
}

function segmentsIntersect(
  firstStart: Vec2,
  firstEnd: Vec2,
  secondStart: Vec2,
  secondEnd: Vec2,
): boolean {
  const firstSideStart = orientation(firstStart, firstEnd, secondStart);
  const firstSideEnd = orientation(firstStart, firstEnd, secondEnd);
  const secondSideStart = orientation(secondStart, secondEnd, firstStart);
  const secondSideEnd = orientation(secondStart, secondEnd, firstEnd);

  if (
    ((firstSideStart > INTERSECTION_EPSILON &&
      firstSideEnd < -INTERSECTION_EPSILON) ||
      (firstSideStart < -INTERSECTION_EPSILON &&
        firstSideEnd > INTERSECTION_EPSILON)) &&
    ((secondSideStart > INTERSECTION_EPSILON &&
      secondSideEnd < -INTERSECTION_EPSILON) ||
      (secondSideStart < -INTERSECTION_EPSILON &&
        secondSideEnd > INTERSECTION_EPSILON))
  ) {
    return true;
  }

  return (
    (Math.abs(firstSideStart) <= INTERSECTION_EPSILON &&
      pointOnSegment(secondStart, firstStart, firstEnd)) ||
    (Math.abs(firstSideEnd) <= INTERSECTION_EPSILON &&
      pointOnSegment(secondEnd, firstStart, firstEnd)) ||
    (Math.abs(secondSideStart) <= INTERSECTION_EPSILON &&
      pointOnSegment(firstStart, secondStart, secondEnd)) ||
    (Math.abs(secondSideEnd) <= INTERSECTION_EPSILON &&
      pointOnSegment(firstEnd, secondStart, secondEnd))
  );
}

function pointInRect(point: Vec2, rect: Rect): boolean {
  return (
    point.x >= rect.x &&
    point.x <= rect.x + rect.width &&
    point.y >= rect.y &&
    point.y <= rect.y + rect.height
  );
}

/**
 * Returns true only for positive-area overlap. Merely touching the edge of a
 * visibility polygon (for example from directly behind a wall) is not visible.
 */
export function visibilityPolygonIntersectsRect(
  polygon: readonly Vec2[],
  rect: Rect,
): boolean {
  if (
    polygon.length < 3 ||
    rect.width <= INTERSECTION_EPSILON * 2 ||
    rect.height <= INTERSECTION_EPSILON * 2
  ) {
    return false;
  }

  const insetRect: Rect = {
    x: rect.x + INTERSECTION_EPSILON,
    y: rect.y + INTERSECTION_EPSILON,
    width: rect.width - INTERSECTION_EPSILON * 2,
    height: rect.height - INTERSECTION_EPSILON * 2,
  };
  const corners = rectCorners(insetRect);
  if (
    polygon.some((point) => pointInRect(point, insetRect)) ||
    corners.some((corner) => pointInPolygon(corner, polygon))
  ) {
    return true;
  }

  const rectangleEdges = rectEdges(insetRect);
  return polygonEdges(polygon).some(([polygonStart, polygonEnd]) =>
    rectangleEdges.some(([rectStart, rectEnd]) =>
      segmentsIntersect(polygonStart, polygonEnd, rectStart, rectEnd),
    ),
  );
}
