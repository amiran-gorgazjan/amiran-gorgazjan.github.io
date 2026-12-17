/**
 * Previews the verlet squirrel tail across idle curl-up, run -> stop, falling,
 * and crouching, composited the way the runtime does: tail (no outline) +
 * outline-stripped body, then a single outline pass so the two melt into one
 * silhouette.
 *
 * Usage: tsx scripts/preview-tail.ts [outputPath] [scale]
 */
import { tmpdir } from "node:os";
import { join } from "node:path";
import { writeFile } from "node:fs/promises";

import {
  TAIL_CROUCH_ANCHOR,
  TAIL_STANDING_ANCHOR,
  createTailState,
  updateTailState,
  type TailAabb,
  type TailAnchor,
  type TailState,
} from "../src/player/tail.ts";
import {
  PLAYER_COMPOSITE_GEOMETRY,
  PLAYER_COMPOSITE_HEIGHT,
  PLAYER_COMPOSITE_PAD_LEFT,
  PLAYER_COMPOSITE_PAD_TOP,
  PLAYER_COMPOSITE_WIDTH,
  renderTailInto,
} from "../src/player/tailRender.ts";
import {
  FRAME_ANCHOR,
  FRAME_HEIGHT,
  FRAME_WIDTH,
  PLAYER_ANIMATIONS,
} from "../vite-plugins/playerSpritePoses.ts";
import {
  PALETTE,
  addOutline,
  createCanvas,
  plot,
  renderPose,
  type PixelCanvas,
  type Rgba,
} from "../vite-plugins/playerSpriteRig.ts";
import { encodePng } from "../vite-plugins/png.ts";
import type { Pose } from "../vite-plugins/playerSpriteRig.ts";

const outputPath = process.argv[2] ?? join(tmpdir(), "tail-preview.png");
const scale = Number(process.argv[3] ?? 6);

const HITBOX_WIDTH = 14;
const FRAME_BORDER: Rgba = [90, 96, 120, 255];
const HITBOX_COLOR: Rgba = [255, 64, 200, 255];
const RUN_FRAME: Rgba = [110, 231, 183, 255];
const DT = 1 / 60;

function poseOf(key: string, index: number): Pose {
  const pose = PLAYER_ANIMATIONS.find((a) => a.key === key)?.poses[index];
  if (pose === undefined) {
    throw new Error(`pose ${key}[${index}] not found`);
  }
  return pose;
}

interface ScenarioFrame {
  readonly sample: TailState;
  readonly pose: Pose;
  readonly hitboxHeight: number;
  readonly border: Rgba;
}

function simulate(
  steps: number,
  velocityX: number,
  velocityY: number,
  anchor: TailAnchor,
  grounded: boolean,
  start: TailState,
  crouched = false,
  solids: readonly TailAabb[] = [],
  facing: 1 | -1 = 1,
): TailState {
  let state = start;
  for (let i = 0; i < steps; i += 1) {
    state = updateTailState(
      state,
      DT,
      { velocityX, velocityY, facing, anchor, grounded, crouched, solids },
    );
  }
  return state;
}

const rows: ScenarioFrame[][] = [];

// Row 1: idle curl-up from the reset pose over the idle body.
{
  const idle = poseOf("idle", 0);
  const frames: ScenarioFrame[] = [];
  let state = createTailState();
  for (let i = 0; i < 8; i += 1) {
    state = simulate(15, 0, 0, TAIL_STANDING_ANCHOR, true, state);
    frames.push({ sample: state, pose: idle, hitboxHeight: 22, border: FRAME_BORDER });
  }
  rows.push(frames);
}

// Row 2: settled run (green) -> sudden stop over the idle body.
{
  const idle = poseOf("idle", 0);
  const frames: ScenarioFrame[] = [];
  let state = simulate(120, 135, 0, TAIL_STANDING_ANCHOR, true, createTailState());
  for (let i = 0; i < 4; i += 1) {
    state = simulate(1, 135, 0, TAIL_STANDING_ANCHOR, true, state);
    frames.push({ sample: state, pose: idle, hitboxHeight: 22, border: RUN_FRAME });
  }
  for (let i = 0; i < 24; i += 1) {
    state = simulate(1, 0, 0, TAIL_STANDING_ANCHOR, true, state);
    if (i % 3 === 0) {
      frames.push({ sample: state, pose: idle, hitboxHeight: 22, border: FRAME_BORDER });
    }
  }
  rows.push(frames);
}

