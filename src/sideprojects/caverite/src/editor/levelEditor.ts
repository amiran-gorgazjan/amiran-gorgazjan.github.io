import {
  applyCommand,
  commitObjectPatches,
  commitObjectsAdded,
  commitObjectsRemoved,
  commitObjectsReplaced,
  commitPatches,
  commitSelectionMove,
  createEditorHistory,
  historyIsDirty,
  markHistorySaved,
  recordPatch,
  redoHistory,
  revertCommand,
  undoHistory,
  type EditorHistory,
  type ObjectPatch,
  type SelectionMoveCommand,
  type TileEditorCommand,
  type TilePatch,
} from "@/editor/history";
import {
  combineExtents,
  cropTileData,
  expandTileData,
  extentChanged,
  extentToIncludeCells,
  originDeltaFromPad,
  remapTileCell,
  remapTilePatches,
  type EditorOriginDelta,
  type MapExtentChange,
} from "@/editor/mapExtent";
import { isLevelMapUrl } from "@/editor/mapUrl";
import {
  addMapObjects,
  applyObjectPatches,
  findEnemyAt,
  findEnemyForRoute,
  findMapObjectRecord,
  findMapObjectsInRect,
  findRouteForEnemy,
  findRouteVertexHit,
  hitTestMapObject,
  isEnemyMapObject,
  linkedObjectIds,
  listMapObjects,
  mapObjectDisplayRect,
  nextMapObjectId,
  removeMapObjects,
  replaceMapObjects,
  setMapObjectPositions,
  snapToTileCenter,
  snapToTileGrid,
  translateMapObjects,
  type MapObjectRef,
} from "@/editor/objects";
import {
  EDITOR_PALETTE,
  editorToolGid,
  isEditorObjectTool,
  isEditorTileTool,
  type EditorObjectToolId,
  type EditorTileToolId,
  type EditorToolId,
} from "@/editor/palette";
import { groundPipeGidForNeighbors } from "@/editor/groundPipeMount";
import { spikeGidAgainstNearestWall } from "@/editor/spikeMount";
import { resolveLevelCaveBackdropTiles } from "@/levels/caveBackdropTiles";
import { createLevelFromTiled, TiledLevelError } from "@/levels/createLevelFromTiled";
import { resolveLevelForegroundTiles } from "@/levels/foregroundTiles";
import {
  resolveLevelOutsideLeafTiles,
  type OutsideLeafTiles,
} from "@/levels/outsideLeafTiles";
import { resolveLevelOverlayTiles } from "@/levels/overlayTiles";
import { resolveLevelVisualTiles, seedFromString } from "@/levels/tileVariants";
import { expandTiledTilesetToCoverGids } from "@/levels/tiledTilesetCoverage";
import { TILESET_COSMETIC_VARIANTS } from "@/levels/tilesetVariants.generated";
import {
  isGroundPipeTileGid,
  isSpikeTileGid,
  nextGroundPipeGid,
  nextSpikeGid,
} from "@/levels/tiles";
import type { LevelData } from "@/levels/types";

export {
  EDITOR_PALETTE,
  editorToolGid,
  isEditorObjectTool,
  isEditorTileTool,
  type EditorObjectToolId,
  type EditorTileToolId,
  type EditorToolId,
};

export interface TileCell {
  readonly x: number;
  readonly y: number;
}

export interface EditorSelection {
  readonly tiles: readonly TileCell[];
  readonly objectIds: readonly number[];
}

export interface EditorSelectionDrag {
  readonly startX: number;
  readonly startY: number;
  readonly currentX: number;
  readonly currentY: number;
  readonly additive: boolean;
  readonly base: EditorSelection;
}

export interface EditorSelectionRect {
  readonly left: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
}

export interface EditorSelectionMoveGrab {
  readonly objectId: number;
  readonly fromX: number;
  readonly fromY: number;
}

export interface EditorSelectionMove {
  readonly startX: number;
  readonly startY: number;
  readonly currentX: number;
  readonly currentY: number;
  readonly deltaTilesX: number;
  readonly deltaTilesY: number;
  readonly baseDocument: unknown;
  readonly baseData: readonly number[];
  readonly baseWidth: number;
  readonly baseHeight: number;
  readonly baseTiles: readonly (TileCell & { readonly gid: number })[];
  readonly baseGrabs: readonly EditorSelectionMoveGrab[];
}

const EMPTY_EDITOR_SELECTION: EditorSelection = { tiles: [], objectIds: [] };

export const EDITOR_MIN_BRUSH_SIZE = 1;
export const EDITOR_MAX_BRUSH_SIZE = 6;

/**
 * Block tiles that support an NxN paint brush (ground, scaffolding, trunks,
 * leaves, ice, crumble). Spikes and ground pipes stay single-cell so their
 * orientation stays predictable; springs/enemies place whole objects.
 */
export function isBrushableEditorTool(
  toolId: EditorToolId,
): toolId is EditorTileToolId {
  return (
    toolId === "ground" ||
    toolId === "scaffolding" ||
    toolId === "treeTrunk" ||
    toolId === "treeLeaves" ||
    toolId === "ice" ||
    toolId === "crumble"
  );
}

export function clampEditorBrushSize(size: number): number {
  if (!Number.isFinite(size)) {
    return EDITOR_MIN_BRUSH_SIZE;
  }
  return Math.min(
    EDITOR_MAX_BRUSH_SIZE,
    Math.max(EDITOR_MIN_BRUSH_SIZE, Math.floor(size)),
  );
}

export interface EditorObjectGrab {
  readonly objectId: number;
  readonly fromX: number;
  readonly fromY: number;
  readonly offsetX: number;
  readonly offsetY: number;
}

export type EditorObjectDrag =
  | { readonly kind: "miss" }
  | { readonly kind: "move"; readonly grabs: readonly EditorObjectGrab[] };

export interface EditorRouteDrag {
  /** `route` is ⌘/Ctrl-drag defining a new patrol; `vertex` drags a route tip. */
  readonly kind: "vertex" | "route";
  readonly routeId: number;
  readonly vertexIndex: number;
  readonly enemyId: number | null;
  readonly beforeRoute: Record<string, unknown>;
  readonly beforeEnemy: Record<string, unknown> | null;
}

export interface LevelEditorState {
  readonly enabled: boolean;
  readonly selectedToolId: EditorToolId;
  readonly brushSize: number;
  readonly dirty: boolean;
  readonly mapUrl: string;
  readonly level: LevelData;
  readonly visualTiles: readonly number[];
  readonly caveBackdropTiles: readonly number[];
  readonly foregroundTiles: readonly number[];
  readonly overlayTiles: readonly number[];
  readonly outsideLeafTiles: OutsideLeafTiles;
  readonly document: unknown;
  readonly strokeCell: TileCell | null;
  readonly cycleStroke: boolean;
  readonly strokePatches: readonly TilePatch[];
  readonly strokeExtent: MapExtentChange | null;
  readonly originDelta: EditorOriginDelta;
  readonly objectDrag: EditorObjectDrag | null;
  readonly routeDrag: EditorRouteDrag | null;
  readonly selection: EditorSelection;
  readonly selectionDrag: EditorSelectionDrag | null;
  readonly selectionMove: EditorSelectionMove | null;
  readonly history: EditorHistory;
}

function asRecord(value: unknown, path: string): Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    throw new TiledLevelError(`${path} must be an object`);
  }
  return value as Record<string, unknown>;
}

function findTileLayer(document: unknown): Record<string, unknown> {
  const map = asRecord(document, "map");
  const layers = map["layers"];
  if (!Array.isArray(layers)) {
    throw new TiledLevelError("map.layers must be an array");
  }

  for (const layer of layers) {
    if (typeof layer !== "object" || layer === null || Array.isArray(layer)) {
      continue;
    }
    const candidate = layer as Record<string, unknown>;
    if (candidate["type"] === "tilelayer") {
      return candidate;
    }
  }

  throw new TiledLevelError("Missing tile layer");
}

function replaceTileData(
  document: unknown,
  data: readonly number[],
): unknown {
  const clone: unknown = structuredClone(document);
  findTileLayer(clone)["data"] = [...data];
  return clone;
}

function replaceTileGrid(
  document: unknown,
  data: readonly number[],
  width: number,
  height: number,
): unknown {
  const clone: unknown = structuredClone(document);
  const map = asRecord(clone, "map");
  map["width"] = width;
  map["height"] = height;
  const layer = findTileLayer(clone);
  layer["data"] = [...data];
  layer["width"] = width;
  layer["height"] = height;
  return clone;
}

function derive(
  document: unknown,
  mapUrl: string,
): Pick<
  LevelEditorState,
  | "level"
  | "visualTiles"
  | "caveBackdropTiles"
  | "foregroundTiles"
  | "overlayTiles"
  | "outsideLeafTiles"
  | "document"
  | "mapUrl"
> {
  const level = createLevelFromTiled(document);
  const seed = seedFromString(mapUrl);
  return {
    document,
    mapUrl,
    level,
    visualTiles: resolveLevelVisualTiles(
      level,
      TILESET_COSMETIC_VARIANTS,
      seed,
    ),
    caveBackdropTiles: resolveLevelCaveBackdropTiles(
      level,
      TILESET_COSMETIC_VARIANTS,
      seed,
    ),
    foregroundTiles: resolveLevelForegroundTiles(
      level,
      TILESET_COSMETIC_VARIANTS,
      seed,
    ),
    overlayTiles: resolveLevelOverlayTiles(
      level,
      TILESET_COSMETIC_VARIANTS,
      seed,
    ),
    outsideLeafTiles: resolveLevelOutsideLeafTiles(
      level,
      TILESET_COSMETIC_VARIANTS,
      seed,
    ),
  };
}

