import Phaser from "phaser";

import {
  isEnemyAware,
  type EnemyState,
} from "@/game/enemies";
import type { EnemyVision } from "@/game/enemyVision";
import { addInnerStrokedRectangle } from "@/scenes/innerStrokedShape";

const ENEMY_COLOR = 0xef4444;
const ENEMY_OUTLINE_COLOR = 0xffc4c4;
const ENEMY_ALERT_COLOR = 0xf59e0b;
const EYE_COLOR = 0xffffff;
const EYE_OUTLINE_COLOR = 0x1f2937;
const VISION_COLOR = 0x7dd3fc;
const VISION_ALPHA = 0.55;

export interface EnemyBodyView {
  setPosition(x: number, y: number): EnemyBodyView;
  setFillStyle(color: number): EnemyBodyView;
  destroy(): void;
}

export interface EnemyEyeView {
  setPosition(x: number, y: number): EnemyEyeView;
  destroy(): void;
}

export interface EnemyAlertView {
  setPosition(x: number, y: number): EnemyAlertView;
  setVisible(visible: boolean): EnemyAlertView;
  destroy(): void;
}

export interface EnemyVisionView {
  clear(): EnemyVisionView;
  fillStyle(color: number, alpha?: number): EnemyVisionView;
  beginPath(): EnemyVisionView;
  moveTo(x: number, y: number): EnemyVisionView;
  lineTo(x: number, y: number): EnemyVisionView;
  closePath(): EnemyVisionView;
  fillPath(): EnemyVisionView;
  destroy(): void;
}

export interface EnemyView {
  readonly body: EnemyBodyView;
  readonly eye: EnemyEyeView;
  readonly vision: EnemyVisionView;
  readonly alert: EnemyAlertView;
}

export function createEnemyViews(
  scene: Phaser.Scene,
  states: readonly EnemyState[],
  visions: readonly EnemyVision[],
): readonly EnemyView[] {
  const views = states.map((state): EnemyView => ({
    vision: scene.add
      .graphics()
      .setDepth(2)
      .setBlendMode(Phaser.BlendModes.SCREEN),
    body: addInnerStrokedRectangle(
      scene,
      state.bounds.x + state.bounds.width / 2,
      state.bounds.y + state.bounds.height / 2,
      state.bounds.width,
      state.bounds.height,
      ENEMY_COLOR,
      ENEMY_OUTLINE_COLOR,
    ).setDepth(4),
    eye: scene.add
      .circle(0, 0, 2, EYE_COLOR)
      .setStrokeStyle(1, EYE_OUTLINE_COLOR)
      .setDepth(5),
    alert: scene.add
      .text(0, 0, "!", {
        color: "#fde68a",
        fontFamily: "system-ui, sans-serif",
        fontSize: "12px",
        fontStyle: "bold",
      })
      .setOrigin(0.5, 1)
      .setDepth(6)
      .setVisible(false),
  }));

  syncEnemyViews(views, states, visions);
  return views;
}

export function enemyViewWorldObjects(
  views: readonly EnemyView[],
): readonly Phaser.GameObjects.GameObject[] {
  const objects: Phaser.GameObjects.GameObject[] = [];
  for (const view of views) {
    if ("container" in view.body) {
      objects.push(
        (view.body as { readonly container: Phaser.GameObjects.Container })
          .container,
      );
    }
    if (isPhaserGameObject(view.eye)) {
      objects.push(view.eye);
    }
    if (isPhaserGameObject(view.vision)) {
      objects.push(view.vision);
    }
    if (isPhaserGameObject(view.alert)) {
      objects.push(view.alert);
    }
  }
  return objects;
}

function isPhaserGameObject(
  value: object,
): value is Phaser.GameObjects.GameObject {
  return "type" in value && typeof value.type === "string";
}

export function destroyEnemyViews(views: readonly EnemyView[]): void {
  for (const view of views) {
    view.body.destroy();
    view.eye.destroy();
    view.vision.destroy();
    view.alert.destroy();
  }
}

export function syncEnemyViews(
  views: readonly EnemyView[],
  states: readonly EnemyState[],
  visions: readonly EnemyVision[],
): void {
  for (let index = 0; index < states.length; index += 1) {
    const view = views[index];
    const state = states[index];
    const vision = visions[index];
    if (view === undefined || state === undefined || vision === undefined) {
      continue;
    }

    view.body
      .setPosition(
        state.bounds.x + state.bounds.width / 2,
        state.bounds.y + state.bounds.height / 2,
      )
      .setFillStyle(isEnemyAware(state) ? ENEMY_ALERT_COLOR : ENEMY_COLOR);
    view.eye.setPosition(vision.eye.x, vision.eye.y);
    view.alert
      .setPosition(state.bounds.x + state.bounds.width / 2, state.bounds.y - 2)
      .setVisible(isEnemyAware(state));

    view.vision.clear();
    const firstPoint = vision.polygon[0];
    if (firstPoint === undefined || vision.polygon.length < 3) {
      continue;
    }
    view.vision
      .fillStyle(VISION_COLOR, VISION_ALPHA)
      .beginPath()
      .moveTo(firstPoint.x, firstPoint.y);
    for (let pointIndex = 1; pointIndex < vision.polygon.length; pointIndex += 1) {
      const point = vision.polygon[pointIndex];
      if (point !== undefined) {
        view.vision.lineTo(point.x, point.y);
      }
    }
    view.vision.closePath().fillPath();
  }
}
