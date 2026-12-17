export const TILESET_TILE_SIZE = 16;
export const TILESET_CLAIM_ALPHA = 8;

export interface AtlasRgba {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

export interface MergeTilesetAtlasInput {
  readonly svg: AtlasRgba;
  readonly overrides: AtlasRgba | null;
  readonly tileSize?: number;
  readonly claimAlpha?: number;
}

export interface PackTilesetVariantBanksInput {
  readonly base: AtlasRgba;
  readonly extraSheets: readonly AtlasRgba[];
  readonly tileSize?: number;
  readonly claimAlpha?: number;
}

export interface PackedTilesetVariants {
  readonly atlas: AtlasRgba;
  readonly baseTileCount: number;
  readonly extraBanksByLocalId: Readonly<Record<number, readonly number[]>>;
}

function atlasByteLength(width: number, height: number): number {
  return width * height * 4;
}

function assertAtlas(atlas: AtlasRgba, label: string): void {
  if (!Number.isInteger(atlas.width) || atlas.width <= 0) {
    throw new Error(`${label} width must be a positive integer`);
  }
  if (!Number.isInteger(atlas.height) || atlas.height <= 0) {
    throw new Error(`${label} height must be a positive integer`);
  }
  const expected = atlasByteLength(atlas.width, atlas.height);
  if (atlas.data.length !== expected) {
    throw new Error(
      `${label} data length ${atlas.data.length} does not match ${atlas.width}×${atlas.height} RGBA (${expected} bytes)`,
    );
  }
}

function cellClaimed(
  overrides: AtlasRgba,
  column: number,
  row: number,
  tileSize: number,
  claimAlpha: number,
): boolean {
  const { width, data } = overrides;
  for (let py = 0; py < tileSize; py += 1) {
    for (let px = 0; px < tileSize; px += 1) {
      const alphaIndex =
        ((row * tileSize + py) * width + column * tileSize + px) * 4 + 3;
      if ((data[alphaIndex] ?? 0) >= claimAlpha) {
        return true;
      }
    }
  }
  return false;
}

function copyCell(
  destination: Uint8Array,
  destWidth: number,
  destColumn: number,
  destRow: number,
  source: Uint8Array,
  sourceWidth: number,
  sourceColumn: number,
  sourceRow: number,
  tileSize: number,
): void {
  const rowBytes = tileSize * 4;
  for (let py = 0; py < tileSize; py += 1) {
    const destStart =
      ((destRow * tileSize + py) * destWidth + destColumn * tileSize) * 4;
    const sourceStart =
      ((sourceRow * tileSize + py) * sourceWidth + sourceColumn * tileSize) * 4;
    destination.set(source.subarray(sourceStart, sourceStart + rowBytes), destStart);
  }
}

function assertTileGrid(atlas: AtlasRgba, tileSize: number, label: string): void {
  if (atlas.width % tileSize !== 0 || atlas.height % tileSize !== 0) {
    throw new Error(
      `${label} ${atlas.width}×${atlas.height} is not a multiple of tile size ${tileSize}`,
    );
  }
}

function resolveAtlasOptions(
  tileSize: number | undefined,
  claimAlpha: number | undefined,
): { readonly tileSize: number; readonly claimAlpha: number } {
  const size = tileSize ?? TILESET_TILE_SIZE;
  const alpha = claimAlpha ?? TILESET_CLAIM_ALPHA;
  if (!Number.isInteger(size) || size <= 0) {
    throw new Error("tileSize must be a positive integer");
  }
  if (!Number.isInteger(alpha) || alpha < 0 || alpha > 255) {
    throw new Error("claimAlpha must be an integer from 0 to 255");
  }
  return { tileSize: size, claimAlpha: alpha };
}

/**
 * Same width, height less than or equal to the destination. Extra rows stay
 * transparent so an older artist sheet still stamps the original atlas rows.
 */
function padAtlasTo(
  atlas: AtlasRgba,
  width: number,
  height: number,
  label: string,
): AtlasRgba {
  if (atlas.width !== width || atlas.height > height) {
    throw new Error(
      `${label} ${atlas.width}×${atlas.height} does not match ${width}×${height}`,
    );
  }
  if (atlas.height === height) {
    return atlas;
  }

  const data = new Uint8Array(width * height * 4);
  data.set(atlas.data);
  return { width, height, data };
}

function claimedLocalIds(
  sheet: AtlasRgba,
  tileSize: number,
  claimAlpha: number,
): readonly number[] {
  const columns = sheet.width / tileSize;
  const rows = sheet.height / tileSize;
  const ids: number[] = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (cellClaimed(sheet, column, row, tileSize, claimAlpha)) {
        ids.push(row * columns + column);
      }
    }
  }
  return ids;
}

