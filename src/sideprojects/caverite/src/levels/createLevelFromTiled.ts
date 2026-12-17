import { mergeSolidTiles } from "@/levels/mergeSolidTiles";
import { groupCrumbleTiles } from "@/levels/groupCrumbleTiles";
import {
  DEFAULT_SIGN_TEXT,
  isCrumbleBlockTileGid,
  isIceBlockTileGid,
  isSignTileGid,
  isSolidTileGid,
  isTreeLeavesTileGid,
  spikeOrientationFromGid,
  SPIKE_HITBOX_HEIGHT,
  SPIKE_HITBOX_INSET,
  type SpikeOrientation,
} from "@/levels/tiles";
import type {
  CheckpointMarker,
  EnemyData,
  KeyDoorData,
  LevelData,
  ManholeCoverData,
  Rect,
  SignMarker,
  SpringData,
  SpringDirection,
  TiledLayer,
  TiledMapJson,
  TiledObject,
  TiledObjectLayer,
  TiledProperty,
  TiledTileLayer,
  TiledTileset,
  Vec2,
} from "@/levels/types";
import { DEFAULT_PLAYER_CONFIG } from "@/player";

type JsonRecord = Record<string, unknown>;

export class TiledLevelError extends Error {
  public override readonly name = "TiledLevelError";
}

function fail(path: string, expectation: string): never {
  throw new TiledLevelError(`${path} must be ${expectation}`);
}

function readRecord(value: unknown, path: string): JsonRecord {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return fail(path, "an object");
  }

  return value as JsonRecord;
}

function readArray(value: unknown, path: string): readonly unknown[] {
  if (!Array.isArray(value)) {
    return fail(path, "an array");
  }

  return value;
}

function readString(record: JsonRecord, key: string, path: string): string {
  const value = record[key];
  if (typeof value !== "string" || value.length === 0) {
    return fail(`${path}.${key}`, "a non-empty string");
  }

  return value;
}

function readObjectName(record: JsonRecord, path: string): string {
  const value = record["name"];
  if (typeof value !== "string") {
    return fail(`${path}.name`, "a string");
  }

  return value;
}

function readOptionalString(
  record: JsonRecord,
  key: string,
  path: string,
): string | undefined {
  const value = record[key];
  if (value === undefined) {
    return undefined;
  }
  if (typeof value !== "string") {
    return fail(`${path}.${key}`, "a string");
  }

  return value;
}

function readNumber(record: JsonRecord, key: string, path: string): number {
  const value = record[key];
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fail(`${path}.${key}`, "a finite number");
  }

  return value;
}

function readPositiveInteger(record: JsonRecord, key: string, path: string): number {
  const value = readNumber(record, key, path);
  if (!Number.isInteger(value) || value <= 0) {
    return fail(`${path}.${key}`, "a positive integer");
  }

  return value;
}

function readOptionalNumber(record: JsonRecord, key: string, path: string): number | undefined {
  if (record[key] === undefined) {
    return undefined;
  }

  return readNumber(record, key, path);
}

function parseProperty(value: unknown, path: string): TiledProperty {
  const property = readRecord(value, path);
  const name = readString(property, "name", path);
  const rawValue = property["value"];
  if (
    typeof rawValue !== "string" &&
    typeof rawValue !== "number" &&
    typeof rawValue !== "boolean"
  ) {
    return fail(`${path}.value`, "a string, number, or boolean");
  }

  const typeValue = property["type"];
  if (typeValue !== undefined && typeof typeValue !== "string") {
    return fail(`${path}.type`, "a string");
  }

  return {
    name,
    value: rawValue,
    ...(typeValue === undefined ? {} : { type: typeValue }),
  };
}

