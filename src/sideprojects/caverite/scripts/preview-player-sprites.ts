/**
 * Renders the player sprite sheet at a larger scale with frame borders and the
 * player hitbox drawn on top, so poses can be checked against the collision
 * box. Writes to the OS temp directory (or the path given as the first
 * argument) and prints where it landed.
 *
 * Usage: tsx scripts/preview-player-sprites.ts [outputPath] [scale] [key...]
 */

import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";

import { renderPlayerSpriteSheet } from "../vite-plugins/generatePlayerSprites.ts";
import { encodePng } from "../vite-plugins/png.ts";
import {
  FRAME_ANCHOR,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  PLAYER_ANIMATIONS,
} from "../vite-plugins/playerSpritePoses.ts";
import {
  createCanvas,
  plot,
  type PixelCanvas,
  type Rgba,
} from "../vite-plugins/playerSpriteRig.ts";

const outputPath = process.argv[2] ?? join(tmpdir(), "player-sprites-preview.png");
const scale = Number(process.argv[3] ?? 6);
const requestedKeys = process.argv.slice(4);
const animations = PLAYER_ANIMATIONS.filter(
  (animation) =>
    requestedKeys.length === 0 || requestedKeys.includes(animation.key),
);

const HITBOX_WIDTH = 14;
const STANDING_HEIGHT = 22;
const COMPACT_HEIGHT = 14;
const COMPACT_ANIMATIONS = new Set(["roll", "crouchIdle", "crouchWalk"]);
const FRAME_BORDER: Rgba = [90, 96, 120, 255];
const HITBOX_COLOR: Rgba = [255, 64, 200, 255];

const sheet = renderPlayerSpriteSheet();
const columns = Math.max(...animations.map((animation) => animation.poses.length));
const preview = createCanvas(
  columns * FRAME_WIDTH * scale,
  animations.length * FRAME_HEIGHT * scale,
);

function backdrop(): void {
  for (let y = 0; y < preview.height; y += 1) {
    for (let x = 0; x < preview.width; x += 1) {
      const checker = (Math.floor(x / scale / 2) + Math.floor(y / scale / 2)) % 2;
      plot(preview, x, y, checker === 0 ? [24, 26, 34, 255] : [34, 37, 48, 255]);
    }
  }
}

function scaleFrame(
  source: PixelCanvas,
  sourceX: number,
  sourceY: number,
  targetX: number,
  targetY: number,
): void {
  for (let row = 0; row < FRAME_HEIGHT; row += 1) {
    for (let column = 0; column < FRAME_WIDTH; column += 1) {
      const offset = ((sourceY + row) * source.width + sourceX + column) * 4;
      if ((source.data[offset + 3] ?? 0) === 0) {
        continue;
      }
      const color: Rgba = [
        source.data[offset] ?? 0,
        source.data[offset + 1] ?? 0,
        source.data[offset + 2] ?? 0,
        255,
      ];
      for (let dy = 0; dy < scale; dy += 1) {
        for (let dx = 0; dx < scale; dx += 1) {
          plot(
            preview,
            targetX + column * scale + dx,
            targetY + row * scale + dy,
            color,
          );
        }
      }
    }
  }
}

function strokeRect(
  x: number,
  y: number,
  width: number,
  height: number,
  color: Rgba,
): void {
  for (let column = 0; column < width; column += 1) {
    plot(preview, x + column, y, color);
    plot(preview, x + column, y + height - 1, color);
  }
  for (let row = 0; row < height; row += 1) {
    plot(preview, x, y + row, color);
    plot(preview, x + width - 1, y + row, color);
  }
}

backdrop();

animations.forEach((animation, row) => {
  const sheetRow = PLAYER_ANIMATIONS.indexOf(animation);
  const hitboxHeight = COMPACT_ANIMATIONS.has(animation.key)
    ? COMPACT_HEIGHT
    : STANDING_HEIGHT;
  animation.poses.forEach((_pose, column) => {
    const targetX = column * FRAME_WIDTH * scale;
    const targetY = row * FRAME_HEIGHT * scale;
    scaleFrame(
      sheet.canvas,
      column * FRAME_WIDTH,
      sheetRow * FRAME_HEIGHT,
      targetX,
      targetY,
    );
    strokeRect(
      targetX,
      targetY,
      FRAME_WIDTH * scale,
      FRAME_HEIGHT * scale,
      FRAME_BORDER,
    );
    strokeRect(
      targetX + (FRAME_ANCHOR.x - HITBOX_WIDTH / 2) * scale,
      targetY + (FRAME_ANCHOR.y - hitboxHeight) * scale,
      HITBOX_WIDTH * scale,
      hitboxHeight * scale,
      HITBOX_COLOR,
    );
  });
});

await writeFile(outputPath, encodePng(preview));
process.stdout.write(`${outputPath}\n`);
