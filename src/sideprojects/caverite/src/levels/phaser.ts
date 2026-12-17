import Phaser from "phaser";

import { darkenCaveBackdropPixels } from "@/levels/caveBackdropColor";
import {
  CAVE_BACKDROP_PADDING_TILES,
  caveBackdropPaddedHeight,
  caveBackdropPaddedWidth,
  resolveLevelCaveBackdropTiles,
} from "@/levels/caveBackdropTiles";
import { createLevelFromTiled, TiledLevelError } from "@/levels/createLevelFromTiled";
import { resolveLevelForegroundTiles } from "@/levels/foregroundTiles";
import { resolveLevelOverlayTiles } from "@/levels/overlayTiles";
import {
  OUTSIDE_LEAF_DIRECTIONS,
  resolveLevelOutsideLeafTiles,
  type OutsideLeafDirection,
  type OutsideLeafTiles,
} from "@/levels/outsideLeafTiles";
import { expandTiledTilesetToCoverGids } from "@/levels/tiledTilesetCoverage";
import { resolveLevelVisualTiles, seedFromString } from "@/levels/tileVariants";
import {
  CAVE_BACKDROP_LAYER_NAME,
  CAVE_BACKDROP_TILE_DEPTH,
  FOREGROUND_LAYER_NAME,
  FOREGROUND_TILE_DEPTH,
  OUTSIDE_LEAF_DOWN_LAYER_NAME,
  OUTSIDE_LEAF_LEFT_LAYER_NAME,
  OUTSIDE_LEAF_RIGHT_LAYER_NAME,
  OUTSIDE_LEAF_TILE_DEPTH,
  OUTSIDE_LEAF_UP_LAYER_NAME,
  OVERLAY_LAYER_NAME,
  OVERLAY_TILE_DEPTH,
} from "@/levels/tileLayers";
import { TILESET_COSMETIC_VARIANTS } from "@/levels/tilesetVariants.generated";
import type { LevelData } from "@/levels/types";

export {
  CAVE_BACKDROP_LAYER_NAME,
  CAVE_BACKDROP_TILE_DEPTH,
  FOREGROUND_LAYER_NAME,
  FOREGROUND_TILE_DEPTH,
  OUTSIDE_LEAF_DOWN_LAYER_NAME,
  OUTSIDE_LEAF_LEFT_LAYER_NAME,
  OUTSIDE_LEAF_RIGHT_LAYER_NAME,
  OUTSIDE_LEAF_TILE_DEPTH,
  OUTSIDE_LEAF_UP_LAYER_NAME,
  OVERLAY_LAYER_NAME,
  OVERLAY_TILE_DEPTH,
  EVENING_PARALLAX_DEPTH,
} from "@/levels/tileLayers";

const CAVE_BACKDROP_TILESET_SUFFIX = "-cave-backdrop";

export interface TilemapDisplayOptions {
  readonly mapKey: string;
  readonly textureKey: string;
  readonly layerName?: string;
  readonly tilesetName?: string;
}

export interface TilemapDisplay {
  readonly map: Phaser.Tilemaps.Tilemap;
  readonly layer: Phaser.Tilemaps.TilemapLayer;
  readonly caveBackdropLayer: Phaser.Tilemaps.TilemapLayer;
  readonly foregroundLayer: Phaser.Tilemaps.TilemapLayer;
  readonly overlayLayer: Phaser.Tilemaps.TilemapLayer;
  readonly outsideLeafLayers: Record<
    OutsideLeafDirection,
    Phaser.Tilemaps.TilemapLayer
  >;
  readonly tileset: Phaser.Tilemaps.Tileset;
  readonly visualTiles: readonly number[];
  readonly caveBackdropTiles: readonly number[];
  readonly foregroundTiles: readonly number[];
  readonly overlayTiles: readonly number[];
  readonly outsideLeafTiles: OutsideLeafTiles;
  readonly width: number;
  readonly height: number;
  readonly caveBackdropWidth: number;
  readonly firstGid: number;
}

const OUTSIDE_LEAF_LAYER_NAMES: Record<OutsideLeafDirection, string> = {
  up: OUTSIDE_LEAF_UP_LAYER_NAME,
  down: OUTSIDE_LEAF_DOWN_LAYER_NAME,
  left: OUTSIDE_LEAF_LEFT_LAYER_NAME,
  right: OUTSIDE_LEAF_RIGHT_LAYER_NAME,
};

