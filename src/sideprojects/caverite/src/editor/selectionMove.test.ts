import { describe, expect, it } from "vitest";

import {
  clearEditorSelection,
  createLevelEditor,
  dragEditorObject,
  dragEditorRouteVertex,
  dragEditorSelection,
  dragEditorSelectionMove,
  endEditorStroke,
  isWorldInEditorSelection,
  paintEditorWorld,
  redoEditor,
  selectEditorTool,
  toggleLevelEditor,
  undoEditor,
} from "@/editor";
import { listMapObjects } from "@/editor/objects";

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
  const ground = selectEditorTool(cursorEnabled(), "ground");
  const first = paintEditorWorld(ground, 1 * TILE + 8, 1 * TILE + 8, false);
  const second = paintEditorWorld(first, 2 * TILE + 8, 1 * TILE + 8, false);
  return selectEditorTool(endEditorStroke(second), "cursor");
}

function selectBox(state: ReturnType<typeof cursorEnabled>, left: number, top: number, right: number, bottom: number) {
  const pressed = dragEditorSelection(state, left, top, false);
  const boxed = dragEditorSelection(pressed, right, bottom, false);
  return endEditorStroke(boxed);
}

function tileAt(state: ReturnType<typeof cursorEnabled>, x: number, y: number): number {
  const { width, data } = state.level.tileLayer;
  return data[y * width + x] ?? 0;
}

function objectPos(state: ReturnType<typeof cursorEnabled>, id: number) {
  const object = listMapObjects(state.document).find((candidate) => candidate.id === id);
  if (object === undefined) {
    throw new Error(`missing object ${id}`);
  }
  return { x: object.x, y: object.y };
}