function worldToTile(
  worldX: number,
  worldY: number,
  tileSize: number,
): TileCell | null {
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return null;
  }
  return {
    x: Math.floor(worldX / tileSize),
    y: Math.floor(worldY / tileSize),
  };
}

function cellsAlong(from: TileCell, to: TileCell): readonly TileCell[] {
  const cells: TileCell[] = [];
  const deltaX = Math.abs(to.x - from.x);
  const deltaY = Math.abs(to.y - from.y);
  const stepX = from.x < to.x ? 1 : -1;
  const stepY = from.y < to.y ? 1 : -1;
  let error = deltaX - deltaY;
  let x = from.x;
  let y = from.y;

  for (;;) {
    cells.push({ x, y });
    if (x === to.x && y === to.y) {
      break;
    }
    const doubled = 2 * error;
    if (doubled > -deltaY) {
      error -= deltaY;
      x += stepX;
    }
    if (doubled < deltaX) {
      error += deltaX;
      y += stepY;
    }
  }

  return cells;
}

function inBounds(
  cell: TileCell,
  width: number,
  height: number,
): boolean {
  return cell.x >= 0 && cell.y >= 0 && cell.x < width && cell.y < height;
}

export function createLevelEditor(
  source: unknown,
  mapUrl: string,
): LevelEditorState {
  if (!isLevelMapUrl(mapUrl)) {
    throw new TiledLevelError(`mapUrl is not a Tiled level path: ${mapUrl}`);
  }

  const document: unknown = structuredClone(source);
  return {
    enabled: false,
    selectedToolId: "cursor",
    brushSize: EDITOR_MIN_BRUSH_SIZE,
    dirty: false,
    strokeCell: null,
    cycleStroke: false,
    strokePatches: [],
    objectDrag: null,
    routeDrag: null,
    selection: EMPTY_EDITOR_SELECTION,
    selectionDrag: null,
    selectionMove: null,
    history: createEditorHistory(),
    strokeExtent: null,
    originDelta: { x: 0, y: 0 },
    ...derive(document, mapUrl),
  };
}

export function toggleLevelEditor(state: LevelEditorState): LevelEditorState {
  const committed = endEditorStroke(state);
  return {
    ...committed,
    enabled: !committed.enabled,
  };
}

export function selectEditorTool(
  state: LevelEditorState,
  toolId: EditorToolId,
): LevelEditorState {
  if (state.selectedToolId === toolId) {
    return state;
  }
  const committed = endEditorStroke(state);
  return {
    ...committed,
    selectedToolId: toolId,
  };
}

export function setEditorBrushSize(
  state: LevelEditorState,
  size: number,
): LevelEditorState {
  const brushSize = clampEditorBrushSize(size);
  if (brushSize === state.brushSize) {
    return state;
  }
  return { ...state, brushSize };
}

export function changeEditorBrushSize(
  state: LevelEditorState,
  delta: number,
): LevelEditorState {
  if (!Number.isFinite(delta) || delta === 0) {
    return state;
  }
  return setEditorBrushSize(state, state.brushSize + Math.trunc(delta));
}

export function endEditorStroke(state: LevelEditorState): LevelEditorState {
  const committed = commitStroke(state);
  if (
    committed.strokeCell === null &&
    !committed.cycleStroke &&
    committed.strokeExtent === null &&
    committed.objectDrag === null &&
    committed.routeDrag === null &&
    committed.selectionDrag === null &&
    committed.selectionMove === null &&
    committed.originDelta.x === 0 &&
    committed.originDelta.y === 0
  ) {
    return committed;
  }
  return {
    ...committed,
    strokeCell: null,
    cycleStroke: false,
    strokeExtent: null,
    originDelta: { x: 0, y: 0 },
    objectDrag: null,
    routeDrag: null,
    selectionDrag: null,
    selectionMove: null,
  };
}

export function paintEditorWorld(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
  erase: boolean,
  cycle = false,
): LevelEditorState {
  const toolId = state.selectedToolId;
  if (!state.enabled || !isEditorTileTool(toolId)) {
    return state;
  }

  const { tileSize, tileLayer } = state.level;
  const cell = worldToTile(worldX, worldY, tileSize);
  if (cell === null) {
    return state;
  }
  if (state.cycleStroke) {
    return state;
  }

  if (
    cycle &&
    !erase &&
    (toolId === "spike" || toolId === "groundPipe") &&
    inBounds(cell, tileLayer.width, tileLayer.height)
  ) {
    const currentIndex = cell.y * tileLayer.width + cell.x;
    const currentGid = tileLayer.data[currentIndex] ?? 0;
    const nextGid = nextCycledTileGid(toolId, currentGid);
    if (nextGid !== null) {
      if (state.strokeCell !== null) {
        return state;
      }
      return cycleOrientedCell(state, cell, currentIndex, currentGid, nextGid);
    }
  }

  const path =
    state.strokeCell === null ? [cell] : cellsAlong(state.strokeCell, cell);
  const brushSize = isBrushableEditorTool(toolId)
    ? clampEditorBrushSize(state.brushSize)
    : 1;
  const stampFor = (step: TileCell): readonly TileCell[] => {
    if (brushSize <= 1) {
      return [step];
    }
    const stamped: TileCell[] = [];
    for (let dy = 0; dy < brushSize; dy += 1) {
      for (let dx = 0; dx < brushSize; dx += 1) {
        stamped.push({ x: step.x + dx, y: step.y + dy });
      }
    }
    return stamped;
  };
  const stampCells = path.flatMap(stampFor);
  const prepared = erase ? state : expandEditorForCells(state, stampCells);
  const padLeft = prepared === state ? 0 : prepared.originDelta.x;
  const padTop = prepared === state ? 0 : prepared.originDelta.y;
  const mappedPath = path.map((step) => remapTileCell(step, padLeft, padTop));
  const mappedCell = remapTileCell(cell, padLeft, padTop);
  const { width, height, data: layerData } = prepared.level.tileLayer;
  const data = [...layerData];
  let painted = false;
  let strokePatches = prepared.strokePatches;
  for (const step of mappedPath) {
    const brushCells = brushSize <= 1 ? [step] : stampFor(step);
    for (const brushCell of brushCells) {
      if (!inBounds(brushCell, width, height)) {
        continue;
      }
      const index = brushCell.y * width + brushCell.x;
      const previous = data[index] ?? 0;
      const gid = erase
        ? 0
        : gidForPaint(toolId, data, width, height, brushCell);
      if (previous === gid) {
        continue;
      }
      data[index] = gid;
      strokePatches = recordPatch(strokePatches, index, previous, gid);
      painted = true;
    }
  }

  if (!painted) {
    if (
      erase &&
      state.strokeCell === null &&
      !inBounds(mappedCell, width, height)
    ) {
      return state;
    }
    if (
      prepared.strokeCell !== null &&
      prepared.strokeCell.x === mappedCell.x &&
      prepared.strokeCell.y === mappedCell.y
    ) {
      return prepared;
    }
    return { ...prepared, strokeCell: mappedCell, originDelta: { x: 0, y: 0 } };
  }

  return withTileData(prepared, data, {
    dirty: true,
    strokeCell: mappedCell,
    strokePatches,
    originDelta: prepared === state ? { x: 0, y: 0 } : prepared.originDelta,
    strokeExtent: prepared.strokeExtent,
  });
}

function expandEditorForCells(
  state: LevelEditorState,
  cells: readonly TileCell[],
): LevelEditorState {
  const { width, height, data } = state.level.tileLayer;
  const extent = extentToIncludeCells(width, height, cells);
  if (!extentChanged(extent)) {
    return state;
  }

  const expanded = expandTileData(data, extent);
  const strokeExtent =
    state.strokeExtent === null
      ? extent
      : combineExtents(state.strokeExtent, extent);
  return withTileGrid(state, expanded, extent.toWidth, extent.toHeight, {
    dirty: true,
    strokeCell:
      state.strokeCell === null
        ? null
        : remapTileCell(state.strokeCell, extent.padLeft, extent.padTop),
    strokePatches: remapTilePatches(
      state.strokePatches,
      width,
      extent.padLeft,
      extent.padTop,
      extent.toWidth,
    ),
    strokeExtent,
    originDelta: originDeltaFromPad(extent.padLeft, extent.padTop),
  });
}

function nextCycledTileGid(
  toolId: EditorTileToolId,
  gid: number,
): number | null {
  if (toolId === "spike" && isSpikeTileGid(gid)) {
    return nextSpikeGid(gid);
  }
  if (toolId === "groundPipe" && isGroundPipeTileGid(gid)) {
    return nextGroundPipeGid(gid);
  }
  return null;
}

function cycleOrientedCell(
  state: LevelEditorState,
  cell: TileCell,
  index: number,
  currentGid: number,
  nextGid: number,
): LevelEditorState {
  const data = [...state.level.tileLayer.data];
  data[index] = nextGid;
  return withTileData(state, data, {
    dirty: true,
    strokeCell: cell,
    cycleStroke: true,
    strokePatches: recordPatch(state.strokePatches, index, currentGid, nextGid),
  });
}