function syncOutsideLeafVisuals(
  layers: Record<OutsideLeafDirection, Phaser.Tilemaps.TilemapLayer>,
  tiles: OutsideLeafTiles,
  width: number,
): void {
  for (const direction of OUTSIDE_LEAF_DIRECTIONS) {
    syncTilemapVisuals(layers[direction], tiles[direction], width);
  }
}

export function cachedTiledData(scene: Phaser.Scene, mapKey: string): unknown {
  const cached: unknown = scene.cache.tilemap.get(mapKey);
  if (typeof cached !== "object" || cached === null || !("data" in cached)) {
    throw new TiledLevelError(`No Tiled map is cached under key "${mapKey}"`);
  }

  return cached.data;
}

export function syncTilemapVisuals(
  layer: Phaser.Tilemaps.TilemapLayer,
  visualTiles: readonly number[],
  width: number,
): void {
  for (let index = 0; index < visualTiles.length; index += 1) {
    const visualGid = visualTiles[index] ?? 0;
    const x = index % width;
    const y = Math.floor(index / width);
    if (visualGid === 0) {
      layer.removeTileAt(x, y);
      continue;
    }

    let tile = layer.getTileAt(x, y);
    if (tile === null) {
      tile = layer.putTileAt(1, x, y);
    }
    if (tile !== null) {
      tile.index = visualGid;
      tile.visible = true;
    }
  }
}

function resizeTilemapLayer(
  layer: Phaser.Tilemaps.TilemapLayer,
  width: number,
  height: number,
): void {
  const layerData = layer.layer;
  if (layerData.width === width && layerData.height === height) {
    return;
  }

  const tileWidth = layerData.tileWidth;
  const tileHeight = layerData.tileHeight;
  const baseWidth = layerData.baseTileWidth;
  const baseHeight = layerData.baseTileHeight;
  const data: Phaser.Tilemaps.Tile[][] = [];
  for (let y = 0; y < height; y += 1) {
    const row: Phaser.Tilemaps.Tile[] = [];
    for (let x = 0; x < width; x += 1) {
      row.push(
        new Phaser.Tilemaps.Tile(
          layerData,
          -1,
          x,
          y,
          tileWidth,
          tileHeight,
          baseWidth,
          baseHeight,
        ),
      );
    }
    data.push(row);
  }

  layerData.data = data;
  layerData.width = width;
  layerData.height = height;
  layerData.widthInPixels = width * baseWidth;
  layerData.heightInPixels = height * baseHeight;
  layer.setSize(width * tileWidth, height * tileHeight);
}

export function syncEditedTilemapDisplay(
  display: TilemapDisplay,
  level: Pick<LevelData, "tileLayer" | "tileSize">,
  tiles: {
    readonly visualTiles: readonly number[];
    readonly caveBackdropTiles: readonly number[];
    readonly foregroundTiles: readonly number[];
    readonly overlayTiles: readonly number[];
    readonly outsideLeafTiles: OutsideLeafTiles;
  },
): TilemapDisplay {
  const width = level.tileLayer.width;
  const height = level.tileLayer.height;
  const padding = CAVE_BACKDROP_PADDING_TILES;
  const caveBackdropWidth = caveBackdropPaddedWidth(width, padding);
  const caveBackdropHeight = caveBackdropPaddedHeight(height, padding);

  resizeTilemapLayer(display.layer, width, height);
  resizeTilemapLayer(display.caveBackdropLayer, caveBackdropWidth, caveBackdropHeight);
  resizeTilemapLayer(display.foregroundLayer, width, height);
  resizeTilemapLayer(display.overlayLayer, width, height);
  for (const direction of OUTSIDE_LEAF_DIRECTIONS) {
    resizeTilemapLayer(display.outsideLeafLayers[direction], width, height);
  }

  display.map.width = width;
  display.map.height = height;
  display.map.widthInPixels = width * level.tileSize;
  display.map.heightInPixels = height * level.tileSize;

  syncTilemapVisuals(display.layer, tiles.visualTiles, width);
  syncTilemapVisuals(display.caveBackdropLayer, tiles.caveBackdropTiles, caveBackdropWidth);
  syncTilemapVisuals(display.foregroundLayer, tiles.foregroundTiles, width);
  syncTilemapVisuals(display.overlayLayer, tiles.overlayTiles, width);
  syncOutsideLeafVisuals(display.outsideLeafLayers, tiles.outsideLeafTiles, width);

  return {
    ...display,
    visualTiles: tiles.visualTiles,
    caveBackdropTiles: tiles.caveBackdropTiles,
    foregroundTiles: tiles.foregroundTiles,
    overlayTiles: tiles.overlayTiles,
    outsideLeafTiles: tiles.outsideLeafTiles,
    width,
    height,
    caveBackdropWidth,
  };
}

