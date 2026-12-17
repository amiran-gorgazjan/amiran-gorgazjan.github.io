import { describe, expect, it } from "vitest";

import {
  clickEditorEnemy,
  createLevelEditor,
  dragEditorEnemyRoute,
  dragEditorObject,
  dragEditorRouteVertex,
  endEditorStroke,
  redoEditor,
  selectEditorTool,
  toggleLevelEditor,
  undoEditor,
} from "@/editor";
import {
  findEnemyAt,
  findRouteVertexHit,
  listMapObjects,
} from "@/editor/objects";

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

function enemyEnabled() {
  return selectEditorTool(toggleLevelEditor(createLevelEditor(makeMap(), MAP_URL)), "enemy");
}

function cursorEnabled() {
  return toggleLevelEditor(createLevelEditor(makeMap(), MAP_URL));
}

describe("enemy placement", () => {
  it("places a 1-tile enemy with a default 2-tile patrol on empty space", () => {
    const placed = clickEditorEnemy(enemyEnabled(), 40, 8, false);

    expect(placed.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 56, y: 8 }] },
    ]);
    const objects = listMapObjects(placed.document);
    const enemy = objects.find((object) => object.type === "Enemy");
    expect(enemy).toMatchObject({ width: 16, height: 16, x: 32, y: 0 });
    const route = objects.find((object) => object.polyline !== null);
    expect(route).toMatchObject({ x: 40, y: 8 });
    expect(route?.polyline).toEqual([
      { x: 0, y: 0 },
      { x: 16, y: 0 },
    ]);
    expect(placed.dirty).toBe(true);
  });

  it("places only once per stroke so drags never spray enemies", () => {
    const first = clickEditorEnemy(enemyEnabled(), 40, 8, false);
    const second = clickEditorEnemy(first, 8, 56, false);
    expect(second).toBe(first);
    expect(second.level.enemies).toHaveLength(1);
  });

  it("places again after the stroke ends", () => {
    const first = endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
    const second = clickEditorEnemy(first, 8, 56, false);
    expect(second.level.enemies).toHaveLength(2);
  });

  it("does not place on top of another object", () => {
    // Spawn occupies (0,0,16,32), so (8,8) overlaps it.
    const base = enemyEnabled();
    const placed = clickEditorEnemy(base, 8, 8, false);
    expect(placed).toBe(base);
    expect(placed.level.enemies).toHaveLength(0);
  });

  it("undoes and redoes placement as one step", () => {
    const placed = endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
    expect(placed.level.enemies).toHaveLength(1);
    expect(undoEditor(placed).level.enemies).toEqual([]);
    expect(redoEditor(undoEditor(placed)).level.enemies).toHaveLength(1);
  });

  it("deletes an enemy and its route with right-click and undoes it", () => {
    const placed = endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
    const deleted = endEditorStroke(clickEditorEnemy(placed, 40, 8, true));
    expect(deleted.level.enemies).toEqual([]);
    expect(listMapObjects(deleted.document).some((object) => object.type === "Enemy")).toBe(false);

    const restored = undoEditor(deleted);
    expect(restored.level.enemies).toHaveLength(1);
    expect(redoEditor(restored).level.enemies).toEqual([]);
  });

  it("deletes via the route line as well", () => {
    const placed = endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
    // Midpoint of the default route (48,8) hits the polyline, not the enemy body.
    const deleted = endEditorStroke(clickEditorEnemy(placed, 48, 8, true));
    expect(deleted.level.enemies).toEqual([]);
  });

  it("does not delete other objects with the enemy tool", () => {
    const erased = endEditorStroke(clickEditorEnemy(enemyEnabled(), 8, 8, true));
    expect(erased.level.enemies).toEqual([]);
    expect(listMapObjects(erased.document).some((object) => object.id === 6)).toBe(true);
  });
});

describe("enemy route define (modifier drag)", () => {
  function placed() {
    return endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
  }

  it("extends the patrol from the enemy tile to the dragged tile", () => {
    const start = dragEditorEnemyRoute(placed(), 40, 8);
    expect(start.routeDrag).toMatchObject({ kind: "route", vertexIndex: 1 });
    const dragged = dragEditorEnemyRoute(start, 72, 8);
    expect(dragged.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 72, y: 8 }] },
    ]);
    const committed = endEditorStroke(dragged);
    expect(committed.routeDrag).toBeNull();
    expect(committed.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 72, y: 8 }] },
    ]);
  });

  it("does nothing when the press does not start on an enemy", () => {
    const base = placed();
    const next = dragEditorEnemyRoute(base, 8, 56);
    expect(next).toBe(base);
    expect(next.routeDrag).toBeNull();
  });

  it("keeps the route valid when the drag stays on the start tile", () => {
    const start = dragEditorEnemyRoute(placed(), 40, 8);
    // Pointer never leaves the enemy tile: preview falls back to one tile right.
    expect(start.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 56, y: 8 }] },
    ]);
    const same = dragEditorEnemyRoute(start, 44, 10);
    expect(same.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 56, y: 8 }] },
    ]);
  });

  it("commits the drag as a single undo step", () => {
    const dragged = endEditorStroke(
      dragEditorEnemyRoute(dragEditorEnemyRoute(placed(), 40, 8), 72, 24),
    );
    expect(dragged.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 72, y: 24 }] },
    ]);
    const undone = undoEditor(dragged);
    expect(undone.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 56, y: 8 }] },
    ]);
    expect(redoEditor(undone).level.enemies).toEqual(dragged.level.enemies);
  });

  it("snaps diagonal drags to tile centers", () => {
    const dragged = endEditorStroke(
      dragEditorEnemyRoute(dragEditorEnemyRoute(placed(), 40, 8), 70, 22),
    );
    expect(dragged.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 72, y: 24 }] },
    ]);
  });
});