// Row 3: terminal fall over the falling body.
{
  const fall = poseOf("jump", 11);
  const frames: ScenarioFrame[] = [];
  let state = createTailState();
  for (let i = 0; i < 6; i += 1) {
    state = simulate(10, 0, 240, TAIL_STANDING_ANCHOR, false, state);
    frames.push({ sample: state, pose: fall, hitboxHeight: 22, border: FRAME_BORDER });
  }
  rows.push(frames);
}

// Row 4: fast rise over the jumping body. Rising streams the tail straight
// down past the old 40×34 frame edge; this row guards the bottom padding.
{
  const rise = poseOf("jump", 1);
  const frames: ScenarioFrame[] = [];
  let state = createTailState();
  for (let i = 0; i < 6; i += 1) {
    state = simulate(10, 0, -240, TAIL_STANDING_ANCHOR, false, state);
    frames.push({ sample: state, pose: rise, hitboxHeight: 22, border: FRAME_BORDER });
  }
  rows.push(frames);
}

// Row 5: crouch idle over the crouched body.
{
  const crouch = poseOf("crouchIdle", 0);
  const frames: ScenarioFrame[] = [];
  let state = createTailState(1, TAIL_CROUCH_ANCHOR);
  for (let i = 0; i < 6; i += 1) {
    state = simulate(15, 0, 0, TAIL_CROUCH_ANCHOR, true, state, true);
    frames.push({ sample: state, pose: crouch, hitboxHeight: 14, border: FRAME_BORDER });
  }
  rows.push(frames);
}

// Row 6: idle with a wall directly behind the back. The rest curl would reach
// x ≈ -10.4, so the thick wall face at x = -8 bends it instead of clipping.
{
  const idle = poseOf("idle", 0);
  const wall: TailAabb = { minX: -30, minY: -26, maxX: -8, maxY: 2 };
  const frames: ScenarioFrame[] = [];
  let state = createTailState();
  for (let i = 0; i < 6; i += 1) {
    state = simulate(15, 0, 0, TAIL_STANDING_ANCHOR, true, state, false, [wall]);
    frames.push({ sample: state, pose: idle, hitboxHeight: 22, border: FRAME_BORDER });
  }
  rows.push(frames);
}

// Row 7: run right (green) -> instant turn -> run left. The preview stays in
// facing-right space like the composite does (the runtime flips via `flipX`),
// so a correct turn keeps the tail glued behind the back the whole row;
// the old world-preserving mirror stretched it across the torso here.
{
  const idle = poseOf("idle", 0);
  const frames: ScenarioFrame[] = [];
  let state = simulate(120, 135, 0, TAIL_STANDING_ANCHOR, true, createTailState());
  for (let i = 0; i < 2; i += 1) {
    state = simulate(1, 135, 0, TAIL_STANDING_ANCHOR, true, state, false, [], 1);
    frames.push({ sample: state, pose: idle, hitboxHeight: 22, border: RUN_FRAME });
  }
  for (let i = 0; i < 6; i += 1) {
    state = simulate(3, -135, 0, TAIL_STANDING_ANCHOR, true, state, false, [], -1);
    frames.push({ sample: state, pose: idle, hitboxHeight: 22, border: FRAME_BORDER });
  }
  rows.push(frames);
}

// Row 8: rapid left-right mashing next to a wall (the tail-hook regression).
// Every turn teleports the wall across the chain in local space, engulfing
// the streamed tail; it must squash onto the wall face and stream back out.
// Before the fix the tip slung through the torso here and stayed stuffed
// inside the body, bunched around the head.
{
  const idle = poseOf("idle", 0);
  const wallBehind: TailAabb = { minX: -27.5, minY: -30, maxX: -9.3, maxY: 10 };
  const wallFront: TailAabb = { minX: 7, minY: -30, maxX: 23, maxY: 10 };
  const frames: ScenarioFrame[] = [];
  let state = createTailState();
  let facing: 1 | -1 = 1;
  for (let i = 0; i < 10; i += 1) {
    facing = facing === 1 ? -1 : 1;
    state = simulate(
      3,
      facing * 135,
      0,
      TAIL_STANDING_ANCHOR,
      true,
      state,
      false,
      [facing === 1 ? wallBehind : wallFront],
      facing,
    );
    frames.push({ sample: state, pose: idle, hitboxHeight: 22, border: FRAME_BORDER });
  }
  rows.push(frames);
}

const OUTLINE_R = PALETTE.outline[0];
const OUTLINE_G = PALETTE.outline[1];
const OUTLINE_B = PALETTE.outline[2];