export function dragEditorObject(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
): LevelEditorState {
  if (!state.enabled || state.selectedToolId !== "cursor") {
    return state;
  }
  if (state.routeDrag !== null || state.selectionDrag !== null || state.selectionMove !== null) {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.objectDrag?.kind === "miss") {
    return state;
  }

  const objects = listMapObjects(state.document);
  if (state.objectDrag === null) {
    const hit = hitTestMapObject(objects, worldX, worldY);
    if (hit === null) {
      return { ...state, objectDrag: { kind: "miss" } };
    }
    const grabs = linkedObjectIds(objects, hit.id).flatMap((objectId) => {
      const object = objects.find((candidate) => candidate.id === objectId);
      if (object === undefined) {
        return [];
      }
      return [
        {
          objectId: object.id,
          fromX: object.x,
          fromY: object.y,
          offsetX: object.x - worldX,
          offsetY: object.y - worldY,
        },
      ];
    });
    if (grabs.length === 0) {
      return { ...state, objectDrag: { kind: "miss" } };
    }
    return dragEditorObject(
      { ...state, objectDrag: { kind: "move", grabs } },
      worldX,
      worldY,
    );
  }

  const primary =
    state.objectDrag.grabs.find((grab) => {
      const object = objects.find((candidate) => candidate.id === grab.objectId);
      return object !== undefined && object.polyline === null;
    }) ?? state.objectDrag.grabs[0];
  if (primary === undefined) {
    return { ...state, objectDrag: { kind: "miss" } };
  }
  const tileSize = state.level.tileSize;
  const deltaX =
    snapToTileGrid(worldX + primary.offsetX, tileSize) - primary.fromX;
  const deltaY =
    snapToTileGrid(worldY + primary.offsetY, tileSize) - primary.fromY;
  const positions = state.objectDrag.grabs.map((grab) => ({
    id: grab.objectId,
    x: grab.fromX + deltaX,
    y: grab.fromY + deltaY,
  }));
  const unchanged = positions.every((position) => {
    const object = objects.find((candidate) => candidate.id === position.id);
    return object !== undefined && object.x === position.x && object.y === position.y;
  });
  if (unchanged) {
    return state;
  }

  return withDocument(state, setMapObjectPositions(state.document, positions), {
    dirty: true,
  });
}

function normalizeSelectionRect(
  startX: number,
  startY: number,
  currentX: number,
  currentY: number,
): EditorSelectionRect {
  return {
    left: Math.min(startX, currentX),
    top: Math.min(startY, currentY),
    right: Math.max(startX, currentX),
    bottom: Math.max(startY, currentY),
  };
}

function tilesInSelectionRect(
  data: readonly number[],
  width: number,
  height: number,
  tileSize: number,
  rect: EditorSelectionRect,
): TileCell[] {
  if (rect.right <= rect.left || rect.bottom <= rect.top) {
    return [];
  }
  const minCellX = Math.max(0, Math.floor(rect.left / tileSize));
  const maxCellX = Math.min(width - 1, Math.floor((rect.right - 1e-9) / tileSize));
  const minCellY = Math.max(0, Math.floor(rect.top / tileSize));
  const maxCellY = Math.min(height - 1, Math.floor((rect.bottom - 1e-9) / tileSize));
  if (maxCellX < minCellX || maxCellY < minCellY) {
    return [];
  }
  const tiles: TileCell[] = [];
  for (let y = minCellY; y <= maxCellY; y += 1) {
    for (let x = minCellX; x <= maxCellX; x += 1) {
      if ((data[y * width + x] ?? 0) !== 0) {
        tiles.push({ x, y });
      }
    }
  }
  return tiles;
}

function freshEditorSelection(
  state: LevelEditorState,
  rect: EditorSelectionRect,
): EditorSelection {
  const { width, height, data } = state.level.tileLayer;
  const tileSize = state.level.tileSize;
  return {
    tiles: tilesInSelectionRect(data, width, height, tileSize, rect),
    objectIds: [
      ...findMapObjectsInRect(listMapObjects(state.document), rect.left, rect.top, rect.right, rect.bottom),
    ],
  };
}

function mergeEditorSelections(base: EditorSelection, fresh: EditorSelection): EditorSelection {
  const tileKeys = new Set(base.tiles.map((cell) => cell.y * 100000 + cell.x));
  const tiles = [...base.tiles];
  for (const cell of fresh.tiles) {
    const key = cell.y * 100000 + cell.x;
    if (!tileKeys.has(key)) {
      tileKeys.add(key);
      tiles.push({ ...cell });
    }
  }
  tiles.sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y));
  const objectIds = [...new Set([...base.objectIds, ...fresh.objectIds])].sort((a, b) => a - b);
  return { tiles, objectIds };
}

function editorSelectionsEqual(first: EditorSelection, second: EditorSelection): boolean {
  if (first.objectIds.length !== second.objectIds.length || first.tiles.length !== second.tiles.length) {
    return false;
  }
  for (let index = 0; index < first.objectIds.length; index += 1) {
    if (first.objectIds[index] !== second.objectIds[index]) {
      return false;
    }
  }
  for (let index = 0; index < first.tiles.length; index += 1) {
    if (first.tiles[index]?.x !== second.tiles[index]?.x || first.tiles[index]?.y !== second.tiles[index]?.y) {
      return false;
    }
  }
  return true;
}

export function selectionDragBounds(state: LevelEditorState): EditorSelectionRect | null {
  if (state.selectionDrag === null) {
    return null;
  }
  return normalizeSelectionRect(
    state.selectionDrag.startX,
    state.selectionDrag.startY,
    state.selectionDrag.currentX,
    state.selectionDrag.currentY,
  );
}

export function clearEditorSelection(state: LevelEditorState): LevelEditorState {
  if (
    state.selectionDrag === null &&
    state.selectionMove === null &&
    state.selection.tiles.length === 0 &&
    state.selection.objectIds.length === 0
  ) {
    return state;
  }
  return { ...state, selection: EMPTY_EDITOR_SELECTION, selectionDrag: null, selectionMove: null };
}

/**
 * Marquee-selects tiles and objects on the cursor tool. A plain drag replaces
 * the selection; a Shift-drag (`additive`) unions with the selection from
 * press time so shrinking the box drops only fresh cells. Selects non-empty
 * tiles plus every object (including enemy patrol polylines) intersecting the
 * box. Kept separate from object/route drags so the next commit can move the
 * selection as a group.
 */
export function dragEditorSelection(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
  additive = false,
): LevelEditorState {
  if (!state.enabled || state.selectedToolId !== "cursor") {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.routeDrag !== null) {
    return state;
  }
  if (state.objectDrag?.kind === "move") {
    return state;
  }
  if (state.selectionMove !== null) {
    return state;
  }

  if (state.selectionDrag === null) {
    const base = additive ? state.selection : EMPTY_EDITOR_SELECTION;
    const rect = normalizeSelectionRect(worldX, worldY, worldX, worldY);
    const fresh = freshEditorSelection(state, rect);
    const selection = additive ? mergeEditorSelections(base, fresh) : fresh;
    // A press with no area selects nothing; additive keeps the base.
    if (additive && editorSelectionsEqual(selection, state.selection)) {
      return {
        ...state,
        selectionDrag: { startX: worldX, startY: worldY, currentX: worldX, currentY: worldY, additive, base },
        ...(state.objectDrag?.kind === "miss" ? { objectDrag: null } : {}),
      };
    }
    if (!additive && selection.tiles.length === 0 && selection.objectIds.length === 0 && state.selection.tiles.length === 0 && state.selection.objectIds.length === 0) {
      return {
        ...state,
        selectionDrag: { startX: worldX, startY: worldY, currentX: worldX, currentY: worldY, additive, base },
        ...(state.objectDrag?.kind === "miss" ? { objectDrag: null } : {}),
      };
    }
    return {
      ...state,
      selection,
      selectionDrag: { startX: worldX, startY: worldY, currentX: worldX, currentY: worldY, additive, base },
      ...(state.objectDrag?.kind === "miss" ? { objectDrag: null } : {}),
    };
  }

  const drag = state.selectionDrag;
  if (drag.currentX === worldX && drag.currentY === worldY) {
    return state;
  }
  const rect = normalizeSelectionRect(drag.startX, drag.startY, worldX, worldY);
  const fresh = freshEditorSelection(state, rect);
  const selection = drag.additive ? mergeEditorSelections(drag.base, fresh) : fresh;
  if (editorSelectionsEqual(selection, state.selection)) {
    if (drag.currentX === worldX && drag.currentY === worldY) {
      return state;
    }
    return { ...state, selectionDrag: { ...drag, currentX: worldX, currentY: worldY } };
  }
  return {
    ...state,
    selection,
    selectionDrag: { ...drag, currentX: worldX, currentY: worldY },
  };
}

/**
 * True when the press hits a selected tile cell or a selected object
 * (including enemy patrol lines via proximity). Linked enemy/route pairs
 * count together so grabbing either half starts a group move.
 */
