import { describe, expect, it } from "vitest";

import {
  clearEditorSelection,
  createLevelEditor,
  dragEditorObject,
  dragEditorRouteVertex,
  dragEditorSelection,
  endEditorStroke,
  paintEditorWorld,
  selectEditorTool,
  selectionDragBounds,
  toggleLevelEditor,
} from "@/editor";
import { findMapObjectsInRect, listMapObjects } from "@/editor/objects";

const MAP_URL = "/assets/maps/chapter-0/level1.json";
const TILE = 16;

function makeMap(
  data: readonly number[] = new Array(16).fill(0),
  extraObjects: readonly Record<string, unknown>[] = [],
): unknown {
  return {
    compressionlevel: -1,
    height: 4,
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
    width: 4,
    layers: [
      {
        data: [...data],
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

function cursorEnabled(source: unknown = makeMap()) {
  return toggleLevelEditor(createLevelEditor(source, MAP_URL));
}

function paintGroundCells() {
  // Paint (1,1) and (2,1) with ground so the marquee has tiles to find.
  const ground = selectEditorTool(cursorEnabled(), "ground");
  const first = paintEditorWorld(ground, 1 * TILE + 8, 1 * TILE + 8, false);
  const second = paintEditorWorld(first, 2 * TILE + 8, 1 * TILE + 8, false);
  return selectEditorTool(endEditorStroke(second), "cursor");
}

function enemyMap() {
  return makeMap(new Array(16).fill(0), [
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
        { x: 32, y: 0 },
      ],
      rotation: 0,
      type: "",
      visible: true,
      width: 0,
      x: 8,
      y: 8,
    },
  ]);
}

describe("cursor marquee selection", () => {
  it("starts empty with no active drag", () => {
    const editor = cursorEnabled();
    expect(editor.selection).toEqual({ tiles: [], objectIds: [] });
    expect(editor.selectionDrag).toBeNull();
    expect(selectionDragBounds(editor)).toBeNull();
  });

  it("selects non-empty tiles inside the box and ignores empty cells", () => {
    const base = paintGroundCells();
    // Cover columns 0-2, rows 0-2: hits both painted cells plus spawn/goal.
    const pressed = dragEditorSelection(base, 0, 0, false);
    const boxed = dragEditorSelection(pressed, 3 * TILE, 3 * TILE, false);
    expect(boxed.selection.tiles).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);
    expect(boxed.selectionDrag).toMatchObject({ startX: 0, startY: 0 });
    expect(selectionDragBounds(boxed)).toEqual({ left: 0, top: 0, right: 48, bottom: 48 });
  });

  it("selects objects whose bounds fall within the box", () => {
    const base = cursorEnabled();
    // Spawn spans (16,16,16,32); this box clips spawn but misses goal at (32,32).
    const pressed = dragEditorSelection(base, 0, 0, false);
    const boxed = dragEditorSelection(pressed, 24, 24, false);
    expect(boxed.selection.objectIds).toContain(6);
    expect(boxed.selection.objectIds).not.toContain(7);
  });

  it("selects enemy move lines even when the enemy body is outside", () => {
    const base = cursorEnabled(enemyMap());
    // Route runs (8,8)-(40,8); enemy body is (0,0,16,16). Box (20,0)-(48,16)
    // grazes the line while missing both bodies and the default objects.
    const pressed = dragEditorSelection(base, 20, 0, false);
    const boxed = dragEditorSelection(pressed, 48, 16, false);
    expect(boxed.selection.objectIds).toContain(12);
    expect(boxed.selection.objectIds).not.toContain(11);
  });

  it("finds route segments that only cross the box without endpoints inside", () => {
    const objects = listMapObjects(cursorEnabled(enemyMap()).document);
    // Vertical slice through the middle of the (8,8)-(40,8) line.
    expect(findMapObjectsInRect(objects, 20, 0, 24, 16)).toContain(12);
    expect(findMapObjectsInRect(objects, 48, 48, 60, 60)).not.toContain(12);
  });

  it("replaces the selection on a plain drag and clears on an empty click", () => {
    const base = paintGroundCells();
    const first = endEditorStroke(dragEditorSelection(dragEditorSelection(base, 0, 0, false), 48, 48, false));
    expect(first.selection.tiles).toHaveLength(2);

    // Plain drag over empty corner replaces with nothing.
    const cleared = dragEditorSelection(first, 0, 48, false);
    expect(cleared.selection).toEqual({ tiles: [], objectIds: [] });

    // Committing keeps the cleared selection but drops the drag.
    const committed = endEditorStroke(dragEditorSelection(cleared, 4, 52, false));
    expect(committed.selection).toEqual({ tiles: [], objectIds: [] });
    expect(committed.selectionDrag).toBeNull();
  });

  it("adds to the previous selection on Shift+drag and shrinks back to base", () => {
    const base = paintGroundCells();
    const first = endEditorStroke(dragEditorSelection(dragEditorSelection(base, 0, 0, false), 32, 32, false));
    expect(first.selection.tiles).toEqual([{ x: 1, y: 1 }]);

    // Additive drag covering (2,1) unions with the base.
    const pressed = dragEditorSelection(first, 32, 0, true);
    const expanded = dragEditorSelection(pressed, 48, 48, true);
    expect(expanded.selection.tiles).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
    ]);

    // Shrinking the same additive drag drops only the fresh cell.
    const shrunk = dragEditorSelection(expanded, 33, 1, true);
    expect(shrunk.selection.tiles).toEqual([{ x: 1, y: 1 }]);
    expect(endEditorStroke(shrunk).selection.tiles).toEqual([{ x: 1, y: 1 }]);
  });

  it("keeps the base selection when a Shift press has no area yet", () => {
    const base = paintGroundCells();
    const first = endEditorStroke(dragEditorSelection(dragEditorSelection(base, 0, 0, false), 32, 32, false));
    const pressed = dragEditorSelection(first, 0, 48, true);
    expect(pressed.selection).toEqual(first.selection);
  });

  it("shrinking a plain drag drops deselected cells", () => {
    const base = paintGroundCells();
    const pressed = dragEditorSelection(base, 0, 0, false);
    const expanded = dragEditorSelection(pressed, 48, 48, false);
    expect(expanded.selection.tiles).toHaveLength(2);
    const shrunk = dragEditorSelection(expanded, 32, 32, false);
    expect(shrunk.selection.tiles).toEqual([{ x: 1, y: 1 }]);
  });

  it("yields to active object and route drags, and blocks them while marqueeing", () => {
    const base = cursorEnabled();
    // Grab spawn at (28,28) to start an object move.
    const grabbed = dragEditorObject(base, 28, 28);
    expect(grabbed.objectDrag?.kind).toBe("move");
    expect(dragEditorSelection(grabbed, 48, 48, false)).toBe(grabbed);

    // Marquee first, then object/vertex helpers must yield.
    const marquee = dragEditorSelection(base, 0, 0, false);
    expect(dragEditorObject(marquee, 28, 28)).toBe(marquee);
    expect(dragEditorRouteVertex(marquee, 28, 28)).toBe(marquee);
  });

  it("clears a transient object miss when starting a marquee", () => {
    const base = cursorEnabled();
    const missed = dragEditorObject(base, 8, 8);
    expect(missed.objectDrag).toEqual({ kind: "miss" });
    const marquee = dragEditorSelection(missed, 8, 8, false);
    expect(marquee.objectDrag).toBeNull();
    expect(marquee.selectionDrag).not.toBeNull();
  });

  it("keeps the selection on stroke end and clears it on demand", () => {
    const base = paintGroundCells();
    const boxed = dragEditorSelection(dragEditorSelection(base, 0, 0, false), 48, 48, false);
    const committed = endEditorStroke(boxed);
    expect(committed.selectionDrag).toBeNull();
    expect(committed.selection.tiles).toHaveLength(2);
    expect(clearEditorSelection(committed).selection).toEqual({ tiles: [], objectIds: [] });
    const empty = cursorEnabled();
    expect(clearEditorSelection(empty)).toBe(empty);
  });

  it("ignores selection outside cursor tool or edit mode", () => {
    const ground = selectEditorTool(cursorEnabled(), "ground");
    expect(dragEditorSelection(ground, 0, 0, false)).toBe(ground);
    const disabled = createLevelEditor(makeMap(), MAP_URL);
    expect(dragEditorSelection(disabled, 0, 0, false)).toBe(disabled);
  });
});