describe("route tip dragging", () => {
  function placed() {
    return endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
  }

  it("finds tips as vertex hits linked to the enemy", () => {
    const objects = listMapObjects(placed().document);
    expect(findEnemyAt(objects, 40, 8)?.type).toBe("Enemy");
    expect(findRouteVertexHit(objects, 56, 8)).toMatchObject({
      vertexIndex: 1,
    });
    expect(findRouteVertexHit(objects, 56, 8)?.enemyId).not.toBeNull();
    expect(findRouteVertexHit(objects, 8, 40)).toBeNull();
  });

  it("moves the last tip without moving the enemy", () => {
    const grabbed = dragEditorRouteVertex(placed(), 56, 8);
    expect(grabbed.routeDrag).toMatchObject({ kind: "vertex", vertexIndex: 1 });
    // Grab alone does not move the tip (no jump on press).
    expect(grabbed.level.enemies).toEqual(placed().level.enemies);
    const moved = dragEditorRouteVertex(grabbed, 72, 8);
    expect(moved.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 72, y: 8 }] },
    ]);
    const enemy = listMapObjects(moved.document).find((object) => object.type === "Enemy");
    expect(enemy).toMatchObject({ x: 32, y: 0 });
  });

  it("moves the first tip and carries the enemy marker with it", () => {
    const grabbed = dragEditorRouteVertex(placed(), 40, 8);
    expect(grabbed.routeDrag).toMatchObject({ kind: "vertex", vertexIndex: 0 });
    const moved = dragEditorRouteVertex(grabbed, 24, 8);
    expect(moved.level.enemies).toEqual([
      { waypoints: [{ x: 24, y: 8 }, { x: 56, y: 8 }] },
    ]);
    const enemy = listMapObjects(moved.document).find((object) => object.type === "Enemy");
    expect(enemy).toMatchObject({ x: 16, y: 0 });
  });

  it("works from the cursor tool so tips stay editable while moving", () => {
    const enemyState = endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
    const cursor = selectEditorTool(enemyState, "cursor");
    const grabbed = dragEditorRouteVertex(cursor, 56, 8);
    expect(grabbed.routeDrag).not.toBeNull();
    const moved = endEditorStroke(dragEditorRouteVertex(grabbed, 72, 24));
    expect(moved.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 72, y: 24 }] },
    ]);
    const undone = undoEditor(moved);
    expect(undone.level.enemies).toEqual([
      { waypoints: [{ x: 40, y: 8 }, { x: 56, y: 8 }] },
    ]);
  });

  it("prefers tip drags over whole-object moves on the cursor tool", () => {
    const enemyState = endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
    const cursor = selectEditorTool(enemyState, "cursor");
    // The first tip sits at the enemy center, inside the enemy body. A press
    // there must start a vertex drag, not a whole-object move.
    const grabbed = dragEditorRouteVertex(cursor, 40, 8);
    expect(grabbed.routeDrag?.kind).toBe("vertex");
    expect(grabbed.objectDrag).toBeNull();
  });

  it("does not start a whole-object move while a tip drag is active", () => {
    const base = placed();
    const cursor = selectEditorTool(base, "cursor");
    const grabbed = dragEditorRouteVertex(cursor, 56, 8);
    expect(grabbed.routeDrag?.kind).toBe("vertex");
    // The cursor move helper must yield while routeDrag is set.
    expect(dragEditorObject(grabbed, 56, 8)).toBe(grabbed);
  });

  it("ignores drops that would collapse a 2-point route", () => {
    const grabbed = dragEditorRouteVertex(placed(), 56, 8);
    const collapsed = dragEditorRouteVertex(grabbed, 40, 8);
    expect(collapsed.level.enemies).toEqual(placed().level.enemies);
    expect(endEditorStroke(collapsed).level.enemies).toEqual(placed().level.enemies);
  });

  it("commits a tip drag as a single undo step", () => {
    const moved = endEditorStroke(
      dragEditorRouteVertex(dragEditorRouteVertex(placed(), 56, 8), 72, 8),
    );
    expect(undoEditor(moved).level.enemies).toEqual(placed().level.enemies);
    expect(redoEditor(undoEditor(moved)).level.enemies).toEqual(moved.level.enemies);
  });

  it("moves the whole patrol with the cursor tool", () => {
    const enemyState = endEditorStroke(clickEditorEnemy(enemyEnabled(), 40, 8, false));
    const cursor = selectEditorTool(enemyState, "cursor");
    // Grab the enemy body away from the tip radius (enemy spans 32–48x, tip at 40).
    // Use the corner (46,14) which is inside the body but outside the 10px tip radius.
    const grabbed = dragEditorObject(cursor, 46, 14);
    const moved = endEditorStroke(dragEditorObject(grabbed, 62, 14));
    expect(moved.level.enemies[0]?.waypoints).toEqual([
      { x: 56, y: 8 },
      { x: 72, y: 8 },
    ]);
  });

  it("cursor tool still misses on empty space", () => {
    const base = cursorEnabled();
    expect(base.routeDrag).toBeNull();
    expect(dragEditorRouteVertex(base, 8, 56)).toBe(base);
  });
});