export function isWorldInEditorSelection(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
): boolean {
  if (!state.enabled || state.selectedToolId !== "cursor") {
    return false;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return false;
  }
  if (state.selection.tiles.length === 0 && state.selection.objectIds.length === 0) {
    return false;
  }
  const tileSize = state.level.tileSize;
  const cell = worldToTile(worldX, worldY, tileSize);
  if (cell !== null) {
    for (const selected of state.selection.tiles) {
      if (selected.x === cell.x && selected.y === cell.y) {
        return true;
      }
    }
  }
  if (state.selection.objectIds.length > 0) {
    const objects = listMapObjects(state.document);
    const hit = hitTestMapObject(objects, worldX, worldY);
    if (hit !== null) {
      const selected = new Set(state.selection.objectIds);
      if (selected.has(hit.id)) {
        return true;
      }
      const hitLinked = new Set(linkedObjectIds(objects, hit.id));
      for (const id of selected) {
        if (hitLinked.has(id)) {
          return true;
        }
      }
      // Pressing a linked counterpart of a selected object also grabs the group.
      for (const id of selected) {
        if (linkedObjectIds(objects, id).includes(hit.id)) {
          return true;
        }
      }
    }
  }
  return false;
}

function selectionMoveObjectCells(
  baseDocument: unknown,
  grabs: readonly EditorSelectionMoveGrab[],
  deltaTilesX: number,
  deltaTilesY: number,
  tileSize: number,
): TileCell[] {
  if (grabs.length === 0) {
    return [];
  }
  const objects = listMapObjects(baseDocument);
  const byId = new Map(objects.map((object) => [object.id, object]));
  const cells: TileCell[] = [];
  const pushCell = (worldX: number, worldY: number): void => {
    cells.push({
      x: Math.floor(worldX / tileSize),
      y: Math.floor(worldY / tileSize),
    });
  };
  for (const grab of grabs) {
    const object = byId.get(grab.objectId);
    if (object === undefined) {
      continue;
    }
    const destX = grab.fromX + deltaTilesX * tileSize;
    const destY = grab.fromY + deltaTilesY * tileSize;
    if (object.polyline !== null && object.polyline.length > 0) {
      for (const point of object.polyline) {
        pushCell(destX + point.x, destY + point.y);
      }
      continue;
    }
    const display = mapObjectDisplayRect(object);
    const width = display.width;
    const height = display.height;
    const left = destX;
    const top = destY;
    const right = destX + Math.max(1, width);
    const bottom = destY + Math.max(1, height);
    const minX = Math.floor(left / tileSize);
    const maxX = Math.floor((right - 1e-9) / tileSize);
    const minY = Math.floor(top / tileSize);
    const maxY = Math.floor((bottom - 1e-9) / tileSize);
    for (let y = minY; y <= maxY; y += 1) {
      for (let x = minX; x <= maxX; x += 1) {
        cells.push({ x, y });
      }
    }
  }
  return cells;
}

interface SelectionMoveComputed {
  readonly extent: MapExtentChange;
  readonly expandedBase: number[];
  readonly nextData: number[];
  readonly tilePatches: TilePatch[];
  readonly finalPositions: readonly { readonly id: number; readonly x: number; readonly y: number }[];
  readonly nextTiles: TileCell[];
}

function computeSelectionMove(
  move: EditorSelectionMove,
  deltaTilesX: number,
  deltaTilesY: number,
  tileSize: number,
): SelectionMoveComputed {
  const tileDests = move.baseTiles.map((cell) => ({
    x: cell.x + deltaTilesX,
    y: cell.y + deltaTilesY,
    gid: cell.gid,
  }));
  const objectCells = selectionMoveObjectCells(
    move.baseDocument,
    move.baseGrabs,
    deltaTilesX,
    deltaTilesY,
    tileSize,
  );
  const extentCells: TileCell[] = [
    ...tileDests.map((cell) => ({ x: cell.x, y: cell.y })),
    ...objectCells,
  ];
  const extent = extentToIncludeCells(move.baseWidth, move.baseHeight, extentCells);
  const expandedBase = expandTileData(move.baseData, extent);
  const nextData = [...expandedBase];
  const padLeft = extent.padLeft;
  const padTop = extent.padTop;
  const toWidth = extent.toWidth;
  const destIndexToGid = new Map<number, number>();
  for (const dest of tileDests) {
    const remappedX = dest.x + padLeft;
    const remappedY = dest.y + padTop;
    if (remappedX < 0 || remappedY < 0 || remappedX >= toWidth || remappedY >= extent.toHeight) {
      continue;
    }
    destIndexToGid.set(remappedY * toWidth + remappedX, dest.gid);
  }
  const destIndices = new Set(destIndexToGid.keys());
  for (const source of move.baseTiles) {
    const remappedX = source.x + padLeft;
    const remappedY = source.y + padTop;
    const index = remappedY * toWidth + remappedX;
    if (!destIndices.has(index)) {
      nextData[index] = 0;
    }
  }
  for (const [index, gid] of destIndexToGid) {
    nextData[index] = gid;
  }
  const tilePatches: TilePatch[] = [];
  for (let index = 0; index < nextData.length; index += 1) {
    const from = expandedBase[index] ?? 0;
    const to = nextData[index] ?? 0;
    if (from !== to) {
      tilePatches.push({ index, from, to });
    }
  }
  const finalPositions = move.baseGrabs.map((grab) => ({
    id: grab.objectId,
    x: grab.fromX + padLeft * tileSize + deltaTilesX * tileSize,
    y: grab.fromY + padTop * tileSize + deltaTilesY * tileSize,
  }));
  const nextTiles = tileDests
    .map((dest) => ({ x: dest.x + padLeft, y: dest.y + padTop }))
    .sort((a, b) => (a.y === b.y ? a.x - b.x : a.y - b.y));
  return { extent, expandedBase, nextData, tilePatches, finalPositions, nextTiles };
}

function selectionMoveObjectPatches(state: LevelEditorState): readonly ObjectPatch[] {
  const move = state.selectionMove;
  if (move === null) {
    return [];
  }
  const padLeft = state.strokeExtent?.padLeft ?? 0;
  const padTop = state.strokeExtent?.padTop ?? 0;
  const tileSize = state.level.tileSize;
  const objects = listMapObjects(state.document);
  const patches: ObjectPatch[] = [];
  for (const grab of move.baseGrabs) {
    const object = objects.find((candidate) => candidate.id === grab.objectId);
    if (object === undefined) {
      continue;
    }
    const from = {
      x: grab.fromX + padLeft * tileSize,
      y: grab.fromY + padTop * tileSize,
    };
    const to = { x: object.x, y: object.y };
    if (from.x === to.x && from.y === to.y) {
      continue;
    }
    patches.push({ objectId: grab.objectId, from, to });
  }
  return patches;
}

/**
 * Drags the whole cursor selection with 16px grid snapping. Pressing on any
 * selected tile or object starts the move; anything else falls through to a
 * marquee. Tile sources are cut and pasted at the snapped delta (overwriting
 * destinations) while objects translate by the same delta. Dragging outside
 * the map grows it exactly like painting out of bounds. Committed atomically
 * as one `selectionMove` history entry on stroke end.
 */