export function replaceCachedTiledData(
  scene: Phaser.Scene,
  mapKey: string,
  document: unknown,
): void {
  const cached: unknown = scene.cache.tilemap.get(mapKey);
  if (typeof cached !== "object" || cached === null || !("data" in cached)) {
    throw new TiledLevelError(`No Tiled map is cached under key "${mapKey}"`);
  }

  const record = cached as { data: unknown };
  const clone = structuredClone(document);
  expandTiledTilesetToCoverGids(clone);
  record.data = clone;
}

export function createLevelFromTilemapCache(scene: Phaser.Scene, mapKey: string): LevelData {
  return createLevelFromTiled(cachedTiledData(scene, mapKey));
}

function createDecorationLayer(
  map: Phaser.Tilemaps.Tilemap,
  tileset: Phaser.Tilemaps.Tileset,
  name: string,
  depth: number,
  width: number,
  height: number,
  tileSize: number,
  originX = 0,
  originY = 0,
): Phaser.Tilemaps.TilemapLayer {
  const layer = map.createBlankLayer(
    name,
    tileset,
    originX,
    originY,
    width,
    height,
    tileSize,
    tileSize,
  );
  if (layer === null) {
    throw new TiledLevelError(`Tile layer "${name}" could not be created`);
  }
  layer.setDepth(depth);
  return layer;
}

function caveBackdropTextureKey(sourceKey: string): string {
  return `${sourceKey}${CAVE_BACKDROP_TILESET_SUFFIX}`;
}

function sourceImageSize(
  image: HTMLImageElement | HTMLCanvasElement,
): { readonly width: number; readonly height: number } {
  if (image instanceof HTMLImageElement) {
    return {
      width: image.naturalWidth || image.width,
      height: image.naturalHeight || image.height,
    };
  }
  return { width: image.width, height: image.height };
}

function ensureCaveBackdropTilesetTexture(
  scene: Phaser.Scene,
  sourceKey: string,
): string {
  const displayKey = caveBackdropTextureKey(sourceKey);
  if (scene.textures.exists(displayKey)) {
    return displayKey;
  }
  if (!scene.textures.exists(sourceKey)) {
    throw new TiledLevelError(`Texture "${sourceKey}" is not loaded`);
  }

  const sourceImage = scene.textures.get(sourceKey).getSourceImage();
  if (
    !(sourceImage instanceof HTMLImageElement) &&
    !(sourceImage instanceof HTMLCanvasElement)
  ) {
    throw new TiledLevelError("Cave backdrop tileset source is not an image");
  }

  const { width, height } = sourceImageSize(sourceImage);
  const canvasTexture = scene.textures.createCanvas(displayKey, width, height);
  if (canvasTexture === null) {
    throw new TiledLevelError("Cave backdrop tileset canvas could not be created");
  }

  const ctx = canvasTexture.getContext();
  ctx.drawImage(sourceImage, 0, 0);
  const imageData = ctx.getImageData(0, 0, width, height);
  darkenCaveBackdropPixels(imageData.data);
  ctx.putImageData(imageData, 0, 0);
  canvasTexture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  canvasTexture.refresh();
  return displayKey;
}

function createCaveBackdropTileset(
  scene: Phaser.Scene,
  source: Phaser.Tilemaps.Tileset,
  sourceTextureKey: string,
): Phaser.Tilemaps.Tileset {
  const textureKey = ensureCaveBackdropTilesetTexture(scene, sourceTextureKey);
  const tileset = new Phaser.Tilemaps.Tileset(
    `${source.name}${CAVE_BACKDROP_TILESET_SUFFIX}`,
    source.firstgid,
    source.tileWidth,
    source.tileHeight,
    source.tileMargin,
    source.tileSpacing,
  );
  tileset.setImage(scene.textures.get(textureKey));
  return tileset;
}

