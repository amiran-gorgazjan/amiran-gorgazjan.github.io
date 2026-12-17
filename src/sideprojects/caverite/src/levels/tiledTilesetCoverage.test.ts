import { describe, expect, it } from "vitest";

import { expandTiledTilesetToCoverGids } from "@/levels/tiledTilesetCoverage";
import { TILESET_BASE_TILE_COUNT } from "@/levels/tilesetVariants.generated";
import {
  GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
} from "@/levels/tiles";

function mapWithGids(
  data: readonly number[],
  tileset: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    layers: [{ type: "tilelayer", data }],
    tilesets: [
      {
        columns: 8,
        firstgid: 1,
        imageheight: 176,
        tilecount: 88,
        tileheight: 16,
        ...tileset,
      },
    ],
  };
}

describe("expandTiledTilesetToCoverGids", () => {
  it("leaves the 11-row slice alone when every GID fits", () => {
    const document = mapWithGids([0, GROUND_TILE_GID, GROUND_PIPE_TOP_TILE_GID]);
    expect(expandTiledTilesetToCoverGids(document)).toBe(document);
    expect(document["tilesets"]).toEqual([
      {
        columns: 8,
        firstgid: 1,
        imageheight: 176,
        tilecount: 88,
        tileheight: 16,
      },
    ]);
  });

  it("grows tilecount and imageheight to the base atlas for quarter pipes", () => {
    const document = mapWithGids([GROUND_PIPE_TOP_LEFT_QUARTER_TILE_GID]);
    expandTiledTilesetToCoverGids(document);
    const tileset = (document["tilesets"] as Record<string, unknown>[])[0];
    expect(tileset?.["tilecount"]).toBe(TILESET_BASE_TILE_COUNT);
    expect(tileset?.["imageheight"]).toBe(
      Math.ceil(TILESET_BASE_TILE_COUNT / 8) * 16,
    );
  });
});