function parseObject(value: unknown, path: string): TiledObject {
  const object = readRecord(value, path);
  const width = readOptionalNumber(object, "width", path);
  const height = readOptionalNumber(object, "height", path);
  const type = readOptionalString(object, "type", path);
  const pointValue = object["point"];

  if (pointValue !== undefined && typeof pointValue !== "boolean") {
    return fail(`${path}.point`, "a boolean");
  }

  const propertiesValue = object["properties"];
  const properties =
    propertiesValue === undefined
      ? undefined
      : readArray(propertiesValue, `${path}.properties`).map((property, index) =>
          parseProperty(property, `${path}.properties[${index}]`),
        );
  const polylineValue = object["polyline"];
  const polyline =
    polylineValue === undefined
      ? undefined
      : readArray(polylineValue, `${path}.polyline`).map((point, index) => {
          const pointPath = `${path}.polyline[${index}]`;
          const pointRecord = readRecord(point, pointPath);
          return {
            x: readNumber(pointRecord, "x", pointPath),
            y: readNumber(pointRecord, "y", pointPath),
          };
        });

  return {
    id: readPositiveInteger(object, "id", path),
    name: readObjectName(object, path),
    ...(type === undefined ? {} : { type }),
    x: readNumber(object, "x", path),
    y: readNumber(object, "y", path),
    ...(width === undefined ? {} : { width }),
    ...(height === undefined ? {} : { height }),
    ...(pointValue === undefined ? {} : { point: pointValue }),
    ...(polyline === undefined ? {} : { polyline }),
    ...(properties === undefined ? {} : { properties }),
  };
}

function parseLayer(value: unknown, index: number): TiledLayer {
  const path = `map.layers[${index}]`;
  const layer = readRecord(value, path);
  const common = {
    id: readPositiveInteger(layer, "id", path),
    name: readString(layer, "name", path),
  };
  const type = readString(layer, "type", path);

  if (type === "tilelayer") {
    const data = readArray(layer["data"], `${path}.data`).map((tile, tileIndex) => {
      if (typeof tile !== "number" || !Number.isInteger(tile) || tile < 0) {
        return fail(`${path}.data[${tileIndex}]`, "a non-negative integer");
      }

      return tile;
    });

    return {
      ...common,
      type,
      width: readPositiveInteger(layer, "width", path),
      height: readPositiveInteger(layer, "height", path),
      data,
    } satisfies TiledTileLayer;
  }

  if (type === "objectgroup") {
    const objects = readArray(layer["objects"], `${path}.objects`).map((object, objectIndex) =>
      parseObject(object, `${path}.objects[${objectIndex}]`),
    );
    return { ...common, type, objects } satisfies TiledObjectLayer;
  }

  return fail(`${path}.type`, '"tilelayer" or "objectgroup"');
}

function parseTileset(value: unknown, index: number): TiledTileset {
  const path = `map.tilesets[${index}]`;
  const tileset = readRecord(value, path);
  return {
    firstgid: readPositiveInteger(tileset, "firstgid", path),
    name: readString(tileset, "name", path),
    image: readString(tileset, "image", path),
    tilewidth: readPositiveInteger(tileset, "tilewidth", path),
    tileheight: readPositiveInteger(tileset, "tileheight", path),
    columns: readPositiveInteger(tileset, "columns", path),
  };
}

function parseMap(source: unknown): TiledMapJson {
  const map = readRecord(source, "map");
  return {
    orientation: readString(map, "orientation", "map"),
    width: readPositiveInteger(map, "width", "map"),
    height: readPositiveInteger(map, "height", "map"),
    tilewidth: readPositiveInteger(map, "tilewidth", "map"),
    tileheight: readPositiveInteger(map, "tileheight", "map"),
    layers: readArray(map["layers"], "map.layers").map(parseLayer),
    tilesets: readArray(map["tilesets"], "map.tilesets").map(parseTileset),
  };
}

function findObjectLayer(map: TiledMapJson, names: readonly string[]): TiledObjectLayer {
  const layer = map.layers.find(
    (candidate): candidate is TiledObjectLayer =>
      candidate.type === "objectgroup" && names.includes(candidate.name),
  );
  if (layer === undefined) {
    throw new TiledLevelError(`Missing object layer "${names.join('" or "')}"`);
  }

  return layer;
}

function findNamedObject(layer: TiledObjectLayer, name: string): TiledObject {
  const object = layer.objects.find((candidate) => candidate.name === name);
  if (object === undefined) {
    throw new TiledLevelError(`Layer "${layer.name}" is missing object "${name}"`);
  }

  return object;
}

