import Phaser from "phaser";

import {
  manholeSpinAngle,
  type ManholeCoverState,
} from "@/game/manholeCovers";

const LID_DARK = 0x2b3242;
const LID_MID = 0x4b5568;
const LID_LIGHT = 0x9aa6bd;
const LID_EDGE = 0x141922;
const RIVET = 0xc7d0e0;

export interface ManholeCoverView {
  readonly container: Phaser.GameObjects.Container;
  readonly graphics: Phaser.GameObjects.Graphics;
}

export function createManholeCoverViews(
  scene: Phaser.Scene,
  states: readonly ManholeCoverState[],
): readonly ManholeCoverView[] {
  const views = states.map((state) => {
    const graphics = scene.add.graphics();
    const container = scene.add.container(
      state.definition.x + state.definition.width / 2,
      state.definition.y + state.definition.height / 2,
      [graphics],
    );
    return { container, graphics };
  });
  syncManholeCoverViews(views, states);
  return views;
}

export function destroyManholeCoverViews(views: readonly ManholeCoverView[]): void {
  for (const view of views) {
    view.container.destroy();
  }
}

function drawLid(
  graphics: Phaser.GameObjects.Graphics,
  width: number,
  height: number,
): void {
  const left = -width / 2;
  const top = -height / 2;
  // Rim + face, drawn around the container origin so rotation spins in place.
  graphics.fillStyle(LID_EDGE, 1);
  graphics.fillRoundedRect(left - 1, top - 1, width + 2, height + 2, 3);
  graphics.fillStyle(LID_MID, 1);
  graphics.fillRoundedRect(left, top, width, height, 3);
  graphics.fillStyle(LID_DARK, 1);
  graphics.fillRoundedRect(left + 2, top + 2, width - 4, Math.max(1, height - 4), 2);
  graphics.lineStyle(1, LID_LIGHT, 0.9);
  graphics.lineBetween(left + 4, top + 1.5, left + width - 4, top + 1.5);
  // Rivets + center slot read as a lid even mid-spin.
  graphics.fillStyle(RIVET, 1);
  graphics.fillCircle(left + 4, 0, 1.4);
  graphics.fillCircle(left + width - 4, 0, 1.4);
  graphics.fillStyle(LID_LIGHT, 1);
  graphics.fillRect(-5, -1, 10, 2);
}

export function syncManholeCoverViews(
  views: readonly ManholeCoverView[],
  states: readonly ManholeCoverState[],
): void {
  for (let index = 0; index < states.length; index += 1) {
    const state = states[index];
    const view = views[index];
    if (state === undefined || view === undefined) {
      continue;
    }
    const { width, height } = state.definition;
    view.container.setPosition(
      state.definition.x + width / 2,
      state.definition.y + height / 2,
    );
    view.container.setRotation(manholeSpinAngle(state));
    view.graphics.clear();
    drawLid(view.graphics, width, height);
  }
}
