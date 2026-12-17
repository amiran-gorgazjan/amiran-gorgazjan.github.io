import { resolveLevelAutotiles } from "@/levels/autotileGround";

export interface CosmeticTileVariants {
  readonly baseTileCount: number;
  readonly extraBanksByLocalId: Readonly<Record<number, readonly number[]>>;
}

type LevelVisualInput = Parameters<typeof resolveLevelAutotiles>[0];

export function seedFromString(value: string): number {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function tileHash(x: number, y: number, seed: number): number {
  let hash = seed | 0;
  hash = Math.imul(hash ^ (x | 0), 0x9e3779b1);
  hash = Math.imul(hash ^ (y | 0), 0x85ebca6b);
  hash ^= hash >>> 16;
  return hash >>> 0;
}

export function tileVariantPick(
  x: number,
  y: number,
  count: number,
  seed: number,
): number {
  if (count <= 1) {
    return 0;
  }

  return tileHash(x, y, seed) % count;
}

export function applyCosmeticTileVariants(options: {
  readonly data: readonly number[];
  readonly width: number;
  readonly firstGid: number;
  readonly variants: CosmeticTileVariants;
  readonly seed: number;
}): readonly number[] {
  const { data, width, firstGid, variants, seed } = options;
  const { baseTileCount, extraBanksByLocalId } = variants;
  if (baseTileCount <= 0 || Object.keys(extraBanksByLocalId).length === 0) {
    return data;
  }

  return data.map((gid, index) => {
    if (gid === 0) {
      return 0;
    }

    const localId = gid - firstGid;
    if (localId < 0 || localId >= baseTileCount) {
      return gid;
    }

    const extraBanks = extraBanksByLocalId[localId];
    if (extraBanks === undefined || extraBanks.length === 0) {
      return gid;
    }

    const count = 1 + extraBanks.length;
    const x = index % width;
    const y = Math.floor(index / width);
    const pick = tileVariantPick(x, y, count, seed);
    if (pick === 0) {
      return gid;
    }

    const bank = extraBanks[pick - 1];
    if (bank === undefined) {
      return gid;
    }
    return firstGid + bank * baseTileCount + localId;
  });
}

export function resolveLevelVisualTiles(
  level: LevelVisualInput,
  variants: CosmeticTileVariants,
  seed: number,
): readonly number[] {
  return applyCosmeticTileVariants({
    data: resolveLevelAutotiles(level),
    width: level.tileLayer.width,
    firstGid: level.tileset.firstGid,
    variants,
    seed,
  });
}

/** 0-based atlas cell; matches Phaser spritesheet frames of the generated PNG. */
export function tilesetFrameAt(
  visualTiles: readonly number[],
  width: number,
  firstGid: number,
  tileX: number,
  tileY: number,
): number {
  const gid = visualTiles[tileY * width + tileX] ?? 0;
  if (gid === 0) {
    return 0;
  }
  return gid - firstGid;
}