/**
 * Mirrors `syncPlayerCompositeView`: tail + stripped body on the padded
 * canvas, outlined once. The body blits at the padding offset.
 */
function composite(sample: TailState, pose: Pose): PixelCanvas {
  const frame = createCanvas(PLAYER_COMPOSITE_WIDTH, PLAYER_COMPOSITE_HEIGHT);
  const tailBuffer = new Uint8ClampedArray(
    PLAYER_COMPOSITE_WIDTH * PLAYER_COMPOSITE_HEIGHT * 4,
  );
  renderTailInto(tailBuffer, sample, PLAYER_COMPOSITE_GEOMETRY);
  for (let i = 0; i < tailBuffer.length; i += 1) {
    frame.data[i] = tailBuffer[i] ?? 0;
  }
  const body = createCanvas(FRAME_WIDTH, FRAME_HEIGHT);
  renderPose(body, pose, FRAME_ANCHOR);
  for (let y = 0; y < FRAME_HEIGHT; y += 1) {
    for (let x = 0; x < FRAME_WIDTH; x += 1) {
      const i = (y * FRAME_WIDTH + x) * 4;
      const alpha = body.data[i + 3] ?? 0;
      if (alpha === 0) {
        continue;
      }
      if (
        (body.data[i] ?? 0) === OUTLINE_R &&
        (body.data[i + 1] ?? 0) === OUTLINE_G &&
        (body.data[i + 2] ?? 0) === OUTLINE_B
      ) {
        continue;
      }
      const target =
        ((y + PLAYER_COMPOSITE_PAD_TOP) * PLAYER_COMPOSITE_WIDTH +
          (x + PLAYER_COMPOSITE_PAD_LEFT)) *
        4;
      frame.data[target] = body.data[i] ?? 0;
      frame.data[target + 1] = body.data[i + 1] ?? 0;
      frame.data[target + 2] = body.data[i + 2] ?? 0;
      frame.data[target + 3] = alpha;
    }
  }
  addOutline(frame, PALETTE.outline);
  return frame;
}

const COMPOSITE_ANCHOR = {
  x: FRAME_ANCHOR.x + PLAYER_COMPOSITE_PAD_LEFT,
  y: FRAME_ANCHOR.y + PLAYER_COMPOSITE_PAD_TOP,
};

const columns = Math.max(...rows.map((row) => row.length));
const preview = createCanvas(
  columns * PLAYER_COMPOSITE_WIDTH * scale,
  rows.length * PLAYER_COMPOSITE_HEIGHT * scale,
);

for (let y = 0; y < preview.height; y += 1) {
  for (let x = 0; x < preview.width; x += 1) {
    const checker = (Math.floor(x / scale / 2) + Math.floor(y / scale / 2)) % 2;
    plot(preview, x, y, checker === 0 ? [24, 26, 34, 255] : [34, 37, 48, 255]);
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

rows.forEach((frames, row) => {
  frames.forEach(({ sample, pose, hitboxHeight, border }, column) => {
    const frame = composite(sample, pose);
    const targetX = column * PLAYER_COMPOSITE_WIDTH * scale;
    const targetY = row * PLAYER_COMPOSITE_HEIGHT * scale;
    for (let y = 0; y < PLAYER_COMPOSITE_HEIGHT; y += 1) {
      for (let x = 0; x < PLAYER_COMPOSITE_WIDTH; x += 1) {
        const offset = (y * PLAYER_COMPOSITE_WIDTH + x) * 4;
        if ((frame.data[offset + 3] ?? 0) === 0) {
          continue;
        }
        const color: Rgba = [
          frame.data[offset] ?? 0,
          frame.data[offset + 1] ?? 0,
          frame.data[offset + 2] ?? 0,
          255,
        ];
        for (let dy = 0; dy < scale; dy += 1) {
          for (let dx = 0; dx < scale; dx += 1) {
            plot(preview, targetX + x * scale + dx, targetY + y * scale + dy, color);
          }
        }
      }
    }
    strokeRect(targetX, targetY, PLAYER_COMPOSITE_WIDTH * scale, PLAYER_COMPOSITE_HEIGHT * scale, border);
    strokeRect(
      targetX + (COMPOSITE_ANCHOR.x - HITBOX_WIDTH / 2) * scale,
      targetY + (COMPOSITE_ANCHOR.y - hitboxHeight) * scale,
      HITBOX_WIDTH * scale,
      hitboxHeight * scale,
      HITBOX_COLOR,
    );
  });
});

await writeFile(outputPath, encodePng(preview));
process.stdout.write(`${outputPath}\n`);
