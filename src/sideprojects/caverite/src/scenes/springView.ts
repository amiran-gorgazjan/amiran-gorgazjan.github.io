import Phaser from "phaser";

import { springSquash, type SpringState } from "@/game/springs";

const WOOD_DARK = 0x6b4a2e;
const WOOD_LIGHT = 0xc89a5e;
const WOOD_EDGE = 0x2a1f14;
const WOOD_GRAIN = 0x8a6238;
const COIL_LIGHT = 0xd7dde6;
const COIL_DARK = 0x6b7280;
const PAD_THICKNESS = 4;
const COIL_COUNT = 3;

export interface SpringView {
  readonly graphics: Phaser.GameObjects.Graphics;
}

export function createSpringViews(
  scene: Phaser.Scene,
  states: readonly SpringState[],
): readonly SpringView[] {
  const views = states.map(() => ({
    graphics: scene.add.graphics(),
  }));
  syncSpringViews(views, states);
  return views;
}

export function destroySpringViews(views: readonly SpringView[]): void {
  for (const view of views) {
    view.graphics.destroy();
  }
}

function drawWoodenPad(
  graphics: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  width: number,
  height: number,
  horizontal: boolean,
): void {
  graphics.fillStyle(WOOD_EDGE, 1);
  graphics.fillRect(x - 1, y - 1, width + 2, height + 2);
  graphics.fillStyle(WOOD_LIGHT, 1);
  graphics.fillRect(x, y, width, height);
  graphics.fillStyle(WOOD_DARK, 1);
  if (horizontal) {
    graphics.fillRect(x, y + height - 1, width, 1);
    graphics.lineStyle(1, WOOD_GRAIN, 0.9);
    graphics.lineBetween(x + 3, y + 1, x + width - 3, y + 1);
  } else {
    graphics.fillRect(x + width - 1, y, 1, height);
    graphics.lineStyle(1, WOOD_GRAIN, 0.9);
    graphics.lineBetween(x + 1, y + 3, x + 1, y + height - 3);
  }
}

function drawCoil(
  graphics: Phaser.GameObjects.Graphics,
  fromX: number,
  fromY: number,
  toX: number,
  toY: number,
  horizontal: boolean,
): void {
  const segments = 6;
  const spread = horizontal ? 3 : 3;
  const points: { x: number; y: number }[] = [];
  for (let index = 0; index <= segments; index += 1) {
    const t = index / segments;
    const offset = index === 0 || index === segments ? 0 : index % 2 === 0 ? -spread : spread;
    points.push({
      x: fromX + (toX - fromX) * t + (horizontal ? 0 : offset),
      y: fromY + (toY - fromY) * t + (horizontal ? offset : 0),
    });
  }
  graphics.lineStyle(3, COIL_DARK, 1);
  graphics.strokePoints(points, false);
  graphics.lineStyle(1, COIL_LIGHT, 1);
  graphics.strokePoints(points, false);
}

function drawUpSpring(
  graphics: Phaser.GameObjects.Graphics,
  state: SpringState,
  squash: number,
): void {
  const { x, y, width, height } = state.definition;
  const compression = squash * Math.max(2, height - PAD_THICKNESS * 2);
  const baseY = y + height - PAD_THICKNESS;
  const padY = y + compression * 0.85;

  drawWoodenPad(graphics, x, baseY, width, PAD_THICKNESS, true);
  drawWoodenPad(graphics, x, padY, width, PAD_THICKNESS, true);

  const coilTop = padY + PAD_THICKNESS;
  const coilBottom = baseY;
  if (coilBottom - coilTop >= 1) {
    for (let index = 0; index < COIL_COUNT; index += 1) {
      const coilX = x + (width * (index + 1)) / (COIL_COUNT + 1);
      drawCoil(graphics, coilX, coilTop, coilX, coilBottom, true);
    }
  }
}

function drawSideSpring(
  graphics: Phaser.GameObjects.Graphics,
  state: SpringState,
  squash: number,
  facingLeft: boolean,
): void {
  const { x, y, width, height } = state.definition;
  const compression = squash * Math.max(2, width - PAD_THICKNESS * 2);
  const baseX = facingLeft ? x + width - PAD_THICKNESS : x;
  const padX = facingLeft ? x + compression * 0.85 : x + width - PAD_THICKNESS - compression * 0.85;

  drawWoodenPad(graphics, baseX, y, PAD_THICKNESS, height, false);
  drawWoodenPad(graphics, padX, y, PAD_THICKNESS, height, false);

  const coilInner = facingLeft ? padX + PAD_THICKNESS : baseX + PAD_THICKNESS;
  const coilOuter = facingLeft ? baseX : padX;
  if (coilOuter - coilInner >= 1) {
    for (let index = 0; index < COIL_COUNT; index += 1) {
      const coilY = y + (height * (index + 1)) / (COIL_COUNT + 1);
      drawCoil(graphics, coilInner, coilY, coilOuter, coilY, false);
    }
  }
}

export function syncSpringViews(
  views: readonly SpringView[],
  states: readonly SpringState[],
): void {
  for (let index = 0; index < states.length; index += 1) {
    const state = states[index];
    const view = views[index];
    if (state === undefined || view === undefined) {
      continue;
    }
    const graphics = view.graphics;
    graphics.clear();
    const squash = springSquash(state);
    if (state.definition.direction === "left") {
      drawSideSpring(graphics, state, squash, true);
    } else if (state.definition.direction === "right") {
      drawSideSpring(graphics, state, squash, false);
    } else {
      drawUpSpring(graphics, state, squash);
    }
  }
}