/** Stamp each 16×16 override cell that contains any pixel with alpha ≥ claimAlpha. */
export function mergeTilesetAtlas(input: MergeTilesetAtlasInput): AtlasRgba {
  const { tileSize, claimAlpha } = resolveAtlasOptions(
    input.tileSize,
    input.claimAlpha,
  );

  assertAtlas(input.svg, "SVG atlas");
  assertTileGrid(input.svg, tileSize, "SVG atlas");
  const { width, height } = input.svg;

  const data = new Uint8Array(input.svg.data);
  if (input.overrides === null) {
    return { width, height, data };
  }

  assertAtlas(input.overrides, "Override atlas");
  assertTileGrid(input.overrides, tileSize, "Override atlas");
  const overrides = padAtlasTo(
    input.overrides,
    width,
    height,
    "Override atlas",
  );

  const columns = width / tileSize;
  const rows = height / tileSize;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      if (cellClaimed(overrides, column, row, tileSize, claimAlpha)) {
        copyCell(
          data,
          width,
          column,
          row,
          overrides.data,
          width,
          column,
          row,
          tileSize,
        );
      }
    }
  }

  return { width, height, data };
}

/**
 * Stack extra override sheets under the base atlas. Each claimed cell on sheet
 * N becomes packed bank N (skipping empty sheets) for that local tile id.
 */
export function packTilesetVariantBanks(
  input: PackTilesetVariantBanksInput,
): PackedTilesetVariants {
  const { tileSize, claimAlpha } = resolveAtlasOptions(
    input.tileSize,
    input.claimAlpha,
  );

  assertAtlas(input.base, "Base atlas");
  assertTileGrid(input.base, tileSize, "Base atlas");

  const { width, height } = input.base;
  const columns = width / tileSize;
  const rows = height / tileSize;
  const baseTileCount = columns * rows;
  const packedSheets: { readonly sheet: AtlasRgba; readonly localIds: readonly number[] }[] =
    [];

  for (const [sheetIndex, sheet] of input.extraSheets.entries()) {
    const label = `Variant atlas ${sheetIndex + 1}`;
    if (sheet === undefined) {
      throw new Error(`${label} is missing`);
    }
    assertAtlas(sheet, label);
    assertTileGrid(sheet, tileSize, label);
    const padded = padAtlasTo(sheet, width, height, label);
    const localIds = claimedLocalIds(padded, tileSize, claimAlpha);
    if (localIds.length === 0) {
      continue;
    }
    packedSheets.push({ sheet: padded, localIds });
  }

  const extraBanksByLocalId: Record<number, number[]> = {};
  for (const [packedIndex, entry] of packedSheets.entries()) {
    const bank = packedIndex + 1;
    for (const localId of entry.localIds) {
      const banks = extraBanksByLocalId[localId];
      if (banks === undefined) {
        extraBanksByLocalId[localId] = [bank];
      } else {
        banks.push(bank);
      }
    }
  }

  if (packedSheets.length === 0) {
    return {
      atlas: { width, height, data: new Uint8Array(input.base.data) },
      baseTileCount,
      extraBanksByLocalId: {},
    };
  }

  const packedHeight = height * (1 + packedSheets.length);
  const data = new Uint8Array(width * packedHeight * 4);
  data.set(input.base.data);

  for (const [packedIndex, entry] of packedSheets.entries()) {
    const bank = packedIndex + 1;
    for (const localId of entry.localIds) {
      const column = localId % columns;
      const row = Math.floor(localId / columns);
      copyCell(
        data,
        width,
        column,
        row + bank * rows,
        entry.sheet.data,
        width,
        column,
        row,
        tileSize,
      );
    }
  }

  return {
    atlas: { width, height: packedHeight, data },
    baseTileCount,
    extraBanksByLocalId,
  };
}