export function dragEditorSelectionMove(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
): LevelEditorState {
  if (!state.enabled || state.selectedToolId !== "cursor") {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.routeDrag !== null || state.selectionDrag !== null) {
    return state;
  }
  if (state.objectDrag?.kind === "move") {
    return state;
  }

  const tileSize = state.level.tileSize;

  if (state.selectionMove === null) {
    if (!isWorldInEditorSelection(state, worldX, worldY)) {
      return state;
    }
    const objects = listMapObjects(state.document);
    const expandedIds = new Set<number>(state.selection.objectIds);
    for (const id of state.selection.objectIds) {
      for (const linked of linkedObjectIds(objects, id)) {
        expandedIds.add(linked);
      }
    }
    const ids = [...expandedIds].sort((a, b) => a - b);
    const grabs: EditorSelectionMoveGrab[] = [];
    for (const id of ids) {
      const object = objects.find((candidate) => candidate.id === id);
      if (object === undefined) {
        continue;
      }
      grabs.push({ objectId: id, fromX: object.x, fromY: object.y });
    }
    const { width, height, data } = state.level.tileLayer;
    const baseTiles = state.selection.tiles.map((cell) => ({
      x: cell.x,
      y: cell.y,
      gid: data[cell.y * width + cell.x] ?? 0,
    }));
    if (baseTiles.length === 0 && grabs.length === 0) {
      return state;
    }
    const selection =
      ids.length === state.selection.objectIds.length &&
      ids.every((id, index) => id === state.selection.objectIds[index])
        ? state.selection
        : { tiles: state.selection.tiles, objectIds: ids };
    return {
      ...state,
      selection,
      ...(state.objectDrag?.kind === "miss" ? { objectDrag: null } : {}),
      selectionMove: {
        startX: worldX,
        startY: worldY,
        currentX: worldX,
        currentY: worldY,
        deltaTilesX: 0,
        deltaTilesY: 0,
        baseDocument: state.document,
        baseData: [...data],
        baseWidth: width,
        baseHeight: height,
        baseTiles,
        baseGrabs: grabs,
      },
    };
  }

  const move = state.selectionMove;
  const deltaTilesX = Math.round((worldX - move.startX) / tileSize);
  const deltaTilesY = Math.round((worldY - move.startY) / tileSize);
  if (deltaTilesX === move.deltaTilesX && deltaTilesY === move.deltaTilesY) {
    if (move.currentX === worldX && move.currentY === worldY) {
      return state;
    }
    return { ...state, selectionMove: { ...move, currentX: worldX, currentY: worldY } };
  }

  const computed = computeSelectionMove(move, deltaTilesX, deltaTilesY, tileSize);
  const oldPadLeft = state.strokeExtent?.padLeft ?? 0;
  const oldPadTop = state.strokeExtent?.padTop ?? 0;
  const extentChangedNow = extentChanged(computed.extent);
  const nextExtent = extentChangedNow ? computed.extent : null;
  const objectsUnchanged = computed.finalPositions.every((position) => {
    const base = move.baseGrabs.find((grab) => grab.objectId === position.id);
    if (base === undefined) {
      return false;
    }
    const expandedX = base.fromX + computed.extent.padLeft * tileSize;
    const expandedY = base.fromY + computed.extent.padTop * tileSize;
    return expandedX === position.x && expandedY === position.y;
  });
  // Delta changed but net content identical (e.g. uniform tiles shifting onto
  // themselves): keep tracking the drag without rebuilding the document.
  if (computed.tilePatches.length === 0 && objectsUnchanged && !extentChangedNow) {
    return {
      ...state,
      selectionMove: { ...move, currentX: worldX, currentY: worldY, deltaTilesX, deltaTilesY },
    };
  }

  let document = replaceTileGrid(
    move.baseDocument,
    computed.nextData,
    computed.extent.toWidth,
    computed.extent.toHeight,
  );
  document = translateMapObjects(
    document,
    computed.extent.padLeft * tileSize,
    computed.extent.padTop * tileSize,
  );
  if (computed.finalPositions.length > 0) {
    document = setMapObjectPositions(document, computed.finalPositions);
  }
  return withDocument(state, document, {
    dirty: true,
    strokePatches: computed.tilePatches,
    strokeExtent: nextExtent,
    originDelta: {
      x: computed.extent.padLeft - oldPadLeft,
      y: computed.extent.padTop - oldPadTop,
    },
    selection: { tiles: computed.nextTiles, objectIds: state.selection.objectIds },
    selectionMove: { ...move, currentX: worldX, currentY: worldY, deltaTilesX, deltaTilesY },
  });
}

const SPRING_UP_WIDTH_TILES = 2;
const SPRING_UP_HEIGHT_TILES = 1;
const SPRING_SIDE_WIDTH_TILES = 1;
const SPRING_SIDE_HEIGHT_TILES = 2;

type SpringFacing = "up" | "left" | "right";

function springFacingOf(object: MapObjectRef): SpringFacing {
  const raw = object.springDirection?.trim().toLowerCase();
  if (raw === "left" || raw === "right") {
    return raw;
  }
  return "up";
}

function nextSpringFacing(facing: SpringFacing): SpringFacing {
  if (facing === "up") {
    return "right";
  }
  if (facing === "right") {
    return "left";
  }
  return "up";
}

function springSizeForFacing(
  facing: SpringFacing,
  tileSize: number,
): { readonly width: number; readonly height: number } {
  if (facing === "up") {
    return {
      width: SPRING_UP_WIDTH_TILES * tileSize,
      height: SPRING_UP_HEIGHT_TILES * tileSize,
    };
  }
  return {
    width: SPRING_SIDE_WIDTH_TILES * tileSize,
    height: SPRING_SIDE_HEIGHT_TILES * tileSize,
  };
}

function isSpringObject(object: MapObjectRef): boolean {
  return object.name === "spring";
}

function springRecordWithFacing(
  record: Record<string, unknown>,
  facing: SpringFacing,
  x: number,
  y: number,
  width: number,
  height: number,
): Record<string, unknown> {
  const properties = Array.isArray(record["properties"])
    ? (record["properties"] as unknown[]).filter((property) => {
        if (
          typeof property !== "object" ||
          property === null ||
          Array.isArray(property)
        ) {
          return true;
        }
        const name = (property as Record<string, unknown>)["name"];
        return name !== "direction" && name !== "facing";
      })
    : [];
  return {
    ...record,
    x,
    y,
    width,
    height,
    properties: [
      ...properties,
      { name: "direction", type: "string", value: facing },
    ],
  };
}

/**
 * Places, rotates, or deletes the 2-block-wide spring unit. Left-click places
 * a new pad on empty space; ⌘/Ctrl-click rotates an existing pad clockwise
 * (up → right → left); right-click deletes. One action per stroke so drags
 * never spray pads. Moving stays on the cursor tool.
 */
export function clickEditorSpring(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
  erase: boolean,
  cycle = false,
): LevelEditorState {
  if (!state.enabled || state.selectedToolId !== "spring") {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.strokeCell !== null || state.cycleStroke) {
    return state;
  }

  const tileSize = state.level.tileSize;
  const cell = worldToTile(worldX, worldY, tileSize);
  if (cell === null) {
    return state;
  }
  const objects = listMapObjects(state.document);
  const hit = hitTestMapObject(objects, worldX, worldY);
  const springHit = hit !== null && isSpringObject(hit) ? hit : null;

  if (erase) {
    if (springHit === null) {
      return state;
    }
    const record = findMapObjectRecord(state.document, springHit.id);
    if (record === null) {
      return state;
    }
    const history = commitObjectsRemoved(state.history, [record]);
    return withDocument(state, removeMapObjects(state.document, [springHit.id]), {
      dirty: historyIsDirty(history),
      history,
      strokeCell: cell,
    });
  }

  if (cycle && springHit !== null) {
    const record = findMapObjectRecord(state.document, springHit.id);
    if (record === null) {
      return state;
    }
    const facing = nextSpringFacing(springFacingOf(springHit));
    const size = springSizeForFacing(facing, tileSize);
    const centerX = springHit.x + springHit.width / 2;
    const centerY = springHit.y + springHit.height / 2;
    const rotated = springRecordWithFacing(
      record,
      facing,
      snapToTileGrid(centerX - size.width / 2, tileSize),
      snapToTileGrid(centerY - size.height / 2, tileSize),
      size.width,
      size.height,
    );
    const history = commitObjectsReplaced(state.history, [record], [rotated]);
    return withDocument(state, replaceMapObjects(state.document, [rotated]), {
      dirty: historyIsDirty(history),
      history,
      strokeCell: cell,
      cycleStroke: true,
    });
  }

  if (hit !== null) {
    return state;
  }

  const size = springSizeForFacing("up", tileSize);
  const id = nextMapObjectId(state.document);
  const spring = {
    gid: 0,
    height: size.height,
    id,
    name: "spring",
    opacity: 1,
    properties: [{ name: "direction", type: "string", value: "up" }],
    rotation: 0,
    type: "",
    visible: true,
    width: size.width,
    x: Math.floor(worldX / tileSize) * tileSize,
    y: Math.floor(worldY / tileSize) * tileSize,
  };
  const history = commitObjectsAdded(state.history, [spring]);
  return withDocument(state, addMapObjects(state.document, [spring]), {
    dirty: historyIsDirty(history),
    history,
    strokeCell: cell,
  });
}

export const MANHOLE_WIDTH_TILES = 2;
export const MANHOLE_HEIGHT_TILE_FRACTION = 0.5;

export function manholeSize(tileSize: number): {
  readonly width: number;
  readonly height: number;
} {
  return {
    width: MANHOLE_WIDTH_TILES * tileSize,
    height: tileSize * MANHOLE_HEIGHT_TILE_FRACTION,
  };
}

function isManholeObject(object: MapObjectRef): boolean {
  return object.name === "manholeCover";
}

function manholePlacement(
  worldX: number,
  worldY: number,
  tileSize: number,
): { readonly x: number; readonly y: number } {
  const half = tileSize * MANHOLE_HEIGHT_TILE_FRACTION;
  return {
    x: Math.floor(worldX / tileSize) * tileSize,
    y: Math.floor(worldY / half) * half,
  };
}

/**
 * Places or deletes the 2-tiles-wide, half-tile-tall manhole lid.
 * Left-click places on empty space; right-click deletes. One action per
 * stroke so drags never spray lids. Moving stays on the cursor tool.
 */
export function clickEditorManhole(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
  erase: boolean,
): LevelEditorState {
  if (!state.enabled || state.selectedToolId !== "manhole") {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.strokeCell !== null || state.cycleStroke) {
    return state;
  }

  const tileSize = state.level.tileSize;
  const cell = worldToTile(worldX, worldY, tileSize);
  if (cell === null) {
    return state;
  }
  const objects = listMapObjects(state.document);
  const hit = hitTestMapObject(objects, worldX, worldY);
  const manholeHit = hit !== null && isManholeObject(hit) ? hit : null;

  if (erase) {
    if (manholeHit === null) {
      return state;
    }
    const record = findMapObjectRecord(state.document, manholeHit.id);
    if (record === null) {
      return state;
    }
    const history = commitObjectsRemoved(state.history, [record]);
    return withDocument(state, removeMapObjects(state.document, [manholeHit.id]), {
      dirty: historyIsDirty(history),
      history,
      strokeCell: cell,
    });
  }

  if (hit !== null) {
    return state;
  }

  const size = manholeSize(tileSize);
  const at = manholePlacement(worldX, worldY, tileSize);
  const id = nextMapObjectId(state.document);
  const manhole = {
    gid: 0,
    height: size.height,
    id,
    name: "manholeCover",
    opacity: 1,
    rotation: 0,
    type: "",
    visible: true,
    width: size.width,
    x: at.x,
    y: at.y,
  };
  const history = commitObjectsAdded(state.history, [manhole]);
  return withDocument(state, addMapObjects(state.document, [manhole]), {
    dirty: historyIsDirty(history),
    history,
    strokeCell: cell,
  });
}