export function addTilemapDisplay(
  scene: Phaser.Scene,
  options: TilemapDisplayOptions,
): TilemapDisplay {
  expandTiledTilesetToCoverGids(cachedTiledData(scene, options.mapKey));
  const level = createLevelFromTilemapCache(scene, options.mapKey);
  const map = scene.make.tilemap({ key: options.mapKey });
  const tilesetName = options.tilesetName ?? level.tileset.name;
  const layerName = options.layerName ?? level.tileLayer.name;
  const tileset = map.addTilesetImage(tilesetName, options.textureKey);
  if (tileset === null) {
    throw new TiledLevelError(
      `Tileset "${tilesetName}" could not use texture "${options.textureKey}"`,
    );
  }

  const layer = map.createLayer(layerName, tileset, 0, 0);
  if (layer === null) {
    throw new TiledLevelError(`Tile layer "${layerName}" could not be rendered`);
  }

  // Direct index assignment avoids Phaser consulting the editor-only tile count.
  const seed = seedFromString(options.mapKey);
  const visualTiles = resolveLevelVisualTiles(
    level,
    TILESET_COSMETIC_VARIANTS,
    seed,
  );
  syncTilemapVisuals(layer, visualTiles, level.tileLayer.width);

  const caveBackdropWidth = caveBackdropPaddedWidth(
    level.tileLayer.width,
    CAVE_BACKDROP_PADDING_TILES,
  );
  const caveOrigin = -CAVE_BACKDROP_PADDING_TILES * level.tileSize;
  const caveBackdropLayer = createDecorationLayer(
    map,
    createCaveBackdropTileset(scene, tileset, options.textureKey),
    CAVE_BACKDROP_LAYER_NAME,
    CAVE_BACKDROP_TILE_DEPTH,
    caveBackdropWidth,
    caveBackdropPaddedHeight(level.tileLayer.height, CAVE_BACKDROP_PADDING_TILES),
    level.tileSize,
    caveOrigin,
    caveOrigin,
  );
  caveBackdropLayer.setCullPadding(
    CAVE_BACKDROP_PADDING_TILES,
    CAVE_BACKDROP_PADDING_TILES,
  );
  const caveBackdropTiles = resolveLevelCaveBackdropTiles(
    level,
    TILESET_COSMETIC_VARIANTS,
    seed,
  );
  syncTilemapVisuals(caveBackdropLayer, caveBackdropTiles, caveBackdropWidth);

  const foregroundLayer = createDecorationLayer(
    map,
    tileset,
    FOREGROUND_LAYER_NAME,
    FOREGROUND_TILE_DEPTH,
    level.tileLayer.width,
    level.tileLayer.height,
    level.tileSize,
  );
  const foregroundTiles = resolveLevelForegroundTiles(
    level,
    TILESET_COSMETIC_VARIANTS,
    seed,
  );
  syncTilemapVisuals(foregroundLayer, foregroundTiles, level.tileLayer.width);

  const overlayLayer = createDecorationLayer(
    map,
    tileset,
    OVERLAY_LAYER_NAME,
    OVERLAY_TILE_DEPTH,
    level.tileLayer.width,
    level.tileLayer.height,
    level.tileSize,
  );
  const overlayTiles = resolveLevelOverlayTiles(
    level,
    TILESET_COSMETIC_VARIANTS,
    seed,
  );
  syncTilemapVisuals(overlayLayer, overlayTiles, level.tileLayer.width);

  const outsideLeafLayers = {} as Record<
    OutsideLeafDirection,
    Phaser.Tilemaps.TilemapLayer
  >;
  for (const direction of OUTSIDE_LEAF_DIRECTIONS) {
    outsideLeafLayers[direction] = createDecorationLayer(
      map,
      tileset,
      OUTSIDE_LEAF_LAYER_NAMES[direction],
      OUTSIDE_LEAF_TILE_DEPTH,
      level.tileLayer.width,
      level.tileLayer.height,
      level.tileSize,
    );
  }
  const outsideLeafTiles = resolveLevelOutsideLeafTiles(
    level,
    TILESET_COSMETIC_VARIANTS,
    seed,
  );
  syncOutsideLeafVisuals(
    outsideLeafLayers,
    outsideLeafTiles,
    level.tileLayer.width,
  );

  return {
    map,
    layer,
    caveBackdropLayer,
    foregroundLayer,
    overlayLayer,
    outsideLeafLayers,
    tileset,
    visualTiles,
    caveBackdropTiles,
    foregroundTiles,
    overlayTiles,
    outsideLeafTiles,
    width: level.tileLayer.width,
    height: level.tileLayer.height,
    caveBackdropWidth,
    firstGid: level.tileset.firstGid,
  };
}
