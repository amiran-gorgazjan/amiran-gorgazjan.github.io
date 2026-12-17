import type Phaser from "phaser";

import type { FacingDirection } from "@/player/player";

/** White sclera with a dark pupil; drawn in hitbox-centre local space. */
const SCLERA_COLOR = 0xffffff;
const PUPIL_COLOR = 0x1a1220;
const OUTLINE_COLOR = 0x120d1a;
const SCLERA_RADIUS = 3.2;
const PUPIL_RADIUS = 1.35;
const EYE_SEPARATION = 3.6;
const EYE_Y = -1.2;
const PUPIL_LOOK = 1.1;

export interface PlayerLeavesEyesView {
  readonly graphics: Phaser.GameObjects.Graphics;
}

export function createPlayerLeavesEyesView(
  scene: Phaser.Scene,
): PlayerLeavesEyesView {
  return { graphics: scene.add.graphics().setVisible(false) };
}

/**
 * Two cartoon eyes at the hitbox centre. Hidden unless the player is in leaves.
 * Pupils glance along facing so the pair still reads as a character.
 */
export function syncPlayerLeavesEyesView(
  view: PlayerLeavesEyesView,
  inLeaves: boolean,
  facing: FacingDirection,
): void {
  const { graphics } = view;
  if (!inLeaves) {
    graphics.clear();
    graphics.setVisible(false);
    return;
  }
  graphics.setVisible(true);
  graphics.clear();
  const pupilX = facing * PUPIL_LOOK;
  drawEye(graphics, -EYE_SEPARATION, EYE_Y, pupilX);
  drawEye(graphics, EYE_SEPARATION, EYE_Y, pupilX);
}

function drawEye(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  pupilOffsetX: number,
): void {
  graphics.lineStyle(1, OUTLINE_COLOR, 1);
  graphics.fillStyle(SCLERA_COLOR, 1);
  graphics.fillCircle(x, y, SCLERA_RADIUS);
  graphics.strokeCircle(x, y, SCLERA_RADIUS);
  graphics.fillStyle(PUPIL_COLOR, 1);
  graphics.fillCircle(x + pupilOffsetX, y, PUPIL_RADIUS);
}