function gidForPaint(
  toolId: EditorTileToolId,
  data: readonly number[],
  width: number,
  height: number,
  cell: TileCell,
): number {
  if (toolId === "spike") {
    return spikeGidAgainstNearestWall(data, width, height, cell.x, cell.y);
  }
  if (toolId === "groundPipe") {
    return groundPipeGidForNeighbors(data, width, height, cell.x, cell.y);
  }
  return editorToolGid(toolId);
}

export type EditorHoverPreview =
  | { readonly kind: "none" }
  | {
      readonly kind: "tiles";
      readonly cells: readonly (TileCell & { readonly gid: number })[];
    }
  | {
      readonly kind: "spring";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly kind: "manhole";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
    }
  | {
      readonly kind: "enemy";
      readonly x: number;
      readonly y: number;
      readonly width: number;
      readonly height: number;
      readonly routeFromX: number;
      readonly routeFromY: number;
      readonly routeToX: number;
      readonly routeToY: number;
    };

/**
 * 50%-opacity ghost for the tile/object the cursor would place right now.
 * Tile brushes return every covered cell with the GID that cell would paint
 * (so spikes and ground pipes preview their orientation); springs preview the default
 * 2×1 up pad and enemies preview the 1×1 body plus its default 1-tile
 * patrol. Cursor/selection and disabled editor return `none`.
 */
export function getEditorHoverPreview(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
): EditorHoverPreview {
  if (!state.enabled) {
    return { kind: "none" };
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return { kind: "none" };
  }
  const toolId = state.selectedToolId;
  const tileSize = state.level.tileSize;

  if (isEditorTileTool(toolId)) {
    const cell = worldToTile(worldX, worldY, tileSize);
    if (cell === null) {
      return { kind: "none" };
    }
    const brush = isBrushableEditorTool(toolId)
      ? clampEditorBrushSize(state.brushSize)
      : 1;
    const { width, height, data } = state.level.tileLayer;
    const cells: (TileCell & { gid: number })[] = [];
    for (let dy = 0; dy < brush; dy += 1) {
      for (let dx = 0; dx < brush; dx += 1) {
        const at = { x: cell.x + dx, y: cell.y + dy };
        cells.push({ ...at, gid: gidForPaint(toolId, data, width, height, at) });
      }
    }
    return { kind: "tiles", cells };
  }

  if (toolId === "spring") {
    const size = springSizeForFacing("up", tileSize);
    return {
      kind: "spring",
      x: Math.floor(worldX / tileSize) * tileSize,
      y: Math.floor(worldY / tileSize) * tileSize,
      width: size.width,
      height: size.height,
    };
  }

  if (toolId === "manhole") {
    const size = manholeSize(tileSize);
    const at = manholePlacement(worldX, worldY, tileSize);
    return {
      kind: "manhole",
      x: at.x,
      y: at.y,
      width: size.width,
      height: size.height,
    };
  }

  if (toolId === "enemy") {
    const x = Math.floor(worldX / tileSize) * tileSize;
    const y = Math.floor(worldY / tileSize) * tileSize;
    return {
      kind: "enemy",
      x,
      y,
      width: tileSize,
      height: tileSize,
      routeFromX: x + tileSize / 2,
      routeFromY: y + tileSize / 2,
      routeToX: x + tileSize / 2 + tileSize,
      routeToY: y + tileSize / 2,
    };
  }

  return { kind: "none" };
}

