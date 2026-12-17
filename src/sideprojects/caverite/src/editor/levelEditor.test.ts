import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

import {
  createLevelEditor,
  dragEditorObject,
  endEditorStroke,
  markEditorSaved,
  paintEditorWorld,
  redoEditor,
  selectEditorTool,
  serializeEditorMap,
  toggleLevelEditor,
  undoEditor,
} from "@/editor";
import { listMapObjects } from "@/editor/objects";
import {
  createLevelFromTiled,
  spikeHitbox,
  TiledLevelError,
} from "@/levels/createLevelFromTiled";
import {
  CAVE_BACKDROP_PADDING_TILES,
  caveBackdropIndex,
} from "@/levels/caveBackdropTiles";
import { pickOverlayGid } from "@/levels/overlayTiles";
import { seedFromString } from "@/levels/tileVariants";
import { TILESET_BASE_TILE_COUNT } from "@/levels/tilesetVariants.generated";
import {
  CRUMBLE_BLOCK_TILE_GID,
  GRASS_NARROW_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
  GROUND_PIPE_TOP_RIGHT_TILE_GID,
  GROUND_PIPE_TOP_TILE_GID,
  GROUND_TILE_GID,
  ICE_BLOCK_TILE_GID,
  SCAFFOLDING_TILE_GID,
  SPIKE_DOWN_TILE_GID,
  SPIKE_LEFT_TILE_GID,
  SPIKE_RIGHT_TILE_GID,
  SPIKE_UP_TILE_GID,
  TREE_LEAVES_TILE_GID,
  TREE_TRUNK_TILE_GID,
  VINE_TILE_GID,
} from "@/levels/tiles";

const MAP_URL = "/assets/maps/chapter-0/level1.json";
const TILE = 16;

function makeMap(
  data: readonly number[],
  width = 4,
  height = 4,
  extraObjects: readonly Record<string, unknown>[] = [],
): unknown {
  return {
    compressionlevel: -1,
    height,
    infinite: false,
    nextlayerid: 4,
    nextobjectid: 14,
    orientation: "orthogonal",
    renderorder: "right-down",
    tiledversion: "1.12.2",
    tileheight: TILE,
    tilewidth: TILE,
    type: "map",
    version: "1.10",
    width,
    layers: [
      {
        data: [...data],
        height,
        id: 1,
        name: "tiles",
        opacity: 1,
        type: "tilelayer",
        visible: true,
        width,
        x: 0,
        y: 0,
      },
      {
        draworder: "topdown",
        id: 3,
        name: "entities",
        objects: [
          {
            height: 32,
            id: 6,
            name: "spawn",
            opacity: 1,
            rotation: 0,
            type: "",
            visible: true,
            width: 16,
            x: 16,
            y: 16,
          },
          {
            height: 16,
            id: 7,
            name: "goal",
            opacity: 1,
            rotation: 0,
            type: "",
            visible: true,
            width: 16,
            x: 32,
            y: 32,
          },
          ...extraObjects,
        ],
        opacity: 1,
        type: "objectgroup",
        visible: true,
        x: 0,
        y: 0,
      },
    ],
    tilesets: [
      {
        columns: 8,
        firstgid: 1,
        image: "../../tilesets/poc-ground.png",
        imageheight: 176,
        imagewidth: 128,
        margin: 0,
        name: "poc-ground",
        spacing: 0,
        tilecount: 88,
        tileheight: TILE,
        tilewidth: TILE,
      },
    ],
  };
}

function emptyInterior(): number[] {
  return [
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
    0, 0, 0, 0,
  ];
}

function borderedInterior(): number[] {
  return [
    1, 1, 1, 1,
    1, 0, 0, 1,
    1, 0, 0, 1,
    1, 1, 1, 1,
  ];
}

function tileIndex(x: number, y: number, width = 4): number {
  return y * width + x;
}

function cellCenter(tileX: number, tileY: number): { x: number; y: number } {
  return { x: tileX * TILE + 8, y: tileY * TILE + 8 };
}

function tileData(document: unknown): number[] {
  const map = document as {
    layers: readonly { type: string; data?: readonly number[] }[];
  };
  const layer = map.layers.find((candidate) => candidate.type === "tilelayer");
  if (layer?.data === undefined) {
    throw new Error("missing tile layer");
  }
  return [...layer.data];
}

function mapDimensions(document: unknown): { width: number; height: number } {
  const map = document as { width: number; height: number };
  return { width: map.width, height: map.height };
}

function enabled(source: unknown = makeMap(emptyInterior())) {
  return selectEditorTool(
    toggleLevelEditor(createLevelEditor(source, MAP_URL)),
    "ground",
  );
}

function cursorEnabled(source: unknown = makeMap(emptyInterior())) {
  return toggleLevelEditor(createLevelEditor(source, MAP_URL));
}

describe("createLevelEditor", () => {
  it("starts disabled on the cursor tool with a parsed level and no unsaved edits", () => {
    const source = makeMap(emptyInterior());
    const editor = createLevelEditor(source, MAP_URL);

    expect(editor.enabled).toBe(false);
    expect(editor.selectedToolId).toBe("cursor");
    expect(editor.dirty).toBe(false);
    expect(editor.mapUrl).toBe(MAP_URL);
    expect(editor.level.tileSize).toBe(TILE);
    expect(editor.level.tileLayer.data[tileIndex(0, 0)]).toBe(0);
    expect(editor.visualTiles).toHaveLength(16);
    expect(editor.caveBackdropTiles).toHaveLength(
      (4 + CAVE_BACKDROP_PADDING_TILES * 2) ** 2,
    );
    expect(editor.foregroundTiles).toHaveLength(16);
    expect(editor.overlayTiles).toHaveLength(16);
  });

  it("does not mutate the source document", () => {
    const source = makeMap(emptyInterior());
    const original = JSON.stringify(source);
    const editor = enabled(source);
    paintEditorWorld(editor, cellCenter(1, 1).x, cellCenter(1, 1).y, false);
    expect(JSON.stringify(source)).toBe(original);
  });

  it("rejects a map URL that is not a chapter level JSON path", () => {
    expect(() =>
      createLevelEditor(makeMap(emptyInterior()), "/assets/maps/README.md"),
    ).toThrow(TiledLevelError);
  });
});

