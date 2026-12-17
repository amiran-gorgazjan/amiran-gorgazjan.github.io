import { extentChanged, type MapExtentChange } from "@/editor/mapExtent";

export type { MapExtentChange };

export interface TilePatch {
  readonly index: number;
  readonly from: number;
  readonly to: number;
}

export interface ObjectPosition {
  readonly x: number;
  readonly y: number;
}

export interface ObjectPatch {
  readonly objectId: number;
  readonly from: ObjectPosition;
  readonly to: ObjectPosition;
}

export interface TileEditorCommand {
  readonly id: number;
  readonly kind: "tiles";
  readonly patches: readonly TilePatch[];
  readonly extent?: MapExtentChange;
}

export interface ObjectEditorCommand {
  readonly id: number;
  readonly kind: "objects";
  readonly patches: readonly ObjectPatch[];
}

/** Full Tiled object records added to the entities layer. */
export interface ObjectsAddedCommand {
  readonly id: number;
  readonly kind: "objectsAdded";
  readonly objects: readonly Record<string, unknown>[];
}

/** Full Tiled object records removed from the entities layer. */
export interface ObjectsRemovedCommand {
  readonly id: number;
  readonly kind: "objectsRemoved";
  readonly objects: readonly Record<string, unknown>[];
}

/** Full before/after records for in-place object edits (spring rotation). */
export interface ObjectsReplacedCommand {
  readonly id: number;
  readonly kind: "objectsReplaced";
  readonly before: readonly Record<string, unknown>[];
  readonly after: readonly Record<string, unknown>[];
}

/**
 * Atomic cursor-selection move: tile cut/paste (with optional map growth)
 * plus object translates. Tile patches are relative to the expanded grid
 * (like `tiles`), object patches are expanded -> final so extent translation
 * plus patches compose without double-shifting.
 */
export interface SelectionMoveCommand {
  readonly id: number;
  readonly kind: "selectionMove";
  readonly tilePatches: readonly TilePatch[];
  readonly extent?: MapExtentChange;
  readonly objectPatches: readonly ObjectPatch[];
}

export type EditorCommand =
  | TileEditorCommand
  | ObjectEditorCommand
  | ObjectsAddedCommand
  | ObjectsRemovedCommand
  | ObjectsReplacedCommand
  | SelectionMoveCommand;

export interface EditorHistory {
  readonly past: readonly EditorCommand[];
  readonly future: readonly EditorCommand[];
  readonly savedId: number | null;
  readonly nextId: number;
}

export function createEditorHistory(): EditorHistory {
  return {
    past: [],
    future: [],
    savedId: null,
    nextId: 1,
  };
}

export function recordPatch(
  patches: readonly TilePatch[],
  index: number,
  from: number,
  to: number,
): readonly TilePatch[] {
  const existingIndex = patches.findIndex((patch) => patch.index === index);
  if (existingIndex === -1) {
    if (from === to) {
      return patches;
    }
    return [...patches, { index, from, to }];
  }

  const existing = patches[existingIndex];
  if (existing === undefined) {
    return patches;
  }
  if (existing.from === to) {
    return patches.filter((_, patchIndex) => patchIndex !== existingIndex);
  }
  if (existing.to === to) {
    return patches;
  }
  return patches.map((patch, patchIndex) =>
    patchIndex === existingIndex ? { ...patch, to } : patch,
  );
}

function pushCommand(
  history: EditorHistory,
  command: EditorCommand,
): EditorHistory {
  return {
    past: [...history.past, command],
    future: [],
    savedId: history.savedId,
    nextId: history.nextId + 1,
  };
}

export function commitPatches(
  history: EditorHistory,
  patches: readonly TilePatch[],
  extent?: MapExtentChange | null,
): EditorHistory {
  const resize = extent !== undefined && extent !== null && extentChanged(extent)
    ? extent
    : undefined;
  if (patches.length === 0 && resize === undefined) {
    return history;
  }
  return pushCommand(history, {
    id: history.nextId,
    kind: "tiles",
    patches,
    ...(resize === undefined ? {} : { extent: resize }),
  });
}