function toRect(object: TiledObject, layerName: string): Rect {
  if (
    object.width === undefined ||
    object.height === undefined ||
    object.width <= 0 ||
    object.height <= 0
  ) {
    throw new TiledLevelError(
      `Object "${object.name}" in layer "${layerName}" must be a non-empty rectangle`,
    );
  }

  return { x: object.x, y: object.y, width: object.width, height: object.height };
}

function pointInRect(x: number, y: number, rect: Rect): boolean {
  return x >= rect.x && x < rect.x + rect.width && y >= rect.y && y < rect.y + rect.height;
}

function rectsOverlap(a: Rect, b: Rect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

function objectOverlapsTile(object: TiledObject, tile: Rect): boolean {
  if (pointInRect(object.x, object.y, tile)) {
    return true;
  }

  const width = object.width ?? 0;
  const height = object.height ?? 0;
  if (width <= 0 || height <= 0) {
    return false;
  }

  return rectsOverlap({ x: object.x, y: object.y, width, height }, tile);
}

function readSignText(object: TiledObject | undefined): string {
  if (object === undefined || object.properties === undefined) {
    return DEFAULT_SIGN_TEXT;
  }

  const textProperty = object.properties.find((property) => property.name === "text");
  if (textProperty === undefined || typeof textProperty.value !== "string") {
    return DEFAULT_SIGN_TEXT;
  }

  return textProperty.value;
}

function extractSigns(
  tileLayer: TiledTileLayer,
  tileSize: number,
  entities: TiledObjectLayer,
): readonly SignMarker[] {
  const signObjects = entities.objects.filter((object) => object.name === "sign");
  const signs: SignMarker[] = [];

  for (let ty = 0; ty < tileLayer.height; ty += 1) {
    for (let tx = 0; tx < tileLayer.width; tx += 1) {
      const gid = tileLayer.data[ty * tileLayer.width + tx] ?? 0;
      if (!isSignTileGid(gid)) {
        continue;
      }

      const tileRect = {
        x: tx * tileSize,
        y: ty * tileSize,
        width: tileSize,
        height: tileSize,
      };
      const matchingSign = signObjects.find((object) => objectOverlapsTile(object, tileRect));
      signs.push({
        ...tileRect,
        text: readSignText(matchingSign),
      });
    }
  }

  return signs;
}

/**
 * Oriented spikes use a centered, four-pixel-deep hitbox against the mounted base
 * (floor / ceiling / wall), leaving the spike tips and outer edges forgiving.
 */
export function spikeHitbox(
  tileX: number,
  tileY: number,
  tileSize: number,
  orientation: SpikeOrientation = "up",
): Rect {
  const originX = tileX * tileSize;
  const originY = tileY * tileSize;
  const span = tileSize - SPIKE_HITBOX_INSET * 2;

  switch (orientation) {
    case "up":
      // Points up from the floor — deadly strip is at the bottom of the tile.
      return {
        x: originX + SPIKE_HITBOX_INSET,
        y: originY + tileSize - SPIKE_HITBOX_HEIGHT,
        width: span,
        height: SPIKE_HITBOX_HEIGHT,
      };
    case "down":
      // Points down from the ceiling — deadly strip is at the top of the tile.
      return {
        x: originX + SPIKE_HITBOX_INSET,
        y: originY,
        width: span,
        height: SPIKE_HITBOX_HEIGHT,
      };
    case "left":
      // Points left from a right wall — deadly strip is at the right of the tile.
      return {
        x: originX + tileSize - SPIKE_HITBOX_HEIGHT,
        y: originY + SPIKE_HITBOX_INSET,
        width: SPIKE_HITBOX_HEIGHT,
        height: span,
      };
    case "right":
      // Points right from a left wall — deadly strip is at the left of the tile.
      return {
        x: originX,
        y: originY + SPIKE_HITBOX_INSET,
        width: SPIKE_HITBOX_HEIGHT,
        height: span,
      };
  }
}

function extractSpikes(tileLayer: TiledTileLayer, tileSize: number): readonly Rect[] {
  const spikes: Rect[] = [];

  for (let ty = 0; ty < tileLayer.height; ty += 1) {
    for (let tx = 0; tx < tileLayer.width; tx += 1) {
      const gid = tileLayer.data[ty * tileLayer.width + tx] ?? 0;
      const orientation = spikeOrientationFromGid(gid);
      if (orientation === null) {
        continue;
      }

      spikes.push(spikeHitbox(tx, ty, tileSize, orientation));
    }
  }

  return spikes;
}

function standingOriginInRect(rect: Rect): Vec2 {
  return {
    x: rect.x + (rect.width - DEFAULT_PLAYER_CONFIG.width) / 2,
    y: rect.y + rect.height - DEFAULT_PLAYER_CONFIG.height,
  };
}

function extractSpawn(entities: TiledObjectLayer): Vec2 {
  return standingOriginInRect(toRect(findNamedObject(entities, "spawn"), entities.name));
}

function extractCheckpoints(entities: TiledObjectLayer): readonly CheckpointMarker[] {
  return entities.objects
    .filter((object) => object.name === "checkpoint")
    .map((object) => {
      const rect = toRect(object, entities.name);
      return {
        ...rect,
        respawn: standingOriginInRect(rect),
      };
    });
}

function extractKeyDoors(entities: TiledObjectLayer): readonly KeyDoorData[] {
  const keys = entities.objects.filter((object) => object.name === "key");
  const doors = entities.objects.filter((object) => object.name === "lockedDoor");
  if (keys.length !== doors.length) {
    throw new TiledLevelError(
      `Layer "${entities.name}" must contain the same number of "key" and "lockedDoor" objects`,
    );
  }

  return keys.map((key, index) => {
    const door = doors[index];
    if (door === undefined) {
      throw new TiledLevelError(`Missing locked door for key ${index + 1}`);
    }
    const keyWidth = key.width ?? 0;
    const keyHeight = key.height ?? 0;
    return {
      key: {
        x: key.x + (keyWidth > 0 ? keyWidth / 2 : 0),
        y: key.y + (keyHeight > 0 ? keyHeight / 2 : 0),
      },
      door: toRect(door, entities.name),
    };
  });
}

function snapToTileCenter(position: number, tileSize: number): number {
  return Math.floor(position / tileSize) * tileSize + tileSize / 2;
}

function samePoint(first: Vec2, second: Vec2): boolean {
  return first.x === second.x && first.y === second.y;
}

function springDirectionFromProperties(
  object: TiledObject,
  layerName: string,
): SpringDirection {
  const raw =
    object.properties?.find((property) => property.name === "direction")?.value ??
    object.properties?.find((property) => property.name === "facing")?.value;
  if (raw === undefined) {
    return "up";
  }
  if (typeof raw !== "string") {
    throw new TiledLevelError(
      `Spring object ${object.id} in layer "${layerName}" must have a "direction" of "up", "left", or "right"`,
    );
  }
  const normalized = raw.trim().toLowerCase();
  if (normalized === "up" || normalized === "left" || normalized === "right") {
    return normalized;
  }
  throw new TiledLevelError(
    `Spring object ${object.id} in layer "${layerName}" must have a "direction" of "up", "left", or "right"`,
  );
}

function extractSprings(entities: TiledObjectLayer): readonly SpringData[] {
  return entities.objects
    .filter((object) => object.name === "spring")
    .map((object) => ({
      ...toRect(object, entities.name),
      direction: springDirectionFromProperties(object, entities.name),
    }));
}

function extractManholeCovers(entities: TiledObjectLayer): readonly ManholeCoverData[] {
  return entities.objects
    .filter((object) => object.name === "manholeCover")
    .map((object) => toRect(object, entities.name));
}

function extractEnemies(
  entities: TiledObjectLayer,
  tileSize: number,
): readonly EnemyData[] {
  return entities.objects
    .filter((object) => object.type === "Enemy")
    .map((enemy) => {
      if (enemy.width !== tileSize || enemy.height !== tileSize) {
        throw new TiledLevelError(
          `Enemy object ${enemy.id} in layer "${entities.name}" must be a ${tileSize}x${tileSize} rectangle`,
        );
      }

      const routeProperty = enemy.properties?.find((property) => property.name === "route");
      if (
        routeProperty?.type !== "object" ||
        typeof routeProperty.value !== "number" ||
        !Number.isInteger(routeProperty.value) ||
        routeProperty.value <= 0
      ) {
        throw new TiledLevelError(
          `Enemy object ${enemy.id} in layer "${entities.name}" must have an object-reference "route" property`,
        );
      }

      const route = entities.objects.find((object) => object.id === routeProperty.value);
      if (route === undefined) {
        throw new TiledLevelError(
          `Enemy object ${enemy.id} references missing route object ${routeProperty.value}`,
        );
      }
      if (route.polyline === undefined || route.polyline.length < 2) {
        throw new TiledLevelError(
          `Route object ${route.id} for enemy ${enemy.id} must be a polyline with at least two vertices`,
        );
      }

      const waypoints = route.polyline
        .map((point) => ({
          x: snapToTileCenter(route.x + point.x, tileSize),
          y: snapToTileCenter(route.y + point.y, tileSize),
        }))
        .filter((point, index, points) => index === 0 || !samePoint(point, points[index - 1]!));

      if (waypoints.length < 2) {
        throw new TiledLevelError(
          `Route object ${route.id} for enemy ${enemy.id} must span at least two tiles`,
        );
      }

      return { waypoints };
    });
}

export function createLevelFromTiled(source: unknown): LevelData {
  const map = parseMap(source);
  if (map.orientation !== "orthogonal") {
    throw new TiledLevelError('map.orientation must be "orthogonal"');
  }
  if (map.tilewidth !== map.tileheight) {
    throw new TiledLevelError("Only square tiles are supported");
  }

  const tileLayer = map.layers.find(
    (layer): layer is TiledTileLayer => layer.type === "tilelayer",
  );
  if (tileLayer === undefined) {
    throw new TiledLevelError("Missing tile layer");
  }
  if (
    tileLayer.width !== map.width ||
    tileLayer.height !== map.height ||
    tileLayer.data.length !== map.width * map.height
  ) {
    throw new TiledLevelError("Tile layer dimensions must match the map");
  }

  const entities = findObjectLayer(map, ["entities", "objects"]);
  const spawn = extractSpawn(entities);
  const goal = toRect(findNamedObject(entities, "goal"), entities.name);
  const tileset = map.tilesets[0];
  if (tileset === undefined) {
    throw new TiledLevelError("Missing embedded tileset");
  }

  const solids = mergeSolidTiles({
    data: tileLayer.data,
    width: tileLayer.width,
    height: tileLayer.height,
    tileSize: map.tilewidth,
    isSolid: isSolidTileGid,
  });
  const iceBlocks = mergeSolidTiles({
    data: tileLayer.data,
    width: tileLayer.width,
    height: tileLayer.height,
    tileSize: map.tilewidth,
    isSolid: isIceBlockTileGid,
  });
  const leafTiles = mergeSolidTiles({
    data: tileLayer.data,
    width: tileLayer.width,
    height: tileLayer.height,
    tileSize: map.tilewidth,
    isSolid: isTreeLeavesTileGid,
  });
  const crumblePlatforms = groupCrumbleTiles({
    data: tileLayer.data,
    width: tileLayer.width,
    height: tileLayer.height,
    tileSize: map.tilewidth,
    isCrumble: isCrumbleBlockTileGid,
  });

  return {
    width: map.width * map.tilewidth,
    height: map.height * map.tileheight,
    tileSize: map.tilewidth,
    solids,
    iceBlocks,
    leafTiles,
    crumblePlatforms,
    keyDoors: extractKeyDoors(entities),
    enemies: extractEnemies(entities, map.tilewidth),
    springs: extractSprings(entities),
    manholeCovers: extractManholeCovers(entities),
    signs: extractSigns(tileLayer, map.tilewidth, entities),
    spikes: extractSpikes(tileLayer, map.tilewidth),
    checkpoints: extractCheckpoints(entities),
    spawn,
    goal,
    tileLayer: {
      name: tileLayer.name,
      width: tileLayer.width,
      height: tileLayer.height,
      data: tileLayer.data,
    },
    tileset: {
      name: tileset.name,
      image: tileset.image,
      firstGid: tileset.firstgid,
      tileWidth: tileset.tilewidth,
      tileHeight: tileset.tileheight,
      columns: tileset.columns,
    },
  };
}