describe("toggleLevelEditor", () => {
  it("turns edit mode on and off", () => {
    const editor = createLevelEditor(makeMap(emptyInterior()), MAP_URL);
    const on = toggleLevelEditor(editor);
    expect(on.enabled).toBe(true);
    expect(toggleLevelEditor(on).enabled).toBe(false);
  });

  it("clears an in-progress stroke so the next click does not draw a line", () => {
    const start = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const resumed = toggleLevelEditor(toggleLevelEditor(start));
    const secondClick = paintEditorWorld(
      resumed,
      cellCenter(1, 1).x + TILE * 2,
      cellCenter(1, 1).y,
      false,
    );
    expect(secondClick.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);
    expect(secondClick.level.tileLayer.data[tileIndex(3, 1)]).toBe(GROUND_TILE_GID);
  });
});

describe("selectEditorTool", () => {
  it("selects a palette tool", () => {
    const editor = createLevelEditor(makeMap(emptyInterior()), MAP_URL);
    expect(selectEditorTool(editor, "cursor").selectedToolId).toBe("cursor");
    expect(selectEditorTool(editor, "ice").selectedToolId).toBe("ice");
    expect(selectEditorTool(editor, "scaffolding").selectedToolId).toBe(
      "scaffolding",
    );
    expect(selectEditorTool(editor, "treeTrunk").selectedToolId).toBe("treeTrunk");
    expect(selectEditorTool(editor, "treeLeaves").selectedToolId).toBe(
      "treeLeaves",
    );
    expect(selectEditorTool(editor, "crumble").selectedToolId).toBe("crumble");
    expect(selectEditorTool(editor, "groundPipe").selectedToolId).toBe(
      "groundPipe",
    );
    expect(selectEditorTool(editor, "spike").selectedToolId).toBe("spike");
  });

  it("starts a new stroke when the tool changes mid-drag", () => {
    const start = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const switched = selectEditorTool(start, "ice");
    const second = paintEditorWorld(
      switched,
      cellCenter(1, 1).x + TILE * 2,
      cellCenter(1, 1).y,
      false,
    );
    expect(second.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(second.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);
    expect(second.level.tileLayer.data[tileIndex(3, 1)]).toBe(ICE_BLOCK_TILE_GID);
  });
});

describe("paintEditorWorld", () => {
  it("ignores paint while edit mode is off", () => {
    const editor = createLevelEditor(makeMap(emptyInterior()), MAP_URL);
    const next = paintEditorWorld(
      editor,
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(next).toBe(editor);
  });

  it("places the generic ground GID and applies visual autotiling", () => {
    const editor = enabled();
    const { x, y } = cellCenter(1, 1);
    const next = paintEditorWorld(editor, x, y, false);

    expect(next.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(next.visualTiles[tileIndex(1, 1)]).not.toBe(GROUND_TILE_GID);
    expect(next.visualTiles[tileIndex(1, 1)]).toBeGreaterThan(9);
    expect(next.foregroundTiles[tileIndex(1, 0)]).toBe(GRASS_NARROW_TILE_GID);
    expect(next.foregroundTiles[tileIndex(1, 2)]).toBe(VINE_TILE_GID);
    const overlaySeed = seedFromString(MAP_URL);
    expect(next.overlayTiles[tileIndex(1, 0)]).toBe(
      pickOverlayGid(1, 0, overlaySeed, { mushroom: ["up"], stone: ["up"] }),
    );
    expect(next.overlayTiles[tileIndex(1, 2)]).toBe(0);
    expect(
      next.caveBackdropTiles[
        caveBackdropIndex(1, 1, 4, CAVE_BACKDROP_PADDING_TILES)
      ],
    ).toBeGreaterThan(0);
    expect(next.dirty).toBe(true);
    expect(
      next.level.solids.some(
        (solid) => solid.x === TILE && solid.y === TILE && solid.width === TILE,
      ),
    ).toBe(true);
  });

  it("updates neighbor autotile variants when an adjacent cell is painted", () => {
    const first = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const isolated = first.visualTiles[tileIndex(1, 1)];
    const second = paintEditorWorld(
      first,
      cellCenter(1, 0).x,
      cellCenter(1, 0).y,
      false,
    );

    expect(second.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(second.visualTiles[tileIndex(1, 1)]).not.toBe(isolated);
  });

  it("places ice as solid ice, scaffolding and trees as solid ground, and crumble as a platform", () => {
    const ice = paintEditorWorld(
      selectEditorTool(enabled(), "ice"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(ice.level.tileLayer.data[tileIndex(1, 1)]).toBe(ICE_BLOCK_TILE_GID);
    expect(ice.level.iceBlocks.length).toBeGreaterThan(0);
    expect(ice.level.solids.some((solid) => solid.x === TILE && solid.y === TILE)).toBe(
      true,
    );

    const scaffolding = paintEditorWorld(
      selectEditorTool(enabled(), "scaffolding"),
      cellCenter(2, 1).x,
      cellCenter(2, 1).y,
      false,
    );
    expect(scaffolding.level.tileLayer.data[tileIndex(2, 1)]).toBe(
      SCAFFOLDING_TILE_GID,
    );
    expect(
      scaffolding.level.solids.some(
        (solid) => solid.x === TILE * 2 && solid.y === TILE,
      ),
    ).toBe(true);
    expect(scaffolding.level.iceBlocks).toEqual([]);

    const trunk = paintEditorWorld(
      selectEditorTool(enabled(), "treeTrunk"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(trunk.level.tileLayer.data[tileIndex(1, 1)]).toBe(TREE_TRUNK_TILE_GID);
    expect(trunk.visualTiles[tileIndex(1, 1)]).toBe(TREE_TRUNK_TILE_GID);
    expect(
      trunk.level.solids.some((solid) => solid.x === TILE && solid.y === TILE),
    ).toBe(true);
    expect(trunk.level.iceBlocks).toEqual([]);
    expect(trunk.foregroundTiles[tileIndex(1, 0)]).toBe(0);
    expect(trunk.foregroundTiles[tileIndex(1, 2)]).toBe(0);

    const leaves = paintEditorWorld(
      selectEditorTool(enabled(), "treeLeaves"),
      cellCenter(2, 1).x,
      cellCenter(2, 1).y,
      false,
    );
    expect(leaves.level.tileLayer.data[tileIndex(2, 1)]).toBe(
      TREE_LEAVES_TILE_GID,
    );
    expect(leaves.visualTiles[tileIndex(2, 1)]).toBe(TREE_LEAVES_TILE_GID);
    expect(
      leaves.level.solids.some(
        (solid) => solid.x === TILE * 2 && solid.y === TILE,
      ),
    ).toBe(false);
    expect(
      leaves.level.leafTiles.some(
        (leaf) => leaf.x === TILE * 2 && leaf.y === TILE,
      ),
    ).toBe(true);
    expect(leaves.level.iceBlocks).toEqual([]);

    const crumble = paintEditorWorld(
      selectEditorTool(enabled(), "crumble"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(crumble.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      CRUMBLE_BLOCK_TILE_GID,
    );
    expect(crumble.level.crumblePlatforms).toHaveLength(1);
    expect(
      crumble.level.solids.some((solid) => solid.x === TILE && solid.y === TILE),
    ).toBe(false);
  });

  it("groups adjacent crumble tiles into one platform", () => {
    const first = paintEditorWorld(
      selectEditorTool(enabled(), "crumble"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const second = paintEditorWorld(
      first,
      cellCenter(2, 1).x,
      cellCenter(2, 1).y,
      false,
    );
    expect(second.level.crumblePlatforms).toHaveLength(1);
    expect(second.level.crumblePlatforms[0]?.tiles).toHaveLength(2);
  });

  it("splits a crumble platform when the connecting tile is erased", () => {
    const row = paintEditorWorld(
      paintEditorWorld(
        paintEditorWorld(
          selectEditorTool(enabled(), "crumble"),
          cellCenter(1, 1).x,
          cellCenter(1, 1).y,
          false,
        ),
        cellCenter(2, 1).x,
        cellCenter(2, 1).y,
        false,
      ),
      cellCenter(3, 1).x,
      cellCenter(3, 1).y,
      false,
    );
    const split = paintEditorWorld(
      endEditorStroke(row),
      cellCenter(2, 1).x,
      cellCenter(2, 1).y,
      true,
    );
    expect(split.level.crumblePlatforms).toHaveLength(2);
  });

  it("erases a tile back to empty", () => {
    const painted = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const erased = paintEditorWorld(
      painted,
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      true,
    );
    expect(erased.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(erased.visualTiles[tileIndex(1, 1)]).toBe(0);
    expect(erased.foregroundTiles[tileIndex(1, 0)]).toBe(0);
    expect(erased.foregroundTiles[tileIndex(1, 2)]).toBe(0);
    expect(erased.overlayTiles[tileIndex(1, 0)]).toBe(0);
    expect(erased.overlayTiles[tileIndex(1, 2)]).toBe(0);
    expect(
      erased.level.solids.some((solid) => solid.x === TILE && solid.y === TILE),
    ).toBe(false);
  });

  it("erases skipped cells while the pointer is held", () => {
    const painted = paintEditorWorld(
      paintEditorWorld(
        enabled(),
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        false,
      ),
      cellCenter(1, 1).x + TILE * 2,
      cellCenter(1, 1).y,
      false,
    );
    const startErase = paintEditorWorld(
      endEditorStroke(painted),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      true,
    );
    const dragged = paintEditorWorld(
      startErase,
      cellCenter(1, 1).x + TILE * 2,
      cellCenter(1, 1).y,
      true,
    );
    expect(dragged.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(dragged.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);
    expect(dragged.level.tileLayer.data[tileIndex(3, 1)]).toBe(0);
  });

  it("returns the same level when the cell already has the target GID", () => {
    const editor = enabled(makeMap(borderedInterior()));
    const painted = paintEditorWorld(
      editor,
      cellCenter(0, 0).x,
      cellCenter(0, 0).y,
      false,
    );
    expect(painted.level).toBe(editor.level);
    expect(painted.visualTiles).toBe(editor.visualTiles);
    expect(painted.caveBackdropTiles).toBe(editor.caveBackdropTiles);
    expect(painted.foregroundTiles).toBe(editor.foregroundTiles);
    expect(painted.overlayTiles).toBe(editor.overlayTiles);
    expect(
      paintEditorWorld(
        painted,
        cellCenter(0, 0).x,
        cellCenter(0, 0).y,
        false,
      ),
    ).toBe(painted);
  });

  it("grows the map when painting to the right or below", () => {
    const right = paintEditorWorld(enabled(), cellCenter(4, 1).x, cellCenter(4, 1).y, false);
    expect(right.level.tileLayer.width).toBe(5);
    expect(right.level.tileLayer.height).toBe(4);
    expect(right.level.width).toBe(TILE * 5);
    expect(right.level.tileLayer.data).toHaveLength(20);
    expect(right.level.tileLayer.data[tileIndex(4, 1, 5)]).toBe(GROUND_TILE_GID);
    expect(right.level.tileLayer.data[tileIndex(4, 0, 5)]).toBe(0);
    expect(mapDimensions(right.document)).toEqual({ width: 5, height: 4 });
    expect(right.originDelta).toEqual({ x: 0, y: 0 });

    const below = paintEditorWorld(enabled(), cellCenter(1, 4).x, cellCenter(1, 4).y, false);
    expect(below.level.tileLayer.width).toBe(4);
    expect(below.level.tileLayer.height).toBe(5);
    expect(below.level.tileLayer.data[tileIndex(1, 4, 4)]).toBe(GROUND_TILE_GID);
    expect(below.level.tileLayer.data[tileIndex(0, 4, 4)]).toBe(0);
  });

  it("grows left and up, filling new cells with 0 and shifting objects", () => {
    const left = paintEditorWorld(enabled(), cellCenter(-1, 1).x, cellCenter(-1, 1).y, false);
    expect(left.level.tileLayer.width).toBe(5);
    expect(left.level.tileLayer.height).toBe(4);
    expect(left.level.tileLayer.data[tileIndex(0, 1, 5)]).toBe(GROUND_TILE_GID);
    expect(left.level.tileLayer.data[tileIndex(1, 1, 5)]).toBe(0);
    expect(left.originDelta).toEqual({ x: 1, y: 0 });
    expect(listMapObjects(left.document).find((object) => object.id === 6)).toMatchObject({
      x: 32,
      y: 16,
    });

    const up = paintEditorWorld(enabled(), cellCenter(1, -1).x, cellCenter(1, -1).y, false);
    expect(up.level.tileLayer.width).toBe(4);
    expect(up.level.tileLayer.height).toBe(5);
    expect(up.level.tileLayer.data[tileIndex(1, 0, 4)]).toBe(GROUND_TILE_GID);
    expect(up.originDelta).toEqual({ x: 0, y: 1 });
    expect(listMapObjects(up.document).find((object) => object.id === 6)).toMatchObject({
      x: 16,
      y: 32,
    });
  });

  it("does not keep shifting the origin after a left expand in the same stroke", () => {
    const expanded = paintEditorWorld(
      enabled(),
      cellCenter(-1, 1).x,
      cellCenter(-1, 1).y,
      false,
    );
    expect(expanded.originDelta).toEqual({ x: 1, y: 0 });
    const continued = paintEditorWorld(
      expanded,
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(continued.originDelta).toEqual({ x: 0, y: 0 });
    expect(continued.level.tileLayer.width).toBe(5);
    expect(continued.level.tileLayer.data[tileIndex(0, 1, 5)]).toBe(GROUND_TILE_GID);
    expect(continued.level.tileLayer.data[tileIndex(1, 1, 5)]).toBe(GROUND_TILE_GID);
    expect(listMapObjects(continued.document).find((object) => object.id === 6)).toMatchObject({
      x: 32,
      y: 16,
    });
    expect(endEditorStroke(expanded).originDelta).toEqual({ x: 0, y: 0 });
  });

  it("fills a drag that leaves the map and grows to cover the stroke", () => {
    const start = paintEditorWorld(
      enabled(),
      cellCenter(2, 1).x,
      cellCenter(2, 1).y,
      false,
    );
    const dragged = paintEditorWorld(
      start,
      cellCenter(5, 1).x,
      cellCenter(5, 1).y,
      false,
    );
    expect(dragged.level.tileLayer.width).toBe(6);
    expect(dragged.level.tileLayer.data[tileIndex(2, 1, 6)]).toBe(GROUND_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(3, 1, 6)]).toBe(GROUND_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(4, 1, 6)]).toBe(GROUND_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(5, 1, 6)]).toBe(GROUND_TILE_GID);
  });

  it("does not grow the map when erasing outside the bounds", () => {
    const editor = enabled();
    expect(paintEditorWorld(editor, -8, 8, true)).toBe(editor);
    expect(paintEditorWorld(editor, 8, 80, true)).toBe(editor);
    expect(editor.level.tileLayer.width).toBe(4);
    expect(editor.level.tileLayer.height).toBe(4);
  });

  it("fills skipped cells while the pointer is held", () => {
    const start = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const dragged = paintEditorWorld(
      start,
      cellCenter(1, 1).x + TILE * 2,
      cellCenter(1, 1).y,
      false,
    );
    expect(dragged.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(2, 1)]).toBe(GROUND_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(3, 1)]).toBe(GROUND_TILE_GID);
  });

  it("does not fill a line after the stroke ends", () => {
    const start = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const ended = endEditorStroke(start);
    const secondClick = paintEditorWorld(
      ended,
      cellCenter(1, 1).x + TILE * 2,
      cellCenter(1, 1).y,
      false,
    );
    expect(secondClick.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(secondClick.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);
    expect(secondClick.level.tileLayer.data[tileIndex(3, 1)]).toBe(GROUND_TILE_GID);
  });
});

describe("spike painting", () => {
  it("orients a spike against the nearest adjacent standable tile", () => {
    const floor = paintEditorWorld(
      selectEditorTool(
        enabled(
          makeMap([
            0, 0, 0, 0,
            0, 0, 0, 0,
            0, GROUND_TILE_GID, 0, 0,
            0, 0, 0, 0,
          ]),
        ),
        "spike",
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(floor.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_UP_TILE_GID);
    expect(floor.level.spikes).toEqual([spikeHitbox(1, 1, TILE, "up")]);
    expect(floor.visualTiles[tileIndex(1, 1)]).toBe(SPIKE_UP_TILE_GID);

    const ceiling = paintEditorWorld(
      selectEditorTool(
        enabled(
          makeMap([
            0, GROUND_TILE_GID, 0, 0,
            0, 0, 0, 0,
            0, 0, 0, 0,
            0, 0, 0, 0,
          ]),
        ),
        "spike",
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(ceiling.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_DOWN_TILE_GID);

    const leftWall = paintEditorWorld(
      selectEditorTool(
        enabled(
          makeMap([
            0, 0, 0, 0,
            GROUND_TILE_GID, 0, 0, 0,
            0, 0, 0, 0,
            0, 0, 0, 0,
          ]),
        ),
        "spike",
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(leftWall.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_RIGHT_TILE_GID);

    const rightWall = paintEditorWorld(
      selectEditorTool(
        enabled(
          makeMap([
            0, 0, 0, 0,
            0, 0, GROUND_TILE_GID, 0,
            0, 0, 0, 0,
            0, 0, 0, 0,
          ]),
        ),
        "spike",
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(rightWall.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_LEFT_TILE_GID);
  });

  it("defaults to pointing up when no adjacent wall exists", () => {
    const next = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(next.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_UP_TILE_GID);
  });

  it("orients each cell independently while dragging along a floor", () => {
    const start = paintEditorWorld(
      selectEditorTool(
        enabled(
          makeMap([
            0, 0, 0, 0,
            0, 0, 0, 0,
            0, GROUND_TILE_GID, GROUND_TILE_GID, GROUND_TILE_GID,
            0, 0, 0, 0,
          ]),
        ),
        "spike",
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const dragged = paintEditorWorld(
      start,
      cellCenter(3, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(dragged.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_UP_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(2, 1)]).toBe(SPIKE_UP_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(3, 1)]).toBe(SPIKE_UP_TILE_GID);
    expect(dragged.level.spikes).toHaveLength(3);
  });

  it("cycles an existing spike clockwise on a modifier click", () => {
    const placed = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const cycled = paintEditorWorld(
      endEditorStroke(placed),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(cycled.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_RIGHT_TILE_GID);
    expect(cycled.level.spikes).toEqual([spikeHitbox(1, 1, TILE, "right")]);

    const again = paintEditorWorld(
      endEditorStroke(cycled),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(again.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_DOWN_TILE_GID);
  });

  it("does not cycle when dragging across other spikes", () => {
    const first = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const second = paintEditorWorld(
      endEditorStroke(first),
      cellCenter(2, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const startCycle = paintEditorWorld(
      endEditorStroke(second),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    const dragged = paintEditorWorld(
      startCycle,
      cellCenter(2, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(dragged.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_RIGHT_TILE_GID);
    expect(dragged.level.tileLayer.data[tileIndex(2, 1)]).toBe(SPIKE_UP_TILE_GID);
  });

  it("does not paint or recyle when dragging after a cycle click", () => {
    const placed = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const cycled = paintEditorWorld(
      endEditorStroke(placed),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    const draggedWhileCycling = paintEditorWorld(
      cycled,
      cellCenter(2, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    const draggedAfterModifierUp = paintEditorWorld(
      draggedWhileCycling,
      cellCenter(2, 1).x,
      cellCenter(1, 1).y,
      false,
      false,
    );
    expect(draggedAfterModifierUp.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      SPIKE_RIGHT_TILE_GID,
    );
    expect(draggedAfterModifierUp.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);
  });

  it("auto-orients a modifier click on an empty cell next to a wall", () => {
    const next = paintEditorWorld(
      selectEditorTool(
        enabled(
          makeMap([
            0, 0, 0, 0,
            GROUND_TILE_GID, 0, 0, 0,
            0, 0, 0, 0,
            0, 0, 0, 0,
          ]),
        ),
        "spike",
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(next.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_RIGHT_TILE_GID);
  });

  it("auto-places instead of cycling when the cell is empty", () => {
    const next = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(next.level.tileLayer.data[tileIndex(1, 1)]).toBe(SPIKE_UP_TILE_GID);
  });

  it("does not cycle when another tool is selected", () => {
    const spiked = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const overwritten = paintEditorWorld(
      selectEditorTool(endEditorStroke(spiked), "ground"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(overwritten.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
  });

  it("erases a spike back to empty", () => {
    const painted = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const erased = paintEditorWorld(
      painted,
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      true,
    );
    expect(erased.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(erased.level.spikes).toEqual([]);
  });

  it("erases a spike even when the cycle modifier is held", () => {
    const painted = paintEditorWorld(
      selectEditorTool(enabled(), "spike"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const erased = paintEditorWorld(
      endEditorStroke(painted),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      true,
      true,
    );
    expect(erased.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(erased.level.spikes).toEqual([]);
  });
});

describe("ground pipe painting", () => {
  it("paints a solid ground pipe facing air and merges its collision", () => {
    const painted = paintEditorWorld(
      selectEditorTool(
        enabled(
          makeMap([
            0, 0, 0, 0,
            GROUND_TILE_GID, 0, GROUND_TILE_GID, 0,
            0, GROUND_TILE_GID, 0, 0,
            0, 0, 0, 0,
          ]),
        ),
        "groundPipe",
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(painted.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_PIPE_TOP_TILE_GID,
    );
    expect(painted.visualTiles[tileIndex(1, 1)]).toBe(
      GROUND_PIPE_TOP_TILE_GID,
    );
    const coversPipe = painted.level.solids.some(
      (solid) =>
        solid.x <= TILE &&
        TILE + TILE <= solid.x + solid.width &&
        solid.y <= TILE &&
        TILE + TILE <= solid.y + solid.height,
    );
    expect(coversPipe).toBe(true);
  });

  it("cycles a pipe clockwise through straights, outer corners, and quarters", () => {
    const placed = paintEditorWorld(
      selectEditorTool(enabled(), "groundPipe"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(placed.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_PIPE_TOP_TILE_GID,
    );
    const cycled = paintEditorWorld(
      endEditorStroke(placed),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(cycled.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_PIPE_TOP_RIGHT_TILE_GID,
    );
    const again = paintEditorWorld(
      endEditorStroke(cycled),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(again.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
    );
    // Full clockwise cycle returns to the top edge after 16 steps.
    let state = placed;
    for (let step = 0; step < 16; step += 1) {
      state = paintEditorWorld(
        endEditorStroke(state),
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        false,
        true,
      );
    }
    expect(state.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_PIPE_TOP_TILE_GID,
    );
  });

  it("does not cycle when another tool is selected", () => {
    const piped = paintEditorWorld(
      selectEditorTool(enabled(), "groundPipe"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const overwritten = paintEditorWorld(
      selectEditorTool(endEditorStroke(piped), "ground"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(overwritten.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_TILE_GID,
    );
  });
});

describe("serializeEditorMap", () => {
  it("writes editor GIDs and preserves Tiled metadata", () => {
    const painted = paintEditorWorld(
      selectEditorTool(enabled(), "ice"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const document = serializeEditorMap(painted) as {
      compressionlevel: number;
      tiledversion: string;
      layers: readonly {
        opacity?: number;
        data?: readonly number[];
        type: string;
      }[];
      tilesets: readonly { image: string; tilecount: number }[];
    };

    expect(document.compressionlevel).toBe(-1);
    expect(document.tiledversion).toBe("1.12.2");
    expect(document.layers[0]?.opacity).toBe(1);
    expect(document.tilesets[0]?.image).toBe("../../tilesets/poc-ground.png");
    expect(document.tilesets[0]?.tilecount).toBe(88);
    expect(tileData(document)[tileIndex(1, 1)]).toBe(ICE_BLOCK_TILE_GID);
    expect(tileData(document).every((gid) => gid >= 0 && gid <= 11)).toBe(true);
    expect(createLevelFromTiled(document).iceBlocks.length).toBeGreaterThan(0);
  });

  it("grows the embedded tileset when a quarter pipe is saved", () => {
    const placed = paintEditorWorld(
      selectEditorTool(enabled(), "groundPipe"),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const quarter = paintEditorWorld(
      endEditorStroke(
        paintEditorWorld(
          endEditorStroke(placed),
          cellCenter(1, 1).x,
          cellCenter(1, 1).y,
          false,
          true,
        ),
      ),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
      true,
    );
    expect(quarter.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_PIPE_TOP_RIGHT_QUARTER_TILE_GID,
    );
    const document = serializeEditorMap(quarter) as {
      tilesets: readonly { imageheight: number; tilecount: number }[];
    };
    expect(document.tilesets[0]?.tilecount).toBe(TILESET_BASE_TILE_COUNT);
    expect(document.tilesets[0]?.imageheight).toBe(
      Math.ceil(TILESET_BASE_TILE_COUNT / 8) * TILE,
    );
  });

  it("round-trips a real Tiled map without dropping fields or autotiling the file", () => {
    const source = JSON.parse(
      readFileSync("public/assets/maps/chapter-100/level1.json", "utf8"),
    ) as unknown;
    const editor = enabled(source);
    const painted = paintEditorWorld(editor, 24, 24, false);
    const serialized = serializeEditorMap(painted);
    const original = source as { nextlayerid: number; tilesets: { image: string }[] };
    const saved = serialized as {
      nextlayerid: number;
      tilesets: { image: string }[];
    };

    expect(saved.nextlayerid).toBe(original.nextlayerid);
    expect(saved.tilesets[0]?.image).toBe(original.tilesets[0]?.image);
    expect(createLevelFromTiled(serialized).spawn).toEqual(
      createLevelFromTiled(source).spawn,
    );
    expect(tileData(serialized).every((gid) => gid >= 0 && gid <= 11)).toBe(true);
    expect(tileData(serialized).some((gid) => gid > 11)).toBe(false);
  });
});

describe("markEditorSaved", () => {
  it("clears the dirty flag after a successful save", () => {
    const painted = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(painted.dirty).toBe(true);
    expect(markEditorSaved(painted).dirty).toBe(false);
    expect(markEditorSaved(enabled()).dirty).toBe(false);
    const clean = enabled();
    expect(markEditorSaved(clean)).toBe(clean);
  });

  it("keeps saved history in sync so undo after save is dirty again", () => {
    const saved = markEditorSaved(
      endEditorStroke(
        paintEditorWorld(
          enabled(),
          cellCenter(1, 1).x,
          cellCenter(1, 1).y,
          false,
        ),
      ),
    );
    expect(saved.dirty).toBe(false);
    const undone = undoEditor(saved);
    expect(undone.dirty).toBe(true);
    expect(undone.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    const redone = redoEditor(undone);
    expect(redone.dirty).toBe(false);
    expect(redone.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
  });
});

describe("undoEditor and redoEditor", () => {
  it("ignores undo and redo while edit mode is off", () => {
    const editor = createLevelEditor(makeMap(emptyInterior()), MAP_URL);
    expect(undoEditor(editor)).toBe(editor);
    expect(redoEditor(editor)).toBe(editor);
  });

  it("returns the same state when there is nothing to undo or redo", () => {
    const editor = enabled();
    expect(undoEditor(editor)).toBe(editor);
    expect(redoEditor(editor)).toBe(editor);
  });

  it("undoes and redoes a paint stroke", () => {
    const painted = endEditorStroke(
      paintEditorWorld(
        enabled(),
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        false,
      ),
    );
    const undone = undoEditor(painted);
    expect(undone.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(undone.dirty).toBe(false);

    const redone = redoEditor(undone);
    expect(redone.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(redone.dirty).toBe(true);
    expect(redone.visualTiles[tileIndex(1, 1)]).not.toBe(GROUND_TILE_GID);
    expect(redone.foregroundTiles[tileIndex(1, 0)]).toBe(GRASS_NARROW_TILE_GID);
  });

  it("treats a drag as a single command", () => {
    const dragged = endEditorStroke(
      paintEditorWorld(
        paintEditorWorld(
          enabled(),
          cellCenter(1, 1).x,
          cellCenter(1, 1).y,
          false,
        ),
        cellCenter(1, 1).x + TILE * 2,
        cellCenter(1, 1).y,
        false,
      ),
    );
    const undone = undoEditor(dragged);
    expect(undone.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(undone.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);
    expect(undone.level.tileLayer.data[tileIndex(3, 1)]).toBe(0);

    const redone = redoEditor(undone);
    expect(redone.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(redone.level.tileLayer.data[tileIndex(2, 1)]).toBe(GROUND_TILE_GID);
    expect(redone.level.tileLayer.data[tileIndex(3, 1)]).toBe(GROUND_TILE_GID);
  });

  it("undoes and redoes a paint that grew the map", () => {
    const painted = endEditorStroke(
      paintEditorWorld(enabled(), cellCenter(-1, 1).x, cellCenter(-1, 1).y, false),
    );
    expect(painted.level.tileLayer.width).toBe(5);
    expect(listMapObjects(painted.document).find((object) => object.id === 6)).toMatchObject({
      x: 32,
      y: 16,
    });

    const undone = undoEditor(painted);
    expect(undone.level.tileLayer.width).toBe(4);
    expect(undone.level.tileLayer.height).toBe(4);
    expect(undone.level.tileLayer.data).toEqual(emptyInterior());
    expect(undone.originDelta).toEqual({ x: -1, y: 0 });
    expect(listMapObjects(undone.document).find((object) => object.id === 6)).toMatchObject({
      x: 16,
      y: 16,
    });
    expect(mapDimensions(undone.document)).toEqual({ width: 4, height: 4 });

    const redone = redoEditor(undone);
    expect(redone.level.tileLayer.width).toBe(5);
    expect(redone.level.tileLayer.data[tileIndex(0, 1, 5)]).toBe(GROUND_TILE_GID);
    expect(redone.originDelta).toEqual({ x: 1, y: 0 });
    expect(listMapObjects(redone.document).find((object) => object.id === 6)).toMatchObject({
      x: 32,
      y: 16,
    });
  });

  it("undoes an in-progress stroke as one command", () => {
    const painted = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const undone = undoEditor(painted);
    expect(undone.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(undone.strokeCell).toBeNull();
  });

  it("commits a stroke when toggling edit mode so it can be undone after turning editing back on", () => {
    const painted = paintEditorWorld(
      enabled(),
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    const restored = toggleLevelEditor(toggleLevelEditor(painted));
    expect(restored.enabled).toBe(true);
    expect(undoEditor(restored).level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
  });

  it("undoes strokes in reverse order and clears redo after a new paint", () => {
    const first = endEditorStroke(
      paintEditorWorld(
        enabled(),
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        false,
      ),
    );
    const second = endEditorStroke(
      paintEditorWorld(
        first,
        cellCenter(2, 1).x,
        cellCenter(2, 1).y,
        false,
      ),
    );
    const undoneSecond = undoEditor(second);
    expect(undoneSecond.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_TILE_GID,
    );
    expect(undoneSecond.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);

    const branched = endEditorStroke(
      paintEditorWorld(
        selectEditorTool(undoneSecond, "ice"),
        cellCenter(2, 1).x,
        cellCenter(2, 1).y,
        false,
      ),
    );
    expect(redoEditor(branched)).toBe(branched);
    expect(branched.level.tileLayer.data[tileIndex(2, 1)]).toBe(
      ICE_BLOCK_TILE_GID,
    );

    const undoneBranch = undoEditor(branched);
    expect(undoneBranch.level.tileLayer.data[tileIndex(2, 1)]).toBe(0);
    expect(undoneBranch.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      GROUND_TILE_GID,
    );
  });

  it("undoes a spike cycle and an erase", () => {
    const placed = endEditorStroke(
      paintEditorWorld(
        selectEditorTool(enabled(), "spike"),
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        false,
      ),
    );
    const cycled = endEditorStroke(
      paintEditorWorld(
        placed,
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        false,
        true,
      ),
    );
    expect(cycled.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      SPIKE_RIGHT_TILE_GID,
    );
    const undoneCycle = undoEditor(cycled);
    expect(undoneCycle.level.tileLayer.data[tileIndex(1, 1)]).toBe(
      SPIKE_UP_TILE_GID,
    );

    const erased = endEditorStroke(
      paintEditorWorld(
        undoneCycle,
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        true,
      ),
    );
    expect(erased.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(undoEditor(erased).level.tileLayer.data[tileIndex(1, 1)]).toBe(
      SPIKE_UP_TILE_GID,
    );
  });
});

describe("cursor object drag", () => {
  function objectAt(document: unknown, id: number) {
    const object = listMapObjects(document).find((candidate) => candidate.id === id);
    if (object === undefined) {
      throw new Error(`missing object ${id}`);
    }
    return object;
  }

  it("does not paint tiles while the cursor tool is selected", () => {
    const editor = cursorEnabled();
    const next = paintEditorWorld(
      editor,
      cellCenter(1, 1).x,
      cellCenter(1, 1).y,
      false,
    );
    expect(next).toBe(editor);
    expect(next.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
  });

  it("moves a grabbed object and treats the drag as one undo command", () => {
    const start = cursorEnabled();
    const grabbed = dragEditorObject(start, 28, 28);
    const moved = dragEditorObject(grabbed, 44, 28);
    const committed = endEditorStroke(moved);

    expect(objectAt(committed.document, 6)).toMatchObject({ x: 32, y: 16 });
    expect(committed.level.spawn).toEqual({ x: 33, y: 26 });
    expect(committed.dirty).toBe(true);

    const undone = undoEditor(committed);
    expect(objectAt(undone.document, 6)).toMatchObject({ x: 16, y: 16 });
    expect(undone.level.spawn).toEqual({ x: 17, y: 26 });
    expect(undone.dirty).toBe(false);

    const redone = redoEditor(undone);
    expect(objectAt(redone.document, 6)).toMatchObject({ x: 32, y: 16 });
    expect(redone.level.spawn).toEqual({ x: 33, y: 26 });
    expect(redone.dirty).toBe(true);
  });

  it("moves a rectangle object from its interior", () => {
    const moved = endEditorStroke(
      dragEditorObject(dragEditorObject(cursorEnabled(), 44, 36), 44, 52),
    );
    expect(moved.level.goal).toEqual({ x: 32, y: 48, width: 16, height: 16 });
    expect(objectAt(moved.document, 7)).toMatchObject({ x: 32, y: 48 });
  });

  it("does not grab an object after clicking empty space", () => {
    const miss = dragEditorObject(cursorEnabled(), 8, 8);
    const dragged = dragEditorObject(miss, 28, 28);
    expect(dragged).toBe(miss);
    expect(objectAt(dragged.document, 6)).toMatchObject({ x: 16, y: 16 });
  });

  it("moves an enemy and its route together", () => {
    const source = makeMap(emptyInterior(), 4, 4, [
      {
        height: 16,
        id: 11,
        name: "Enemy",
        properties: [{ name: "route", type: "object", value: 12 }],
        rotation: 0,
        type: "Enemy",
        visible: true,
        width: 16,
        x: 0,
        y: 0,
      },
      {
        height: 0,
        id: 12,
        name: "",
        polyline: [
          { x: 0, y: 0 },
          { x: 16, y: 0 },
        ],
        rotation: 0,
        type: "",
        visible: true,
        width: 0,
        x: 0,
        y: 0,
      },
    ]);
    const moved = endEditorStroke(
      dragEditorObject(dragEditorObject(cursorEnabled(source), 8, 8), 24, 8),
    );
    expect(objectAt(moved.document, 11)).toMatchObject({ x: 16, y: 0 });
    expect(objectAt(moved.document, 12)).toMatchObject({ x: 16, y: 0 });
    expect(moved.level.enemies[0]?.waypoints).toEqual([
      { x: 24, y: 8 },
      { x: 40, y: 8 },
    ]);
  });

  it("moves a linked route by the same snapped delta as its enemy", () => {
    const source = makeMap(emptyInterior(), 4, 4, [
      {
        height: 16,
        id: 11,
        name: "Enemy",
        properties: [{ name: "route", type: "object", value: 12 }],
        rotation: 0,
        type: "Enemy",
        visible: true,
        width: 16,
        x: 0,
        y: 0,
      },
      {
        height: 0,
        id: 12,
        name: "",
        polyline: [
          { x: 0, y: 0 },
          { x: 16, y: 0 },
        ],
        rotation: 0,
        type: "",
        visible: true,
        width: 0,
        x: 8,
        y: 8,
      },
    ]);
    const moved = endEditorStroke(
      dragEditorObject(dragEditorObject(cursorEnabled(source), 8, 8), 24, 8),
    );
    expect(objectAt(moved.document, 11)).toMatchObject({ x: 16, y: 0 });
    expect(objectAt(moved.document, 12)).toMatchObject({ x: 24, y: 8 });
    expect(moved.level.enemies[0]?.waypoints).toEqual([
      { x: 24, y: 8 },
      { x: 40, y: 8 },
    ]);
  });

  it("undoes object moves independently of tile strokes", () => {
    const painted = endEditorStroke(
      paintEditorWorld(
        enabled(),
        cellCenter(1, 1).x,
        cellCenter(1, 1).y,
        false,
      ),
    );
    const moved = endEditorStroke(
      dragEditorObject(
        dragEditorObject(selectEditorTool(painted, "cursor"), 28, 28),
        44,
        28,
      ),
    );
    expect(moved.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(objectAt(moved.document, 6)).toMatchObject({ x: 32, y: 16 });

    const undoneMove = undoEditor(moved);
    expect(undoneMove.level.tileLayer.data[tileIndex(1, 1)]).toBe(GROUND_TILE_GID);
    expect(objectAt(undoneMove.document, 6)).toMatchObject({ x: 16, y: 16 });

    const undonePaint = undoEditor(undoneMove);
    expect(undonePaint.level.tileLayer.data[tileIndex(1, 1)]).toBe(0);
    expect(objectAt(undonePaint.document, 6)).toMatchObject({ x: 16, y: 16 });
  });

  it("snaps object origins to the tile grid while dragging", () => {
    const start = cursorEnabled();
    const nudged = dragEditorObject(dragEditorObject(start, 40, 40), 44, 41);
    expect(objectAt(nudged.document, 7)).toMatchObject({ x: 32, y: 32 });

    const stepped = endEditorStroke(dragEditorObject(nudged, 56, 40));
    expect(objectAt(stepped.document, 7)).toMatchObject({ x: 48, y: 32 });
    expect(stepped.level.goal).toEqual({ x: 48, y: 32, width: 16, height: 16 });
  });

  it("snaps an off-grid object onto the tile grid on grab", () => {
    const source = makeMap(emptyInterior(), 4, 4, [
      {
        height: 32,
        id: 20,
        name: "checkpoint",
        rotation: 0,
        type: "",
        visible: true,
        width: 16,
        x: 20,
        y: 36,
      },
    ]);
    const snapped = endEditorStroke(
      dragEditorObject(cursorEnabled(source), 24, 40),
    );
    expect(objectAt(snapped.document, 20)).toMatchObject({ x: 16, y: 32 });
  });
});