export function commitObjectPatches(
  history: EditorHistory,
  patches: readonly ObjectPatch[],
): EditorHistory {
  if (patches.length === 0) {
    return history;
  }
  return pushCommand(history, {
    id: history.nextId,
    kind: "objects",
    patches,
  });
}

export function commitSelectionMove(
  history: EditorHistory,
  tilePatches: readonly TilePatch[],
  extent: MapExtentChange | null,
  objectPatches: readonly ObjectPatch[],
): EditorHistory {
  const resize =
    extent !== undefined && extent !== null && extentChanged(extent)
      ? extent
      : undefined;
  if (tilePatches.length === 0 && resize === undefined && objectPatches.length === 0) {
    return history;
  }
  return pushCommand(history, {
    id: history.nextId,
    kind: "selectionMove",
    tilePatches: [...tilePatches],
    ...(resize === undefined ? {} : { extent: resize }),
    objectPatches: [...objectPatches],
  });
}

export function commitObjectsAdded(
  history: EditorHistory,
  objects: readonly Record<string, unknown>[],
): EditorHistory {
  if (objects.length === 0) {
    return history;
  }
  return pushCommand(history, {
    id: history.nextId,
    kind: "objectsAdded",
    objects: structuredClone(objects),
  });
}

export function commitObjectsRemoved(
  history: EditorHistory,
  objects: readonly Record<string, unknown>[],
): EditorHistory {
  if (objects.length === 0) {
    return history;
  }
  return pushCommand(history, {
    id: history.nextId,
    kind: "objectsRemoved",
    objects: structuredClone(objects),
  });
}

export function commitObjectsReplaced(
  history: EditorHistory,
  before: readonly Record<string, unknown>[],
  after: readonly Record<string, unknown>[],
): EditorHistory {
  if (before.length === 0 || after.length === 0) {
    return history;
  }
  return pushCommand(history, {
    id: history.nextId,
    kind: "objectsReplaced",
    before: structuredClone(before),
    after: structuredClone(after),
  });
}

export function undoHistory(
  history: EditorHistory,
): { readonly history: EditorHistory; readonly command: EditorCommand } | null {
  const command = history.past[history.past.length - 1];
  if (command === undefined) {
    return null;
  }
  return {
    command,
    history: {
      ...history,
      past: history.past.slice(0, -1),
      future: [command, ...history.future],
    },
  };
}

export function redoHistory(
  history: EditorHistory,
): { readonly history: EditorHistory; readonly command: EditorCommand } | null {
  const command = history.future[0];
  if (command === undefined) {
    return null;
  }
  return {
    command,
    history: {
      ...history,
      past: [...history.past, command],
      future: history.future.slice(1),
    },
  };
}

export function markHistorySaved(history: EditorHistory): EditorHistory {
  const savedId = currentCommandId(history);
  if (history.savedId === savedId) {
    return history;
  }
  return { ...history, savedId };
}

export function historyIsDirty(history: EditorHistory): boolean {
  return currentCommandId(history) !== history.savedId;
}

export function applyCommand(
  data: readonly number[],
  command: TileEditorCommand,
): number[] {
  return applyPatches(data, command.patches, "to");
}

export function revertCommand(
  data: readonly number[],
  command: TileEditorCommand,
): number[] {
  return applyPatches(data, command.patches, "from");
}

function currentCommandId(history: EditorHistory): number | null {
  return history.past[history.past.length - 1]?.id ?? null;
}

function applyPatches(
  data: readonly number[],
  patches: readonly TilePatch[],
  field: "from" | "to",
): number[] {
  const next = [...data];
  for (const patch of patches) {
    next[patch.index] = patch[field];
  }
  return next;
}
