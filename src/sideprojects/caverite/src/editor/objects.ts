import type { ObjectPatch } from "@/editor/history";
import { TiledLevelError } from "@/levels/createLevelFromTiled";

const POINT_HIT_WIDTH = 16;
const POINT_HIT_HEIGHT = 22;
const POLYLINE_HIT_RADIUS = 8;
export const ROUTE_VERTEX_HIT_RADIUS = 10;
/** Authored footprint used to select point objects with a marquee. */
export const MAP_OBJECT_POINT_WIDTH = POINT_HIT_WIDTH;
export const MAP_OBJECT_POINT_HEIGHT = POINT_HIT_HEIGHT;

export interface MapObjectRef {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly name: string;
  readonly type: string;
  readonly point: boolean;
  readonly polyline: readonly { readonly x: number; readonly y: number }[] | null;
  readonly routeObjectId: number | null;
  /** Spring facing from the `direction`/`facing` property; null when absent. */
  readonly springDirection: string | null;
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TiledLevelError(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function readFiniteNumber(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readPolyline(
  value: unknown,
): readonly { readonly x: number; readonly y: number }[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const points: { readonly x: number; readonly y: number }[] = [];
  for (const point of value) {
    if (typeof point !== "object" || point === null || Array.isArray(point)) {
      continue;
    }
    const record = point as Record<string, unknown>;
    const x = readFiniteNumber(record["x"]);
    const y = readFiniteNumber(record["y"]);
    if (x === null || y === null) {
      continue;
    }
    points.push({ x, y });
  }
  return points.length === 0 ? null : points;
}

function readRouteObjectId(value: unknown): number | null {
  if (!Array.isArray(value)) {
    return null;
  }
  for (const property of value) {
    if (typeof property !== "object" || property === null || Array.isArray(property)) {
      continue;
    }
    const record = property as Record<string, unknown>;
    if (record["name"] !== "route") {
      continue;
    }
    const routeId = readFiniteNumber(record["value"]);
    if (routeId === null || !Number.isInteger(routeId) || routeId <= 0) {
      return null;
    }
    return routeId;
  }
  return null;
}

function readSpringDirection(value: unknown): string | null {
  if (!Array.isArray(value)) {
    return null;
  }
  for (const property of value) {
    if (typeof property !== "object" || property === null || Array.isArray(property)) {
      continue;
    }
    const record = property as Record<string, unknown>;
    if (record["name"] !== "direction" && record["name"] !== "facing") {
      continue;
    }
    if (typeof record["value"] !== "string") {
      continue;
    }
    return record["value"];
  }
  return null;
}

function parseMapObject(value: unknown): MapObjectRef | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  const record = value as Record<string, unknown>;
  const id = readFiniteNumber(record["id"]);
  const x = readFiniteNumber(record["x"]);
  const y = readFiniteNumber(record["y"]);
  if (id === null || !Number.isInteger(id) || id <= 0 || x === null || y === null) {
    return null;
  }
  const width = readFiniteNumber(record["width"]) ?? 0;
  const height = readFiniteNumber(record["height"]) ?? 0;
  return {
    id,
    x,
    y,
    width,
    height,
    name: typeof record["name"] === "string" ? record["name"] : "",
    type: typeof record["type"] === "string" ? record["type"] : "",
    point: record["point"] === true,
    polyline: readPolyline(record["polyline"]),
    routeObjectId: readRouteObjectId(record["properties"]),
    springDirection: readSpringDirection(record["properties"]),
  };
}

function objectLayerRecords(document: unknown): readonly Record<string, unknown>[] {
  const map = asRecord(document, "map");
  const layers = map["layers"];
  if (!Array.isArray(layers)) {
    throw new TiledLevelError("map.layers must be an array");
  }
  const objectLayers: Record<string, unknown>[] = [];
  for (const layer of layers) {
    if (typeof layer !== "object" || layer === null || Array.isArray(layer)) {
      continue;
    }
    const candidate = layer as Record<string, unknown>;
    if (candidate["type"] === "objectgroup") {
      objectLayers.push(candidate);
    }
  }
  return objectLayers;
}

export function listMapObjects(document: unknown): readonly MapObjectRef[] {
  const objects: MapObjectRef[] = [];
  for (const layer of objectLayerRecords(document)) {
    const layerObjects = layer["objects"];
    if (!Array.isArray(layerObjects)) {
      continue;
    }
    for (const object of layerObjects) {
      const parsed = parseMapObject(object);
      if (parsed !== null) {
        objects.push(parsed);
      }
    }
  }
  return objects;
}

function pointInRect(
  x: number,
  y: number,
  left: number,
  top: number,
  width: number,
  height: number,
): boolean {
  return x >= left && x < left + width && y >= top && y < top + height;
}

function distanceToSegment(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const deltaX = bx - ax;
  const deltaY = by - ay;
  const lengthSq = deltaX * deltaX + deltaY * deltaY;
  if (lengthSq === 0) {
    return Math.hypot(px - ax, py - ay);
  }
  const t = Math.max(
    0,
    Math.min(1, ((px - ax) * deltaX + (py - ay) * deltaY) / lengthSq),
  );
  return Math.hypot(px - (ax + t * deltaX), py - (ay + t * deltaY));
}

function rectHitArea(width: number, height: number): number {
  return Math.max(1, width) * Math.max(1, height);
}

function objectHitArea(object: MapObjectRef, worldX: number, worldY: number): number | null {
  if (object.polyline !== null && object.polyline.length > 0) {
    const first = object.polyline[0];
    if (first === undefined) {
      return null;
    }
    let nearest = Math.hypot(
      worldX - (object.x + first.x),
      worldY - (object.y + first.y),
    );
    let previous = first;
    let length = 0;
    for (let index = 1; index < object.polyline.length; index += 1) {
      const point = object.polyline[index];
      if (point === undefined) {
        continue;
      }
      length += Math.hypot(point.x - previous.x, point.y - previous.y);
      nearest = Math.min(
        nearest,
        distanceToSegment(
          worldX,
          worldY,
          object.x + previous.x,
          object.y + previous.y,
          object.x + point.x,
          object.y + point.y,
        ),
      );
      previous = point;
    }
    if (nearest > POLYLINE_HIT_RADIUS) {
      return null;
    }
    return Math.max(1, length) * POLYLINE_HIT_RADIUS * 2;
  }

  if (object.point || object.width <= 0 || object.height <= 0) {
    if (
      !pointInRect(
        worldX,
        worldY,
        object.x,
        object.y,
        POINT_HIT_WIDTH,
        POINT_HIT_HEIGHT,
      )
    ) {
      return null;
    }
    return POINT_HIT_WIDTH * POINT_HIT_HEIGHT;
  }

  if (!pointInRect(worldX, worldY, object.x, object.y, object.width, object.height)) {
    return null;
  }
  return rectHitArea(object.width, object.height);
}

export function hitTestMapObject(
  objects: readonly MapObjectRef[],
  worldX: number,
  worldY: number,
): MapObjectRef | null {
  let best: MapObjectRef | null = null;
  let bestArea = Number.POSITIVE_INFINITY;
  for (const object of objects) {
    const area = objectHitArea(object, worldX, worldY);
    if (area === null) {
      continue;
    }
    if (best === null || area < bestArea || (area === bestArea && object.id >= best.id)) {
      best = object;
      bestArea = area;
    }
  }
  return best;
}

export function linkedObjectIds(
  objects: readonly MapObjectRef[],
  objectId: number,
): readonly number[] {
  const ids = new Set<number>([objectId]);
  const grabbed = objects.find((object) => object.id === objectId);
  if (grabbed !== undefined && grabbed.routeObjectId !== null) {
    ids.add(grabbed.routeObjectId);
  }
  for (const object of objects) {
    if (object.routeObjectId === objectId) {
      ids.add(object.id);
    }
  }
  return [...ids];
}

export function isEnemyMapObject(object: MapObjectRef): boolean {
  return object.type === "Enemy";
}

export function findEnemyAt(
  objects: readonly MapObjectRef[],
  worldX: number,
  worldY: number,
): MapObjectRef | null {
  const enemies = objects.filter(isEnemyMapObject);
  return hitTestMapObject(enemies, worldX, worldY);
}

export function findRouteForEnemy(
  objects: readonly MapObjectRef[],
  enemyId: number,
): MapObjectRef | null {
  const enemy = objects.find((object) => object.id === enemyId);
  if (enemy === undefined || enemy.routeObjectId === null) {
    return null;
  }
  const route = objects.find(
    (object) => object.id === enemy.routeObjectId && object.polyline !== null,
  );
  return route ?? null;
}

export function findEnemyForRoute(
  objects: readonly MapObjectRef[],
  routeId: number,
): MapObjectRef | null {
  return (
    objects.find(
      (object) => object.routeObjectId === routeId && isEnemyMapObject(object),
    ) ?? null
  );
}

export interface RouteVertexHit {
  readonly routeId: number;
  readonly vertexIndex: number;
  readonly worldX: number;
  readonly worldY: number;
  readonly enemyId: number | null;
}

export function routeVertexWorldPositions(
  route: MapObjectRef,
): readonly { readonly x: number; readonly y: number }[] {
  if (route.polyline === null) {
    return [];
  }
  return route.polyline.map((point) => ({
    x: route.x + point.x,
    y: route.y + point.y,
  }));
}

export function findRouteVertexHit(
  objects: readonly MapObjectRef[],
  worldX: number,
  worldY: number,
  radius: number = ROUTE_VERTEX_HIT_RADIUS,
): RouteVertexHit | null {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return null;
  }
  let best: RouteVertexHit | null = null;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (const object of objects) {
    if (object.polyline === null || object.polyline.length < 2) {
      continue;
    }
    const positions = routeVertexWorldPositions(object);
    for (let index = 0; index < positions.length; index += 1) {
      const position = positions[index];
      if (position === undefined) {
        continue;
      }
      const distance = Math.hypot(worldX - position.x, worldY - position.y);
      if (distance > radius || distance >= bestDistance) {
        continue;
      }
      const enemy = findEnemyForRoute(objects, object.id);
      best = {
        routeId: object.id,
        vertexIndex: index,
        worldX: position.x,
        worldY: position.y,
        enemyId: enemy?.id ?? null,
      };
      bestDistance = distance;
    }
  }
  return best;
}

export function snapToTileCenter(value: number, tileSize: number): number {
  return Math.floor(value / tileSize) * tileSize + tileSize / 2;
}

function pointInSelectionRect(
  x: number,
  y: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  return x >= left && x <= right && y >= top && y <= bottom;
}

function rectsOverlapSelection(
  objectLeft: number,
  objectTop: number,
  objectRight: number,
  objectBottom: number,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  return objectLeft < right && objectRight > left && objectTop < bottom && objectBottom > top;
}

function orientationSign(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function segmentsIntersect(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  dx: number,
  dy: number,
): boolean {
  const d1 = orientationSign(cx, cy, dx, dy, ax, ay);
  const d2 = orientationSign(cx, cy, dx, dy, bx, by);
  const d3 = orientationSign(ax, ay, bx, by, cx, cy);
  const d4 = orientationSign(ax, ay, bx, by, dx, dy);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  // Collinear / touching cases count as intersecting so grazing a marquee edge selects.
  if (d1 === 0 && pointInSelectionRect(ax, ay, Math.min(cx, dx), Math.min(cy, dy), Math.max(cx, dx), Math.max(cy, dy))) {
    return true;
  }
  if (d2 === 0 && pointInSelectionRect(bx, by, Math.min(cx, dx), Math.min(cy, dy), Math.max(cx, dx), Math.max(cy, dy))) {
    return true;
  }
  if (d3 === 0 && pointInSelectionRect(cx, cy, Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) {
    return true;
  }
  if (d4 === 0 && pointInSelectionRect(dx, dy, Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by))) {
    return true;
  }
  return false;
}

function polylineIntersectsRect(
  route: MapObjectRef,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  if (route.polyline === null || route.polyline.length === 0) {
    return false;
  }
  const positions = routeVertexWorldPositions(route);
  for (const position of positions) {
    if (pointInSelectionRect(position.x, position.y, left, top, right, bottom)) {
      return true;
    }
  }
  for (let index = 1; index < positions.length; index += 1) {
    const previous = positions[index - 1];
    const current = positions[index];
    if (previous === undefined || current === undefined) {
      continue;
    }
    // Fast reject when both endpoints are on the same outside side.
    if (
      (previous.x < left && current.x < left) ||
      (previous.x > right && current.x > right) ||
      (previous.y < top && current.y < top) ||
      (previous.y > bottom && current.y > bottom)
    ) {
      continue;
    }
    if (
      rectsOverlapSelection(
        Math.min(previous.x, current.x),
        Math.min(previous.y, current.y),
        Math.max(previous.x, current.x),
        Math.max(previous.y, current.y),
        left,
        top,
        right,
        bottom,
      )
    ) {
      // Bounding boxes overlap; confirm with an edge test so a diagonal that
      // only clips the corner box without crossing is not over-selected.
      if (
        pointInSelectionRect(previous.x, previous.y, left, top, right, bottom) ||
        pointInSelectionRect(current.x, current.y, left, top, right, bottom) ||
        segmentsIntersect(previous.x, previous.y, current.x, current.y, left, top, right, top) ||
        segmentsIntersect(previous.x, previous.y, current.x, current.y, right, top, right, bottom) ||
        segmentsIntersect(previous.x, previous.y, current.x, current.y, right, bottom, left, bottom) ||
        segmentsIntersect(previous.x, previous.y, current.x, current.y, left, bottom, left, top)
      ) {
        return true;
      }
    }
  }
  return false;
}

/** Display footprint for marquee tests and highlight rendering. */
export function mapObjectDisplayRect(object: MapObjectRef): {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
} {
  if (object.point || object.width <= 0 || object.height <= 0) {
    return { x: object.x, y: object.y, width: POINT_HIT_WIDTH, height: POINT_HIT_HEIGHT };
  }
  return { x: object.x, y: object.y, width: object.width, height: object.height };
}

export function mapObjectIntersectsRect(
  object: MapObjectRef,
  left: number,
  top: number,
  right: number,
  bottom: number,
): boolean {
  if (!Number.isFinite(left) || !Number.isFinite(top) || !Number.isFinite(right) || !Number.isFinite(bottom)) {
    return false;
  }
  const normalizedLeft = Math.min(left, right);
  const normalizedRight = Math.max(left, right);
  const normalizedTop = Math.min(top, bottom);
  const normalizedBottom = Math.max(top, bottom);
  if (normalizedRight <= normalizedLeft || normalizedBottom <= normalizedTop) {
    return false;
  }
  if (object.polyline !== null && object.polyline.length > 0) {
    return polylineIntersectsRect(object, normalizedLeft, normalizedTop, normalizedRight, normalizedBottom);
  }
  const display = mapObjectDisplayRect(object);
  return rectsOverlapSelection(
    display.x,
    display.y,
    display.x + display.width,
    display.y + display.height,
    normalizedLeft,
    normalizedTop,
    normalizedRight,
    normalizedBottom,
  );
}

/**
 * Collects every map object (including enemy patrol polylines) whose bounds
 * or line segments fall within the marquee, sorted by id for determinism.
 */
export function findMapObjectsInRect(
  objects: readonly MapObjectRef[],
  left: number,
  top: number,
  right: number,
  bottom: number,
): readonly number[] {
  const ids: number[] = [];
  for (const object of objects) {
    if (mapObjectIntersectsRect(object, left, top, right, bottom)) {
      ids.push(object.id);
    }
  }
  return ids.sort((a, b) => a - b);
}

function mutateObjectPosition(
  document: unknown,
  objectId: number,
  x: number,
  y: number,
): boolean {
  for (const layer of objectLayerRecords(document)) {
    const layerObjects = layer["objects"];
    if (!Array.isArray(layerObjects)) {
      continue;
    }
    for (const object of layerObjects) {
      if (typeof object !== "object" || object === null || Array.isArray(object)) {
        continue;
      }
      const record = object as Record<string, unknown>;
      if (record["id"] !== objectId) {
        continue;
      }
      record["x"] = x;
      record["y"] = y;
      return true;
    }
  }
  return false;
}

export function applyObjectPatches(
  document: unknown,
  patches: readonly ObjectPatch[],
  field: "from" | "to",
): unknown {
  if (patches.length === 0) {
    return document;
  }
  const clone: unknown = structuredClone(document);
  for (const patch of patches) {
    const position = patch[field];
    if (!mutateObjectPosition(clone, patch.objectId, position.x, position.y)) {
      throw new TiledLevelError(`Missing map object ${patch.objectId}`);
    }
  }
  return clone;
}

export function snapToTileGrid(value: number, tileSize: number): number {
  return Math.round(value / tileSize) * tileSize;
}

export function setMapObjectPositions(
  document: unknown,
  positions: readonly {
    readonly id: number;
    readonly x: number;
    readonly y: number;
  }[],
): unknown {
  if (positions.length === 0) {
    return document;
  }
  const clone: unknown = structuredClone(document);
  for (const position of positions) {
    if (!mutateObjectPosition(clone, position.id, position.x, position.y)) {
      throw new TiledLevelError(`Missing map object ${position.id}`);
    }
  }
  return clone;
}

export function translateMapObjects(
  document: unknown,
  deltaX: number,
  deltaY: number,
): unknown {
  if (deltaX === 0 && deltaY === 0) {
    return document;
  }
  const clone: unknown = structuredClone(document);
  for (const layer of objectLayerRecords(clone)) {
    const layerObjects = layer["objects"];
    if (!Array.isArray(layerObjects)) {
      continue;
    }
    for (const object of layerObjects) {
      if (typeof object !== "object" || object === null || Array.isArray(object)) {
        continue;
      }
      const record = object as Record<string, unknown>;
      const x = readFiniteNumber(record["x"]);
      const y = readFiniteNumber(record["y"]);
      if (x === null || y === null) {
        continue;
      }
      record["x"] = x + deltaX;
      record["y"] = y + deltaY;
    }
  }
  return clone;
}

function entitiesLayerRecord(document: unknown): Record<string, unknown> {
  const layers = objectLayerRecords(document);
  const preferred = layers.find(
    (layer) => layer["name"] === "entities" || layer["name"] === "objects",
  );
  const layer = preferred ?? layers[0];
  if (layer === undefined) {
    throw new TiledLevelError('Missing object layer "entities"');
  }
  return layer;
}

function layerObjectArray(layer: Record<string, unknown>): unknown[] {
  const objects = layer["objects"];
  if (!Array.isArray(objects)) {
    throw new TiledLevelError("Object layer objects must be an array");
  }
  return objects;
}

export function nextMapObjectId(document: unknown): number {
  let maxId = 0;
  for (const object of listMapObjects(document)) {
    maxId = Math.max(maxId, object.id);
  }
  const map = asRecord(document, "map");
  const nextObjectId = readFiniteNumber(map["nextobjectid"]);
  const candidate =
    nextObjectId !== null && Number.isInteger(nextObjectId) && nextObjectId > maxId
      ? nextObjectId
      : maxId + 1;
  return Math.max(1, candidate);
}

function syncNextObjectId(map: Record<string, unknown>, usedId: number): void {
  const current = readFiniteNumber(map["nextobjectid"]);
  const next = usedId + 1;
  if (current === null || next > current) {
    map["nextobjectid"] = next;
  }
}

export function findMapObjectRecord(
  document: unknown,
  objectId: number,
): Record<string, unknown> | null {
  for (const layer of objectLayerRecords(document)) {
    for (const object of layerObjectArray(layer)) {
      if (typeof object !== "object" || object === null || Array.isArray(object)) {
        continue;
      }
      const record = object as Record<string, unknown>;
      if (record["id"] === objectId) {
        return record;
      }
    }
  }
  return null;
}

export function addMapObjects(
  document: unknown,
  objects: readonly Record<string, unknown>[],
): unknown {
  if (objects.length === 0) {
    return document;
  }
  const clone: unknown = structuredClone(document);
  const layer = entitiesLayerRecord(clone);
  const target = layerObjectArray(layer);
  for (const object of objects) {
    target.push(structuredClone(object));
    const id = readFiniteNumber(object["id"]);
    if (id !== null) {
      syncNextObjectId(asRecord(clone, "map"), id);
    }
  }
  return clone;
}

export function removeMapObjects(
  document: unknown,
  objectIds: readonly number[],
): unknown {
  if (objectIds.length === 0) {
    return document;
  }
  const ids = new Set(objectIds);
  const clone: unknown = structuredClone(document);
  for (const layer of objectLayerRecords(clone)) {
    layer["objects"] = layerObjectArray(layer).filter((object) => {
      if (typeof object !== "object" || object === null || Array.isArray(object)) {
        return true;
      }
      return !ids.has((object as Record<string, unknown>)["id"] as number);
    });
  }
  return clone;
}

export function replaceMapObjects(
  document: unknown,
  objects: readonly Record<string, unknown>[],
): unknown {
  if (objects.length === 0) {
    return document;
  }
  const replacements = new Map<number, Record<string, unknown>>();
  for (const object of objects) {
    const id = readFiniteNumber(object["id"]);
    if (id !== null) {
      replacements.set(id, object);
    }
  }
  const clone: unknown = structuredClone(document);
  for (const layer of objectLayerRecords(clone)) {
    layer["objects"] = layerObjectArray(layer).map((object) => {
      if (typeof object !== "object" || object === null || Array.isArray(object)) {
        return object;
      }
      const id = readFiniteNumber((object as Record<string, unknown>)["id"]);
      const replacement = id === null ? undefined : replacements.get(id);
      return replacement === undefined ? object : structuredClone(replacement);
    });
  }
  return clone;
}
