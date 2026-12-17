import { TILESET_BASE_TILE_COUNT } from "@/levels/tilesetVariants.generated";

function positiveInteger(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : null;
}

function maxTileLayerGid(document: Record<string, unknown>): number {
  const layers = document["layers"];
  if (!Array.isArray(layers)) {
    return 0;
  }

  let maxGid = 0;
  for (const layer of layers) {
    if (typeof layer !== "object" || layer === null) {
      continue;
    }
    const record = layer as Record<string, unknown>;
    if (record["type"] !== "tilelayer" || !Array.isArray(record["data"])) {
      continue;
    }
    for (const gid of record["data"]) {
      if (typeof gid === "number" && gid > maxGid) {
        maxGid = gid;
      }
    }
  }
  return maxGid;
}

/**
 * Phaser indexes `mapData.tiles[gid]` from the embedded tileset image size
 * (`ceil(imageheight / tileheight) * columns`), then AssignTileProperties
 * reads `tiles[gid][2]`. Maps that still declare the 11-row slice
 * (`tilecount` 88, `imageheight` 176) crash on persistable GIDs 97–104.
 * Expand to the base atlas (not cosmetic banks) when layer data needs it.
 */
export function expandTiledTilesetToCoverGids(document: unknown): unknown {
  if (typeof document !== "object" || document === null) {
    return document;
  }

  const map = document as Record<string, unknown>;
  const tilesets = map["tilesets"];
  if (!Array.isArray(tilesets)) {
    return document;
  }

  const maxGid = maxTileLayerGid(map);
  if (maxGid <= 0) {
    return document;
  }

  for (const entry of tilesets) {
    if (typeof entry !== "object" || entry === null) {
      continue;
    }
    const tileset = entry as Record<string, unknown>;
    const firstgid = positiveInteger(tileset["firstgid"]) ?? 1;
    const columns = positiveInteger(tileset["columns"]) ?? 8;
    const tileheight = positiveInteger(tileset["tileheight"]) ?? 16;
    const tilecount = positiveInteger(tileset["tilecount"]) ?? 0;
    const lastGid = tilecount > 0 ? firstgid + tilecount - 1 : 0;
    if (maxGid <= lastGid) {
      continue;
    }

    const nextCount = Math.max(
      tilecount,
      maxGid - firstgid + 1,
      TILESET_BASE_TILE_COUNT,
    );
    const nextImageHeight =
      Math.ceil(nextCount / columns) * tileheight;
    const imageheight = positiveInteger(tileset["imageheight"]) ?? 0;
    tileset["tilecount"] = nextCount;
    tileset["imageheight"] = Math.max(imageheight, nextImageHeight);
  }

  return document;
}
