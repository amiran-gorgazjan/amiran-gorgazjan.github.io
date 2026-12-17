import { describe, expect, it } from "vitest";

import {
  createEmptyLevelMap,
  createLevelEditor,
  EMPTY_LEVEL_HEIGHT,
  EMPTY_LEVEL_TILE_SIZE,
  EMPTY_LEVEL_WIDTH,
  parseLevelEditorSaveBody,
  serializeEditorMap,
} from "@/editor";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import { GROUND_TILE_GID } from "@/levels/tiles";
import { DEFAULT_PLAYER_CONFIG } from "@/player";

describe("createEmptyLevelMap", () => {
  const mapUrl = "/assets/maps/chapter-1/level6.json";

  it("is a 30×20 Tiled map with a ground floor, spawn, and goal", () => {
    const document = createEmptyLevelMap();
    const level = createLevelFromTiled(document);
    const floorTop = (EMPTY_LEVEL_HEIGHT - 1) * EMPTY_LEVEL_TILE_SIZE;

    expect(level.tileLayer.width).toBe(EMPTY_LEVEL_WIDTH);
    expect(level.tileLayer.height).toBe(EMPTY_LEVEL_HEIGHT);
    expect(level.tileLayer.data).toHaveLength(
      EMPTY_LEVEL_WIDTH * EMPTY_LEVEL_HEIGHT,
    );
    expect(level.tileLayer.data.slice(-EMPTY_LEVEL_WIDTH).every((gid) => gid === GROUND_TILE_GID)).toBe(
      true,
    );
    expect(level.tileLayer.data.slice(0, -EMPTY_LEVEL_WIDTH).every((gid) => gid === 0)).toBe(
      true,
    );
    expect(level.spawn.y + DEFAULT_PLAYER_CONFIG.height).toBe(floorTop);
    expect(level.goal.y + level.goal.height).toBe(floorTop);
    expect(level.goal.x).toBeGreaterThan(level.spawn.x);
  });

  it("can be opened in the editor and saved with editor GIDs", () => {
    const editor = createLevelEditor(createEmptyLevelMap(), mapUrl);
    expect(
      parseLevelEditorSaveBody({
        mapUrl,
        json: serializeEditorMap(editor),
      }).ok,
    ).toBe(true);
  });
});
