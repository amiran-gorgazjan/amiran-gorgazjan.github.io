import { describe, expect, it } from "vitest";

import {
  clickEditorSpring,
  createLevelEditor,
  dragEditorObject,
  endEditorStroke,
  redoEditor,
  selectEditorTool,
  toggleLevelEditor,
  undoEditor,
} from "@/editor";
import { listMapObjects } from "@/editor/objects";

const MAP_URL = "/assets/maps/chapter-0/level1.json";
const TILE = 16;

function makeMap(): unknown {
  return {
    compressionlevel: -1,
    height: 4,
    infinite: false,
    nextlayerid: 3,
    nextobjectid: 8,
    orientation: "orthogonal",
    renderorder: "right-down",
    tiledversion: "1.12.2",
    tileheight: TILE,
    tilewidth: TILE,
    type: "map",
    version: "1.10",
    width: 4,
    layers: [
      {
        data: new Array(16).fill(0),
        height: 4,
        id: 1,
        name: "tiles",
        opacity: 1,
        type: "tilelayer",
        visible: true,
        width: 4,
        x: 0,
        y: 0,
      },
      {
        draworder: "topdown",
        id: 2,
        name: "entities",
        objects: [
          { height: 32, id: 6, name: "spawn", opacity: 1, rotation: 0, type: "", visible: true, width: 16, x: 0, y: 0 },
          { height: 16, id: 7, name: "goal", opacity: 1, rotation: 0, type: "", visible: true, width: 16, x: 32, y: 32 },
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

function springEnabled() {
  return selectEditorTool(toggleLevelEditor(createLevelEditor(makeMap(), MAP_URL)), "spring");
}

describe("spring editor tool", () => {
  it("places a 2-block-wide pad as a single map object", () => {
    const placed = clickEditorSpring(springEnabled(), 40, 8, false);

    expect(placed.level.springs).toEqual([
      { x: 32, y: 0, width: 32, height: 16, direction: "up" },
    ]);
    const objects = listMapObjects(placed.document).filter((object) => object.name === "spring");
    expect(objects).toHaveLength(1);
    expect(objects[0]).toMatchObject({ width: 32, height: 16 });
    expect(placed.dirty).toBe(true);
  });

  it("places only once per stroke so drags never spray pads", () => {
    const first = clickEditorSpring(springEnabled(), 8, 40, false);
    const second = clickEditorSpring(first, 40, 40, false);
    expect(second).toBe(first);
    expect(second.level.springs).toHaveLength(1);
  });

  it("rotates clockwise with the cycle modifier and resizes the unit", () => {
    const placed = endEditorStroke(clickEditorSpring(springEnabled(), 40, 8, false));
    expect(placed.level.springs).toHaveLength(1);
    const right = endEditorStroke(clickEditorSpring(placed, 48, 8, false, true));
    expect(right.level.springs[0]?.direction).toBe("right");
    expect(right.level.springs[0]).toMatchObject({ width: 16, height: 32 });

    const left = endEditorStroke(
      clickEditorSpring(right, (right.level.springs[0]?.x ?? 0) + 8, (right.level.springs[0]?.y ?? 0) + 16, false, true),
    );
    expect(left.level.springs[0]?.direction).toBe("left");
    expect(left.level.springs[0]).toMatchObject({ width: 16, height: 32 });

    const up = endEditorStroke(
      clickEditorSpring(left, (left.level.springs[0]?.x ?? 0) + 8, (left.level.springs[0]?.y ?? 0) + 16, false, true),
    );
    expect(up.level.springs[0]?.direction).toBe("up");
    expect(up.level.springs[0]).toMatchObject({ width: 32, height: 16 });
  });

  it("moves the whole pad with the cursor tool", () => {
    const placed = endEditorStroke(clickEditorSpring(springEnabled(), 40, 8, false));
    const cursor = selectEditorTool(placed, "cursor");
    const moved = endEditorStroke(
      dragEditorObject(dragEditorObject(cursor, 48, 8), 48, 24),
    );
    expect(moved.level.springs).toEqual([
      { x: 32, y: 16, width: 32, height: 16, direction: "up" },
    ]);
  });

  it("deletes with right-click and undoes placement, rotation, and deletion", () => {
    const placed = endEditorStroke(clickEditorSpring(springEnabled(), 40, 8, false));
    expect(placed.level.springs).toHaveLength(1);
    expect(undoEditor(placed).level.springs).toEqual([]);
    expect(redoEditor(undoEditor(placed)).level.springs).toHaveLength(1);

    const rotated = endEditorStroke(clickEditorSpring(placed, 48, 8, false, true));
    expect(rotated.level.springs[0]?.direction).toBe("right");
    expect(undoEditor(rotated).level.springs[0]?.direction).toBe("up");

    const spring = rotated.level.springs[0];
    const deleted = endEditorStroke(
      clickEditorSpring(rotated, (spring?.x ?? 0) + 8, (spring?.y ?? 0) + 16, true),
    );
    expect(deleted.level.springs).toEqual([]);
    const restored = undoEditor(deleted);
    expect(restored.level.springs[0]?.direction).toBe("right");
    expect(redoEditor(restored).level.springs).toEqual([]);
  });
});
