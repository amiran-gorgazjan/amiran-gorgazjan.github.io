export interface TileGridCell {
  readonly x: number;
  readonly y: number;
}

export interface MapExtentChange {
  readonly fromWidth: number;
  readonly fromHeight: number;
  readonly toWidth: number;
  readonly toHeight: number;
  readonly padLeft: number;
  readonly padTop: number;
}

export interface TileIndexPatch {
  readonly index: number;
}

/** How far the map origin moved, in tiles, when growing left or up. */
export interface EditorOriginDelta {
  readonly x: number;
  readonly y: number;
}

const EMPTY_TILE_GID = 0;

export function identityExtent(width: number, height: number): MapExtentChange {
  return {
    fromWidth: width,
    fromHeight: height,
    toWidth: width,
    toHeight: height,
    padLeft: 0,
    padTop: 0,
  };
}

export function extentChanged(extent: MapExtentChange): boolean {
  return (
    extent.fromWidth !== extent.toWidth ||
    extent.fromHeight !== extent.toHeight ||
    extent.padLeft !== 0 ||
    extent.padTop !== 0
  );
}

/**
 * Smallest grid that still covers the current map and every cell. New cells sit
 * on the origin-facing sides so existing tiles keep their relative layout.
 */
export function extentToIncludeCells(
  width: number,
  height: number,
  cells: readonly TileGridCell[],
): MapExtentChange {
  let minX = 0;
  let minY = 0;
  let maxX = width - 1;
  let maxY = height - 1;
  for (const cell of cells) {
    minX = Math.min(minX, cell.x);
    minY = Math.min(minY, cell.y);
    maxX = Math.max(maxX, cell.x);
    maxY = Math.max(maxY, cell.y);
  }
  return {
    fromWidth: width,
    fromHeight: height,
    toWidth: maxX - minX + 1,
    toHeight: maxY - minY + 1,
    padLeft: Math.max(0, -minX),
    padTop: Math.max(0, -minY),
  };
}

export function expandTileData(
  data: readonly number[],
  extent: MapExtentChange,
): number[] {
  if (!extentChanged(extent)) {
    return [...data];
  }

  const next = Array.from(
    { length: extent.toWidth * extent.toHeight },
    () => EMPTY_TILE_GID,
  );
  for (let y = 0; y < extent.fromHeight; y += 1) {
    for (let x = 0; x < extent.fromWidth; x += 1) {
      const from = y * extent.fromWidth + x;
      const to =
        (y + extent.padTop) * extent.toWidth + (x + extent.padLeft);
      next[to] = data[from] ?? EMPTY_TILE_GID;
    }
  }
  return next;
}

export function cropTileData(
  data: readonly number[],
  extent: MapExtentChange,
): number[] {
  if (!extentChanged(extent)) {
    return [...data];
  }

  const next = Array.from(
    { length: extent.fromWidth * extent.fromHeight },
    () => EMPTY_TILE_GID,
  );
  for (let y = 0; y < extent.fromHeight; y += 1) {
    for (let x = 0; x < extent.fromWidth; x += 1) {
      const from =
        (y + extent.padTop) * extent.toWidth + (x + extent.padLeft);
      next[y * extent.fromWidth + x] = data[from] ?? EMPTY_TILE_GID;
    }
  }
  return next;
}

export function remapTileIndex(
  index: number,
  fromWidth: number,
  padLeft: number,
  padTop: number,
  toWidth: number,
): number {
  const x = index % fromWidth;
  const y = Math.floor(index / fromWidth);
  return (y + padTop) * toWidth + (x + padLeft);
}

export function originDeltaFromPad(
  padLeft: number,
  padTop: number,
  invert = false,
): EditorOriginDelta {
  const sign = invert ? -1 : 1;
  return {
    x: padLeft === 0 ? 0 : sign * padLeft,
    y: padTop === 0 ? 0 : sign * padTop,
  };
}

export function remapTileCell(
  cell: TileGridCell,
  padLeft: number,
  padTop: number,
): TileGridCell {
  if (padLeft === 0 && padTop === 0) {
    return cell;
  }
  return { x: cell.x + padLeft, y: cell.y + padTop };
}

export function remapTilePatches<T extends TileIndexPatch>(
  patches: readonly T[],
  fromWidth: number,
  padLeft: number,
  padTop: number,
  toWidth: number,
): readonly T[] {
  if (padLeft === 0 && padTop === 0 && fromWidth === toWidth) {
    return patches;
  }
  return patches.map((patch) => ({
    ...patch,
    index: remapTileIndex(patch.index, fromWidth, padLeft, padTop, toWidth),
  }));
}

/** `next` is relative to the grid after `base` was already applied. */
export function combineExtents(
  base: MapExtentChange,
  next: MapExtentChange,
): MapExtentChange {
  return {
    fromWidth: base.fromWidth,
    fromHeight: base.fromHeight,
    toWidth: next.toWidth,
    toHeight: next.toHeight,
    padLeft: base.padLeft + next.padLeft,
    padTop: base.padTop + next.padTop,
  };
}
