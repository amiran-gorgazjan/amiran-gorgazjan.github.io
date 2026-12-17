import { describe, expect, it } from "vitest";

import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import type { TiledMapJson } from "@/levels/types";
import {
  clickEditorManhole,
  createLevelEditor,
  endEditorStroke,
  getEditorHoverPreview,
  selectEditorTool,
  toggleLevelEditor,
} from "@/editor/levelEditor";
import { createEmptyLevelMap } from "@/editor/emptyLevelMap";

const MAP_URL = "/assets/maps/chapter-1/level1.json";

function makeMapWithManhole(): TiledMapJson {
  return {
    orientation: "orthogonal",
    width: 4,
    height: 2,
    tilewidth: 16,
    tileheight: 16,
    layers: [
      {
        id: 1,
        name: "tiles",
        type: "tilelayer",
        width: 4,
        height: 2,
        data: [0, 0, 0, 0, 1, 1, 1, 1],
      },
      {
        id: 2,
        name: "entities",
        type: "objectgroup",
        objects: [
          { id: 1, name: "spawn", x: 16, y: 0, width: 16, height: 32 },
          { id: 2, name: "goal", x: 48, y: 0, width: 16, height: 16 },
          { id: 3, name: "manholeCover", x: 16, y: 8, width: 32, height: 8 },
        ],
      },
    ],
    tilesets: [
      {
        firstgid: 1,
        name: "poc-ground",
        image: "../tilesets/poc-ground.png",
        tilewidth: 16,
        tileheight: 16,
        columns: 4,
      },
    ],
  };
}

function manholeEnabled() {
  return selectEditorTool(
    toggleLevelEditor(createLevelEditor(createEmptyLevelMap(), MAP_URL)),
    "manhole",
  );
}

describe("manholeCover level data", () => {
  it("parses manholeCover rectangles into level data", () => {
    const level = createLevelFromTiled(makeMapWithManhole());
    expect(level.manholeCovers).toEqual([{ x: 16, y: 8, width: 32, height: 8 }]);
  });

  it("defaults to no covers", () => {
    const level = createLevelFromTiled(createEmptyLevelMap());
    expect(level.manholeCovers).toEqual([]);
  });
});

describe("manhole editor tool", () => {
  it("places a 2-tiles-wide, half-tile-tall lid", () => {
    const placed = clickEditorManhole(manholeEnabled(), 40, 8, false);
    expect(placed.level.manholeCovers).toEqual([
      { x: 32, y: 8, width: 32, height: 8 },
    ]);
    expect(placed.dirty).toBe(true);
  });

  it("places only once per stroke", () => {
    const first = clickEditorManhole(manholeEnabled(), 8, 8, false);
    const second = clickEditorManhole(first, 40, 8, false);
    expect(second).toBe(first);
  });

  it("deletes with right-click", () => {
    const placed = endEditorStroke(clickEditorManhole(manholeEnabled(), 40, 8, false));
    const tool = selectEditorTool(placed, "manhole");
    const cleared = endEditorStroke(clickEditorManhole(endEditorStroke(tool), 48, 12, true));
    expect(cleared.level.manholeCovers).toEqual([]);
  });

  it("previews the lid ghost", () => {
    const preview = getEditorHoverPreview(manholeEnabled(), 40, 10);
    expect(preview).toMatchObject({ kind: "manhole", width: 32, height: 8 });
  });
});
