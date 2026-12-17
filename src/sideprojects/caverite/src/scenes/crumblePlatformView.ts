import Phaser from "phaser";

import {
  crumbleOutlineAlpha,
  crumbleTileVisual,
  type CrumblePlatformState,
} from "@/game/crumblePlatforms";
import { tilesetFrameAt, type TilemapDisplay } from "@/levels";

const CRUMBLE_GRAY_TINT = 0x9a9a9a;
const CRUMBLE_OUTLINE_COLOR = 0xe4ddd2;

export interface CrumblePlatformView {
  readonly tiles: readonly Phaser.GameObjects.Image[];
  readonly outlines: readonly Phaser.GameObjects.Rectangle[];
}

export function createCrumblePlatformViews(
  scene: Phaser.Scene,
  display: TilemapDisplay,
  states: readonly CrumblePlatformState[],
  textureKey: string,
): readonly CrumblePlatformView[] {
  const views = states.map((state) => {
    const tiles: Phaser.GameObjects.Image[] = [];
    const outlines: Phaser.GameObjects.Rectangle[] = [];

    for (const tile of state.platform.tiles) {
      const tileX = Math.round(tile.x / tile.width);
      const tileY = Math.round(tile.y / tile.height);
      const mapTile = display.layer.getTileAt(tileX, tileY);
      if (mapTile !== null) {
        mapTile.visible = false;
      }

      outlines.push(
        scene.add
          .rectangle(
            tile.x + tile.width / 2,
            tile.y + tile.height / 2,
            tile.width - 2,
            tile.height - 2,
          )
          .setStrokeStyle(1, CRUMBLE_OUTLINE_COLOR)
          .setAlpha(0),
      );
      tiles.push(
        scene.add.image(
          tile.x + tile.width / 2,
          tile.y + tile.height / 2,
          textureKey,
          tilesetFrameAt(
            display.visualTiles,
            display.width,
            display.firstGid,
            tileX,
            tileY,
          ),
        ),
      );
    }

    return { tiles, outlines };
  });

  syncCrumblePlatformViews(views, states);
  return views;
}

function shakeOffset(index: number, elapsed: number): { readonly x: number; readonly y: number } {
  const frame = Math.floor(elapsed * 60);
  return {
    x: ((frame * 17 + index * 13) % 3) - 1,
    y: ((frame * 11 + index * 19) % 3) - 1,
  };
}

export function destroyCrumblePlatformViews(
  views: readonly CrumblePlatformView[],
): void {
  for (const view of views) {
    for (const tile of view.tiles) {
      tile.destroy();
    }
    for (const outline of view.outlines) {
      outline.destroy();
    }
  }
}

export function syncCrumblePlatformViews(
  views: readonly CrumblePlatformView[],
  states: readonly CrumblePlatformState[],
): void {
  for (let platformIndex = 0; platformIndex < states.length; platformIndex += 1) {
    const state = states[platformIndex];
    const view = views[platformIndex];
    if (state === undefined || view === undefined) {
      continue;
    }

    const outlineAlpha = crumbleOutlineAlpha(state);
    for (let tileIndex = 0; tileIndex < state.platform.tiles.length; tileIndex += 1) {
      const tile = state.platform.tiles[tileIndex];
      const image = view.tiles[tileIndex];
      const outline = view.outlines[tileIndex];
      if (tile === undefined || image === undefined || outline === undefined) {
        continue;
      }

      const visual = crumbleTileVisual(state, tileIndex);
      const shake =
        state.phase === "shaking"
          ? shakeOffset(tileIndex, state.phaseElapsed)
          : { x: 0, y: 0 };
      image
        .setPosition(
          tile.x + tile.width / 2 + shake.x,
          tile.y + tile.height / 2 + shake.y + visual.offsetY,
        )
        .setVisible(visual.visible)
        .setAlpha(visual.alpha)
        .setScale(visual.scale);
      if (visual.gray) {
        image.setTint(CRUMBLE_GRAY_TINT);
      } else {
        image.clearTint();
      }
      outline.setAlpha(outlineAlpha);
    }
  }
}