describe("cursor selection move", () => {
  it("starts a move when pressing on a selected tile", () => {
    const selected = selectBox(paintGroundCells(), 0, 0, 48, 48);
    expect(selected.selection.tiles).toHaveLength(2);
    // 24,24 sits inside tile (1,1).
    expect(isWorldInEditorSelection(selected, 24, 24)).toBe(true);
    const started = dragEditorSelectionMove(selected, 24, 24);
    expect(started.selectionMove).not.toBeNull();
    expect(started.selectionMove?.deltaTilesX).toBe(0);
  });

  it("ignores presses outside the selection", () => {
    const selected = selectBox(paintGroundCells(), 0, 0, 48, 48);
    expect(isWorldInEditorSelection(selected, 8, 56)).toBe(false);
    expect(dragEditorSelectionMove(selected, 8, 56)).toBe(selected);
  });

  it("moves tiles with grid snapping and cuts sources", () => {
    const selected = selectBox(paintGroundCells(), 0, 0, 48, 48);
    const gid1 = tileAt(selected, 1, 1);
    const gid2 = tileAt(selected, 2, 1);
    expect(gid1).not.toBe(0);
    expect(gid2).not.toBe(0);

    const started = dragEditorSelectionMove(selected, 24, 24);
    // Sub-tile drag stays put.
    const nudged = dragEditorSelectionMove(started, 24 + 7, 24);
    expect(nudged.selectionMove?.deltaTilesX).toBe(0);
    expect(tileAt(nudged, 1, 1)).toBe(gid1);

    // One tile right.
    const moved = dragEditorSelectionMove(started, 24 + TILE, 24);
    expect(moved.selection.tiles).toEqual([
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ]);
    expect(tileAt(moved, 1, 1)).toBe(0);
    expect(tileAt(moved, 2, 1)).toBe(gid1);
    expect(tileAt(moved, 3, 1)).toBe(gid2);

    const committed = endEditorStroke(moved);
    expect(committed.selectionMove).toBeNull();
    expect(committed.selection.tiles).toEqual([
      { x: 2, y: 1 },
      { x: 3, y: 1 },
    ]);
  });

  it("moves objects by the same snapped delta", () => {
    const base = cursorEnabled();
    const selected = selectBox(base, 0, 0, 24, 24);
    expect(selected.selection.objectIds).toContain(6);
    expect(selected.selection.objectIds).not.toContain(7);

    const started = dragEditorSelectionMove(selected, 20, 20);
    expect(started.selectionMove).not.toBeNull();
    const moved = dragEditorSelectionMove(started, 20 + TILE, 20);
    expect(objectPos(moved, 6)).toEqual({ x: 32, y: 16 });
    // Unselected goal stays put.
    expect(objectPos(moved, 7)).toEqual({ x: 32, y: 32 });

    const committed = endEditorStroke(moved);
    expect(objectPos(committed, 6)).toEqual({ x: 32, y: 16 });
  });

  it("moves tiles and objects together and undoes atomically", () => {
    const selected = selectBox(paintGroundCells(), 0, 0, 48, 48);
    expect(selected.selection.tiles).toHaveLength(2);
    expect(selected.selection.objectIds).toContain(6);
    const gid1 = tileAt(selected, 1, 1);
    const spawnBefore = objectPos(selected, 6);

    const started = dragEditorSelectionMove(selected, 24, 24);
    const moved = dragEditorSelectionMove(started, 24 + TILE, 24 + TILE);
    const committed = endEditorStroke(moved);
    expect(tileAt(committed, 2, 2)).toBe(gid1);
    expect(objectPos(committed, 6)).toEqual({
      x: spawnBefore.x + TILE,
      y: spawnBefore.y + TILE,
    });

    const undone = undoEditor(committed);
    expect(tileAt(undone, 1, 1)).toBe(gid1);
    expect(tileAt(undone, 2, 2)).toBe(0);
    expect(objectPos(undone, 6)).toEqual(spawnBefore);
    // Single undo clears the group highlight instead of leaving stale cells.
    expect(undone.selection).toEqual({ tiles: [], objectIds: [] });

    const redone = redoEditor(undone);
    expect(tileAt(redone, 2, 2)).toBe(gid1);
    expect(objectPos(redone, 6)).toEqual({
      x: spawnBefore.x + TILE,
      y: spawnBefore.y + TILE,
    });
  });

  it("expands bounds when moving out of bounds like painting", () => {
    const ground = selectEditorTool(cursorEnabled(), "ground");
    const painted = paintEditorWorld(ground, 0 * TILE + 8, 0 * TILE + 8, false);
    const base = selectEditorTool(endEditorStroke(painted), "cursor");
    const selected = selectBox(base, 0, 0, TILE, TILE);
    expect(selected.selection.tiles).toEqual([{ x: 0, y: 0 }]);
    const gid = tileAt(selected, 0, 0);
    expect(gid).not.toBe(0);

    const started = dragEditorSelectionMove(selected, 8, 8);
    const moved = dragEditorSelectionMove(started, 8 - TILE, 8);
    expect(moved.level.tileLayer.width).toBe(5);
    expect(moved.originDelta).toEqual({ x: 1, y: 0 });
    // Dest (-1,0) remapped with padLeft=1 lands at (0,0); source clears.
    expect(moved.selection.tiles).toEqual([{ x: 0, y: 0 }]);
    expect(tileAt(moved, 0, 0)).toBe(gid);
    expect(tileAt(moved, 1, 0)).toBe(0);

    const committed = endEditorStroke(moved);
    expect(committed.level.tileLayer.width).toBe(5);
    const undone = undoEditor(committed);
    expect(undone.level.tileLayer.width).toBe(4);
    expect(tileAt(undone, 0, 0)).toBe(gid);
  });

  it("yields to marquees/routes/objects while moving and clears miss on grab", () => {
    const selected = selectBox(paintGroundCells(), 0, 0, 48, 48);
    const moving = dragEditorSelectionMove(selected, 24, 24);
    expect(moving.selectionMove).not.toBeNull();
    expect(dragEditorSelection(moving, 0, 0, false)).toBe(moving);
    expect(dragEditorObject(moving, 24, 24)).toBe(moving);
    expect(dragEditorRouteVertex(moving, 24, 24)).toBe(moving);

    const missed = dragEditorObject(cursorEnabled(), 8, 8);
    expect(missed.objectDrag).toEqual({ kind: "miss" });
    const boxed = selectBox(cursorEnabled(), 0, 0, 24, 24);
    const withMiss = { ...boxed, objectDrag: missed.objectDrag };
    const grabbed = dragEditorSelectionMove(withMiss, 20, 20);
    expect(grabbed.objectDrag).toBeNull();
    expect(grabbed.selectionMove).not.toBeNull();
  });

  it("clears a pending move when clearing the selection", () => {
    const selected = selectBox(paintGroundCells(), 0, 0, 48, 48);
    const moving = dragEditorSelectionMove(selected, 24, 24);
    expect(clearEditorSelection(moving).selectionMove).toBeNull();
  });

  it("carries linked enemy routes together", () => {
    const enemySource = makeMap(new Array(16).fill(0), [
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
    const base = cursorEnabled(enemySource);
    // Box around the enemy body also grazes the route start.
    const selected = selectBox(base, 0, 0, 16, 16);
    expect(selected.selection.objectIds).toContain(11);
    const started = dragEditorSelectionMove(selected, 8, 8);
    expect(started.selectionMove).not.toBeNull();
    // Linked route joins the move even if the marquee missed part of it.
    expect(started.selection.objectIds).toContain(12);
    const moved = dragEditorSelectionMove(started, 8 + TILE, 8);
    expect(objectPos(moved, 11)).toEqual({ x: TILE, y: 0 });
    expect(objectPos(moved, 12)).toEqual({ x: 8 + TILE, y: 8 });
    const committed = endEditorStroke(moved);
    const undone = undoEditor(committed);
    expect(objectPos(undone, 11)).toEqual({ x: 0, y: 0 });
    expect(objectPos(undone, 12)).toEqual({ x: 8, y: 8 });
  });
});