function readRecordNumber(record: Record<string, unknown>, key: string): number | null {
  const value = record[key];
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function readRecordPolyline(
  record: Record<string, unknown>,
): { readonly x: number; readonly y: number }[] | null {
  const value = record["polyline"];
  if (!Array.isArray(value) || value.length === 0) {
    return null;
  }
  const points: { readonly x: number; readonly y: number }[] = [];
  for (const point of value) {
    if (typeof point !== "object" || point === null || Array.isArray(point)) {
      return null;
    }
    const x = readRecordNumber(point as Record<string, unknown>, "x");
    const y = readRecordNumber(point as Record<string, unknown>, "y");
    if (x === null || y === null) {
      return null;
    }
    points.push({ x, y });
  }
  return points;
}

function snappedRouteWaypoints(
  routeX: number,
  routeY: number,
  polyline: readonly { readonly x: number; readonly y: number }[],
  tileSize: number,
): { readonly x: number; readonly y: number }[] {
  const snapped = polyline.map((point) => ({
    x: snapToTileCenter(routeX + point.x, tileSize),
    y: snapToTileCenter(routeY + point.y, tileSize),
  }));
  return snapped.filter(
    (point, index) =>
      index === 0 ||
      point.x !== snapped[index - 1]?.x ||
      point.y !== snapped[index - 1]?.y,
  );
}

function isValidRouteShape(
  routeX: number,
  routeY: number,
  polyline: readonly { readonly x: number; readonly y: number }[],
  tileSize: number,
): boolean {
  if (polyline.length < 2) {
    return false;
  }
  return snappedRouteWaypoints(routeX, routeY, polyline, tileSize).length >= 2;
}

function enemyIdsForHit(
  objects: readonly MapObjectRef[],
  hit: MapObjectRef,
): readonly number[] | null {
  if (isEnemyMapObject(hit)) {
    return linkedObjectIds(objects, hit.id);
  }
  if (hit.polyline !== null) {
    const enemy = findEnemyForRoute(objects, hit.id);
    if (enemy !== null) {
      return linkedObjectIds(objects, hit.id);
    }
  }
  return null;
}

/**
 * Places or deletes the basic patrolling enemy. Left-click on empty space
 * places a 1-tile enemy with a default 2-tile horizontal patrol; right-click
 * on an enemy or its route deletes the pair. One action per stroke so drags
 * never spray enemies. Patrol shaping stays on ⌘/Ctrl-drag and tip drags.
 */
export function clickEditorEnemy(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
  erase: boolean,
): LevelEditorState {
  if (!state.enabled || state.selectedToolId !== "enemy") {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.strokeCell !== null || state.cycleStroke || state.routeDrag !== null) {
    return state;
  }

  const tileSize = state.level.tileSize;
  const cell = worldToTile(worldX, worldY, tileSize);
  if (cell === null) {
    return state;
  }
  const objects = listMapObjects(state.document);
  const hit = hitTestMapObject(objects, worldX, worldY);

  if (erase) {
    if (hit === null) {
      return state;
    }
    const ids = enemyIdsForHit(objects, hit);
    if (ids === null || ids.length === 0) {
      return state;
    }
    const records = ids
      .map((id) => findMapObjectRecord(state.document, id))
      .filter((record): record is Record<string, unknown> => record !== null);
    if (records.length !== ids.length) {
      return state;
    }
    const history = commitObjectsRemoved(state.history, records);
    return withDocument(state, removeMapObjects(state.document, [...ids]), {
      dirty: historyIsDirty(history),
      history,
      strokeCell: cell,
    });
  }

  if (hit !== null) {
    return state;
  }

  const enemyX = Math.floor(worldX / tileSize) * tileSize;
  const enemyY = Math.floor(worldY / tileSize) * tileSize;
  const enemyId = nextMapObjectId(state.document);
  const routeId = enemyId + 1;
  const enemy = {
    height: tileSize,
    id: enemyId,
    name: "Enemy",
    opacity: 1,
    properties: [{ name: "route", type: "object", value: routeId }],
    rotation: 0,
    type: "Enemy",
    visible: true,
    width: tileSize,
    x: enemyX,
    y: enemyY,
  };
  const route = {
    height: 0,
    id: routeId,
    name: "",
    opacity: 1,
    polyline: [
      { x: 0, y: 0 },
      { x: tileSize, y: 0 },
    ],
    rotation: 0,
    type: "",
    visible: true,
    width: 0,
    x: enemyX + tileSize / 2,
    y: enemyY + tileSize / 2,
  };
  const history = commitObjectsAdded(state.history, [enemy, route]);
  return withDocument(state, addMapObjects(state.document, [enemy, route]), {
    dirty: historyIsDirty(history),
    history,
    strokeCell: cell,
  });
}

/**
 * ⌘/Ctrl-click-drag defines an enemy patrol starting from the enemy. The
 * press must begin on an enemy; the route origin snaps to the enemy tile
 * center and the dragged endpoint snaps to tile centers. Live preview keeps
 * the route valid (at least two distinct tiles) so the level never fails to
 * parse mid-drag; releasing an unchanged or same-tile drag keeps the old
 * route. Committed as one objectsReplaced entry on stroke end.
 */
export function dragEditorEnemyRoute(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
): LevelEditorState {
  if (!state.enabled || state.selectedToolId !== "enemy") {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.objectDrag !== null || state.selectionDrag !== null || state.selectionMove !== null) {
    return state;
  }

  const tileSize = state.level.tileSize;
  const objects = listMapObjects(state.document);

  if (state.routeDrag === null) {
    const enemy = findEnemyAt(objects, worldX, worldY);
    if (enemy === null) {
      return state;
    }
    const routeRef = findRouteForEnemy(objects, enemy.id);
    if (routeRef === null) {
      return state;
    }
    const routeRecord = findMapObjectRecord(state.document, routeRef.id);
    if (routeRecord === null) {
      return state;
    }
    const beforeRoute: Record<string, unknown> = structuredClone(routeRecord);
    const startX = snapToTileCenter(enemy.x + tileSize / 2, tileSize);
    const startY = snapToTileCenter(enemy.y + tileSize / 2, tileSize);
    let endX = snapToTileCenter(worldX, tileSize);
    const endY = snapToTileCenter(worldY, tileSize);
    if (endX === startX && endY === startY) {
      endX = startX + tileSize;
    }
    const nextRoute: Record<string, unknown> = {
      ...routeRecord,
      x: startX,
      y: startY,
      polyline: [
        { x: 0, y: 0 },
        { x: endX - startX, y: endY - startY },
      ],
    };
    if (
      !isValidRouteShape(
        startX,
        startY,
        [
          { x: 0, y: 0 },
          { x: endX - startX, y: endY - startY },
        ],
        tileSize,
      )
    ) {
      return state;
    }
    const routeDrag: EditorRouteDrag = {
      kind: "route",
      routeId: routeRef.id,
      vertexIndex: 1,
      enemyId: enemy.id,
      beforeRoute,
      beforeEnemy: null,
    };
    if (JSON.stringify(nextRoute) === JSON.stringify(routeRecord)) {
      return { ...state, routeDrag };
    }
    return withDocument(state, replaceMapObjects(state.document, [nextRoute]), {
      dirty: true,
      routeDrag,
    });
  }

  const drag = state.routeDrag;
  if (drag.kind !== "route") {
    return state;
  }
  const routeRecord = findMapObjectRecord(state.document, drag.routeId);
  if (routeRecord === null) {
    return state;
  }
  const originX = readRecordNumber(routeRecord, "x");
  const originY = readRecordNumber(routeRecord, "y");
  const polyline = readRecordPolyline(routeRecord);
  if (originX === null || originY === null || polyline === null) {
    return state;
  }
  const endX = snapToTileCenter(worldX, tileSize);
  const endY = snapToTileCenter(worldY, tileSize);
  if (endX === originX && endY === originY) {
    return state;
  }
  const nextPolyline = [
    { x: 0, y: 0 },
    { x: endX - originX, y: endY - originY },
  ];
  if (!isValidRouteShape(originX, originY, nextPolyline, tileSize)) {
    return state;
  }
  const current = polyline[1];
  if (
    current !== undefined &&
    current.x === nextPolyline[1]?.x &&
    current.y === nextPolyline[1]?.y
  ) {
    return state;
  }
  const nextRoute: Record<string, unknown> = {
    ...routeRecord,
    polyline: nextPolyline,
  };
  return withDocument(state, replaceMapObjects(state.document, [nextRoute]), {
    dirty: true,
  });
}

/**
 * Drags a patrol tip (or any route vertex) to a new tile center. Works on the
 * cursor and enemy tools so lines stay editable while moving. Dragging the
 * first vertex also carries the linked enemy rectangle to the new tile so the
 * marker never diverges from the runtime start. Same-tile drops that would
 * collapse a 2-point route are ignored. Committed as one objectsReplaced
 * entry on stroke end.
 */
export function dragEditorRouteVertex(
  state: LevelEditorState,
  worldX: number,
  worldY: number,
): LevelEditorState {
  if (!state.enabled) {
    return state;
  }
  if (state.selectedToolId !== "cursor" && state.selectedToolId !== "enemy") {
    return state;
  }
  if (!Number.isFinite(worldX) || !Number.isFinite(worldY)) {
    return state;
  }
  if (state.objectDrag !== null || state.selectionDrag !== null || state.selectionMove !== null) {
    return state;
  }

  const tileSize = state.level.tileSize;

  if (state.routeDrag === null) {
    const objects = listMapObjects(state.document);
    const hit = findRouteVertexHit(objects, worldX, worldY);
    if (hit === null) {
      return state;
    }
    const routeRecord = findMapObjectRecord(state.document, hit.routeId);
    if (routeRecord === null) {
      return state;
    }
    const beforeRoute: Record<string, unknown> = structuredClone(routeRecord);
    let beforeEnemy: Record<string, unknown> | null = null;
    if (hit.vertexIndex === 0 && hit.enemyId !== null) {
      const enemyRecord = findMapObjectRecord(state.document, hit.enemyId);
      if (enemyRecord === null) {
        return state;
      }
      beforeEnemy = structuredClone(enemyRecord);
    }
    return {
      ...state,
      routeDrag: {
        kind: "vertex",
        routeId: hit.routeId,
        vertexIndex: hit.vertexIndex,
        enemyId: hit.enemyId,
        beforeRoute,
        beforeEnemy,
      },
    };
  }

  const drag = state.routeDrag;
  if (drag.kind !== "vertex") {
    return state;
  }
  const routeRecord = findMapObjectRecord(state.document, drag.routeId);
  if (routeRecord === null) {
    return state;
  }
  const originX = readRecordNumber(routeRecord, "x");
  const originY = readRecordNumber(routeRecord, "y");
  const polyline = readRecordPolyline(routeRecord);
  if (originX === null || originY === null || polyline === null) {
    return state;
  }
  if (drag.vertexIndex < 0 || drag.vertexIndex >= polyline.length) {
    return state;
  }
  const newWorldX = snapToTileCenter(worldX, tileSize);
  const newWorldY = snapToTileCenter(worldY, tileSize);
  const current = polyline[drag.vertexIndex];
  if (current === undefined) {
    return state;
  }
  if (
    originX + current.x === newWorldX &&
    originY + current.y === newWorldY
  ) {
    return state;
  }
  const nextPolyline = polyline.map((point, index) =>
    index === drag.vertexIndex
      ? { x: newWorldX - originX, y: newWorldY - originY }
      : { ...point },
  );
  if (!isValidRouteShape(originX, originY, nextPolyline, tileSize)) {
    return state;
  }
  const replacements: Record<string, unknown>[] = [
    { ...routeRecord, polyline: nextPolyline },
  ];
  if (drag.vertexIndex === 0 && drag.enemyId !== null && drag.beforeEnemy !== null) {
    const enemyRecord = findMapObjectRecord(state.document, drag.enemyId);
    if (enemyRecord === null) {
      return state;
    }
    replacements.push({
      ...enemyRecord,
      x: newWorldX - tileSize / 2,
      y: newWorldY - tileSize / 2,
    });
  }
  return withDocument(state, replaceMapObjects(state.document, replacements), {
    dirty: true,
  });
}

export function serializeEditorMap(state: LevelEditorState): unknown {
  const document = structuredClone(state.document);
  expandTiledTilesetToCoverGids(document);
  return document;
}

export function markEditorSaved(state: LevelEditorState): LevelEditorState {
  // A mid-drag selection move recomputes from its press-time base, so
  // committing here would duplicate the move on stroke end. Save the file
  // without snapshotting; the final commit marks dirty again.
  if (state.selectionMove !== null) {
    const history = markHistorySaved(state.history);
    if (history === state.history && !state.dirty) {
      return state;
    }
    return { ...state, history, dirty: false };
  }
  const committed = commitStroke(state);
  const history = markHistorySaved(committed.history);
  if (history === committed.history && !committed.dirty) {
    return committed;
  }
  return { ...committed, history, dirty: false };
}

export function undoEditor(state: LevelEditorState): LevelEditorState {
  if (!state.enabled) {
    return state;
  }
  const committed = endEditorStroke(state);
  const undone = undoHistory(committed.history);
  if (undone === null) {
    return committed;
  }
  const extra = {
    history: undone.history,
    dirty: historyIsDirty(undone.history),
    strokePatches: [],
  };
  if (undone.command.kind === "selectionMove") {
    return applySelectionMoveCommand(committed, undone.command, "undo", {
      ...extra,
      selection: EMPTY_EDITOR_SELECTION,
    });
  }
  if (undone.command.kind === "objects") {
    return withDocument(
      committed,
      applyObjectPatches(committed.document, undone.command.patches, "from"),
      extra,
    );
  }
  if (undone.command.kind === "objectsAdded") {
    return withDocument(
      committed,
      removeMapObjects(
        committed.document,
        undone.command.objects.map((object) => object["id"] as number),
      ),
      extra,
    );
  }
  if (undone.command.kind === "objectsRemoved") {
    return withDocument(
      committed,
      addMapObjects(committed.document, undone.command.objects),
      extra,
    );
  }
  if (undone.command.kind === "objectsReplaced") {
    return withDocument(
      committed,
      replaceMapObjects(committed.document, undone.command.before),
      extra,
    );
  }
  return applyTileEditorCommand(committed, undone.command, "undo", extra);
}

export function redoEditor(state: LevelEditorState): LevelEditorState {
  if (!state.enabled) {
    return state;
  }
  const committed = endEditorStroke(state);
  const redone = redoHistory(committed.history);
  if (redone === null) {
    return committed;
  }
  const extra = {
    history: redone.history,
    dirty: historyIsDirty(redone.history),
    strokePatches: [],
  };
  if (redone.command.kind === "selectionMove") {
    return applySelectionMoveCommand(committed, redone.command, "redo", {
      ...extra,
      selection: EMPTY_EDITOR_SELECTION,
    });
  }
  if (redone.command.kind === "objects") {
    return withDocument(
      committed,
      applyObjectPatches(committed.document, redone.command.patches, "to"),
      extra,
    );
  }
  if (redone.command.kind === "objectsAdded") {
    return withDocument(
      committed,
      addMapObjects(committed.document, redone.command.objects),
      extra,
    );
  }
  if (redone.command.kind === "objectsRemoved") {
    return withDocument(
      committed,
      removeMapObjects(
        committed.document,
        redone.command.objects.map((object) => object["id"] as number),
      ),
      extra,
    );
  }
  if (redone.command.kind === "objectsReplaced") {
    return withDocument(
      committed,
      replaceMapObjects(committed.document, redone.command.after),
      extra,
    );
  }
  return applyTileEditorCommand(committed, redone.command, "redo", extra);
}

function applyTileEditorCommand(
  state: LevelEditorState,
  command: TileEditorCommand,
  direction: "undo" | "redo",
  extra: Partial<
    Pick<LevelEditorState, "dirty" | "strokePatches" | "history">
  >,
): LevelEditorState {
  const extent = command.extent;
  if (extent === undefined || !extentChanged(extent)) {
    const data =
      direction === "undo"
        ? revertCommand(state.level.tileLayer.data, command)
        : applyCommand(state.level.tileLayer.data, command);
    return withTileData(state, data, extra);
  }

  if (direction === "undo") {
    const cropped = cropTileData(
      revertCommand(state.level.tileLayer.data, command),
      extent,
    );
    return withTileGrid(state, cropped, extent.fromWidth, extent.fromHeight, {
      ...extra,
      originDelta: originDeltaFromPad(extent.padLeft, extent.padTop, true),
    });
  }

  const painted = applyCommand(expandTileData(state.level.tileLayer.data, extent), command);
  return withTileGrid(state, painted, extent.toWidth, extent.toHeight, {
    ...extra,
    originDelta: originDeltaFromPad(extent.padLeft, extent.padTop),
  });
}

function applySelectionMoveCommand(
  state: LevelEditorState,
  command: SelectionMoveCommand,
  direction: "undo" | "redo",
  extra: Partial<Pick<LevelEditorState, "dirty" | "strokePatches" | "history" | "selection">>,
): LevelEditorState {
  const tilePatches = command.tilePatches;
  const objectPatches = command.objectPatches;
  const extent = command.extent;
  const tileSize = state.level.tileSize;
  if (extent === undefined || !extentChanged(extent)) {
    let document = state.document;
    if (tilePatches.length > 0) {
      const data =
        direction === "undo"
          ? revertCommand(state.level.tileLayer.data, { patches: tilePatches } as TileEditorCommand)
          : applyCommand(state.level.tileLayer.data, { patches: tilePatches } as TileEditorCommand);
      document = replaceTileData(document, data);
    }
    document =
      direction === "undo"
        ? applyObjectPatches(document, objectPatches, "from")
        : applyObjectPatches(document, objectPatches, "to");
    return withDocument(state, document, extra);
  }

  if (direction === "undo") {
    const revertedObjects = applyObjectPatches(state.document, objectPatches, "from");
    const expandedBase = revertCommand(state.level.tileLayer.data, {
      patches: tilePatches,
    } as TileEditorCommand);
    const cropped = cropTileData(expandedBase, extent);
    const croppedDocument = replaceTileGrid(revertedObjects, cropped, extent.fromWidth, extent.fromHeight);
    const finalDocument = translateMapObjects(
      croppedDocument,
      -extent.padLeft * tileSize,
      -extent.padTop * tileSize,
    );
    return withDocument(state, finalDocument, {
      ...extra,
      originDelta: originDeltaFromPad(extent.padLeft, extent.padTop, true),
    });
  }

  const expandedBase = expandTileData(state.level.tileLayer.data, extent);
  const painted = applyCommand(expandedBase, { patches: tilePatches } as TileEditorCommand);
  const gridded = replaceTileGrid(state.document, painted, extent.toWidth, extent.toHeight);
  const shifted = translateMapObjects(gridded, extent.padLeft * tileSize, extent.padTop * tileSize);
  const finalDocument = applyObjectPatches(shifted, objectPatches, "to");
  return withDocument(state, finalDocument, {
    ...extra,
    originDelta: originDeltaFromPad(extent.padLeft, extent.padTop),
  });
}

function objectPatchesFromDrag(state: LevelEditorState): readonly ObjectPatch[] {
  if (state.objectDrag?.kind !== "move") {
    return [];
  }
  const objects = listMapObjects(state.document);
  const patches: ObjectPatch[] = [];
  for (const grab of state.objectDrag.grabs) {
    const object = objects.find((candidate) => candidate.id === grab.objectId);
    if (object === undefined) {
      continue;
    }
    if (object.x === grab.fromX && object.y === grab.fromY) {
      continue;
    }
    patches.push({
      objectId: grab.objectId,
      from: { x: grab.fromX, y: grab.fromY },
      to: { x: object.x, y: object.y },
    });
  }
  return patches;
}

function commitStroke(state: LevelEditorState): LevelEditorState {
  let next = state;
  if (next.selectionMove !== null) {
    const objectPatches = [...selectionMoveObjectPatches(next)];
    const tilePatches = [...next.strokePatches];
    const resize =
      next.strokeExtent !== null && extentChanged(next.strokeExtent)
        ? next.strokeExtent
        : null;
    const history = commitSelectionMove(next.history, tilePatches, resize, objectPatches);
    if (history !== next.history) {
      next = {
        ...next,
        history,
        strokePatches: [],
        strokeExtent: null,
        dirty: historyIsDirty(history),
      };
    }
    return next;
  }
  const resize =
    next.strokeExtent !== null && extentChanged(next.strokeExtent)
      ? next.strokeExtent
      : null;
  if (next.strokePatches.length > 0 || resize !== null) {
    const history = commitPatches(next.history, next.strokePatches, resize);
    next = {
      ...next,
      history,
      strokePatches: [],
      strokeExtent: null,
      dirty: historyIsDirty(history),
    };
  }
  const objectPatches = objectPatchesFromDrag(next);
  if (objectPatches.length > 0) {
    const history = commitObjectPatches(next.history, objectPatches);
    next = {
      ...next,
      history,
      dirty: historyIsDirty(history),
    };
  }
  const routeReplaced = routeReplacedFromDrag(next);
  if (routeReplaced !== null) {
    const history = commitObjectsReplaced(
      next.history,
      routeReplaced.before,
      routeReplaced.after,
    );
    next = {
      ...next,
      history,
      dirty: historyIsDirty(history),
    };
  }
  return next;
}

function routeReplacedFromDrag(
  state: LevelEditorState,
): { readonly before: readonly Record<string, unknown>[]; readonly after: readonly Record<string, unknown>[] } | null {
  const drag = state.routeDrag;
  if (drag === null) {
    return null;
  }
  const currentRoute = findMapObjectRecord(state.document, drag.routeId);
  if (currentRoute === null) {
    return null;
  }
  if (drag.beforeEnemy !== null && drag.enemyId !== null) {
    const currentEnemy = findMapObjectRecord(state.document, drag.enemyId);
    if (currentEnemy === null) {
      return null;
    }
    if (
      JSON.stringify(currentRoute) === JSON.stringify(drag.beforeRoute) &&
      JSON.stringify(currentEnemy) === JSON.stringify(drag.beforeEnemy)
    ) {
      return null;
    }
    return { before: [drag.beforeRoute, drag.beforeEnemy], after: [currentRoute, currentEnemy] };
  }
  if (JSON.stringify(currentRoute) === JSON.stringify(drag.beforeRoute)) {
    return null;
  }
  return { before: [drag.beforeRoute], after: [currentRoute] };
}

type EditorDocumentExtra = Partial<
  Pick<
    LevelEditorState,
    | "dirty"
    | "strokeCell"
    | "cycleStroke"
    | "strokePatches"
    | "strokeExtent"
    | "originDelta"
    | "objectDrag"
    | "routeDrag"
    | "selection"
    | "selectionDrag"
    | "selectionMove"
    | "history"
  >
>;

function withDocument(
  state: LevelEditorState,
  document: unknown,
  extra: EditorDocumentExtra,
): LevelEditorState {
  return {
    ...state,
    originDelta: { x: 0, y: 0 },
    ...derive(document, state.mapUrl),
    ...extra,
  };
}

function withTileData(
  state: LevelEditorState,
  data: readonly number[],
  extra: EditorDocumentExtra,
): LevelEditorState {
  return withDocument(state, replaceTileData(state.document, data), extra);
}

function withTileGrid(
  state: LevelEditorState,
  data: readonly number[],
  width: number,
  height: number,
  extra: EditorDocumentExtra,
): LevelEditorState {
  const originDelta = extra.originDelta ?? { x: 0, y: 0 };
  const document = translateMapObjects(
    replaceTileGrid(state.document, data, width, height),
    originDelta.x * state.level.tileSize,
    originDelta.y * state.level.tileSize,
  );
  return withDocument(state, document, extra);
}
