import Phaser from "phaser";

import {
  GRASS_LEAN_SLICE_COUNT,
  grassLeanStripVertices,
  type FoliageKind,
  type GrassTuftState,
} from "@/game/grassLean";
import {
  FOREGROUND_TILE_DEPTH,
  tilesetFrameAt,
  type TilemapDisplay,
} from "@/levels";

const REST_LEAN_EPSILON = 0.001;

export interface GrassLeanView {
  readonly ropes: readonly Phaser.GameObjects.Rope[];
}

function isLeaning(state: GrassTuftState): boolean {
  return (
    Math.abs(state.lean) > REST_LEAN_EPSILON || state.recoverElapsed !== null
  );
}

function writeRopeVertices(
  rope: Phaser.GameObjects.Rope,
  width: number,
  height: number,
  lean: number,
  kind: FoliageKind,
): void {
  rope.vertices.set(grassLeanStripVertices(width, height, lean, kind));
  rope.dirty = false;
}

export function createGrassLeanView(
  scene: Phaser.Scene,
  display: TilemapDisplay,
  states: readonly GrassTuftState[],
  textureKey: string,
): GrassLeanView {
  const ropes = states.map((state) => {
    const { tuft } = state;
    const rope = scene.add
      .rope(
        tuft.bounds.x + tuft.bounds.width / 2,
        tuft.bounds.y + tuft.bounds.height / 2,
        textureKey,
        tilesetFrameAt(
          display.foregroundTiles,
          display.width,
          display.firstGid,
          tuft.tileX,
          tuft.tileY,
        ),
        undefined,
        false,
      )
      .setPoints(GRASS_LEAN_SLICE_COUNT)
      .setDepth(FOREGROUND_TILE_DEPTH)
      .setVisible(false);
    writeRopeVertices(
      rope,
      tuft.bounds.width,
      tuft.bounds.height,
      state.lean,
      tuft.kind,
    );
    return rope;
  });

  const view = { ropes };
  syncGrassLeanView(view, display, states);
  return view;
}

export function destroyGrassLeanView(view: GrassLeanView): void {
  for (const rope of view.ropes) {
    rope.destroy();
  }
}

export function syncGrassLeanView(
  view: GrassLeanView,
  display: TilemapDisplay,
  states: readonly GrassTuftState[],
): void {
  for (let index = 0; index < states.length; index += 1) {
    const state = states[index];
    const rope = view.ropes[index];
    if (state === undefined || rope === undefined) {
      continue;
    }

    const leaning = isLeaning(state);
    const tile = display.foregroundLayer.getTileAt(
      state.tuft.tileX,
      state.tuft.tileY,
    );
    if (tile !== null) {
      tile.visible = !leaning;
    }
    rope.setVisible(leaning);
    if (leaning) {
      writeRopeVertices(
        rope,
        state.tuft.bounds.width,
        state.tuft.bounds.height,
        state.lean,
        state.tuft.kind,
      );
    }
  }
}
