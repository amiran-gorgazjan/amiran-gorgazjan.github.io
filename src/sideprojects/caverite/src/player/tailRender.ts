import type { TailState } from "@/player/tail";
import {
  PLAYER_SPRITE_ANCHOR_X,
  PLAYER_SPRITE_ANCHOR_Y,
  PLAYER_SPRITE_FRAME_HEIGHT,
  PLAYER_SPRITE_FRAME_WIDTH,
} from "@/player/playerSprites.generated";

export type TailRgba = readonly [number, number, number, number];

/**
 * Squirrel tail in the rig's hair tones (`PALETTE.hair*`), sharing the rig's
 * dark outline so the composite pass melts the tail into the silhouette where
 * they touch. The cream tuft became a light-purple one so the whole tail reads
 * as an extension of the hair.
 */
export const TAIL_PALETTE = {
  outline: [0x12, 0x0d, 0x1a, 0xff],
  tail: [0x9b, 0x5f, 0xd6, 0xff],
  tailDark: [0x5f, 0x2f, 0x9e, 0xff],
  tailLight: [0xcf, 0xa4, 0xf7, 0xff],
  tailTip: [0xcf, 0xa4, 0xf7, 0xff],
} as const satisfies Record<string, TailRgba>;

/**
 * Bushy profile: thin where the tail leaves the hip, fat through the middle,
 * tapering to a cream tuft. Half-widths in frame pixels at root/mid/tip.
 */
const TAIL_ROOT_RADIUS = 1.6;
const TAIL_MID_RADIUS = 3.8;
const TAIL_TIP_RADIUS = 2.2;

/**
 * The composite canvas pads the 40×34 sprite frame so the tail can spill past
 * it. The stock frame only has 5px below the hitbox floor, but a grounded tail
 * pooling at y ≈ -0.3 already needs ~6px (dark underlayer + radius + outline),
 * and a fast rise streams the tail straight down: anchor -5 + 13.8px of chain
 * + ~6px of bush and outline ≈ 15px below the anchor. Sides get 8px each so a
 * fully extended run (tip at x ≈ -16.6 plus bush) clears the 20px half-width
 * with sway room; the top already had 29px, so 4px is just slack.
 */
export const PLAYER_COMPOSITE_PAD_LEFT = 8;
export const PLAYER_COMPOSITE_PAD_RIGHT = 8;
export const PLAYER_COMPOSITE_PAD_TOP = 4;
export const PLAYER_COMPOSITE_PAD_BOTTOM = 14;
export const PLAYER_COMPOSITE_WIDTH =
  PLAYER_SPRITE_FRAME_WIDTH +
  PLAYER_COMPOSITE_PAD_LEFT +
  PLAYER_COMPOSITE_PAD_RIGHT;
export const PLAYER_COMPOSITE_HEIGHT =
  PLAYER_SPRITE_FRAME_HEIGHT +
  PLAYER_COMPOSITE_PAD_TOP +
  PLAYER_COMPOSITE_PAD_BOTTOM;
export const PLAYER_COMPOSITE_ANCHOR_X =
  PLAYER_SPRITE_ANCHOR_X + PLAYER_COMPOSITE_PAD_LEFT;
export const PLAYER_COMPOSITE_ANCHOR_Y =
  PLAYER_SPRITE_ANCHOR_Y + PLAYER_COMPOSITE_PAD_TOP;

export interface TailRenderGeometry {
  readonly width: number;
  readonly height: number;
  readonly anchorX: number;
  readonly anchorY: number;
}

/** Padded composite geometry; the runtime and preview scripts draw into this. */
export const PLAYER_COMPOSITE_GEOMETRY: TailRenderGeometry = {
  width: PLAYER_COMPOSITE_WIDTH,
  height: PLAYER_COMPOSITE_HEIGHT,
  anchorX: PLAYER_COMPOSITE_ANCHOR_X,
  anchorY: PLAYER_COMPOSITE_ANCHOR_Y,
};

const FRAME_GEOMETRY: TailRenderGeometry = {
  width: PLAYER_SPRITE_FRAME_WIDTH,
  height: PLAYER_SPRITE_FRAME_HEIGHT,
  anchorX: PLAYER_SPRITE_ANCHOR_X,
  anchorY: PLAYER_SPRITE_ANCHOR_Y,
};

interface FramePoint {
  readonly x: number;
  readonly y: number;
}

function plot(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  color: TailRgba,
): void {
  if (x < 0 || y < 0 || x >= width || y >= height) {
    return;
  }
  const offset = (y * width + x) * 4;
  data[offset] = color[0];
  data[offset + 1] = color[1];
  data[offset + 2] = color[2];
  data[offset + 3] = color[3];
}

function fillTaperedCapsule(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  a: FramePoint,
  b: FramePoint,
  radiusA: number,
  radiusB: number,
  color: TailRgba,
): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  const maxRadius = Math.max(radiusA, radiusB);
  const minX = Math.floor(Math.min(a.x, b.x) - maxRadius);
  const maxX = Math.ceil(Math.max(a.x, b.x) + maxRadius);
  const minY = Math.floor(Math.min(a.y, b.y) - maxRadius);
  const maxY = Math.ceil(Math.max(a.y, b.y) + maxRadius);
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const px = x + 0.5;
      const py = y + 0.5;
      const t =
        lengthSquared === 0
          ? 0
          : Math.min(
              1,
              Math.max(0, ((px - a.x) * dx + (py - a.y) * dy) / lengthSquared),
            );
      const distance = Math.hypot(px - (a.x + t * dx), py - (a.y + t * dy));
      if (distance <= radiusA + (radiusB - radiusA) * t) {
        plot(data, width, height, x, y, color);
      }
    }
  }
}

function fillDisc(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  centre: FramePoint,
  radius: number,
  color: TailRgba,
): void {
  fillTaperedCapsule(data, width, height, centre, centre, radius, radius, color);
}

/** Bushy radius profile: swells fast, holds, then tapers to the tuft. */
function radiusAt(t: number): number {
  if (t < 0.45) {
    const k = t / 0.45;
    const eased = k * k * (3 - 2 * k);
    return TAIL_ROOT_RADIUS + (TAIL_MID_RADIUS - TAIL_ROOT_RADIUS) * eased;
  }
  const k = (t - 0.45) / 0.55;
  const eased = k * k * (3 - 2 * k);
  return TAIL_MID_RADIUS + (TAIL_TIP_RADIUS - TAIL_MID_RADIUS) * eased;
}

/**
 * Draws the tail into a frame buffer WITHOUT an outline. The composite view
 * draws this first, blits the outline-stripped body over it, then runs a
 * single outline pass so the two melt into one silhouette. Points are in
 * facing-right anchor space, so the frame conversion is the same
 * `anchor + point` the rig uses for baked poses. Defaults to the raw 40×34
 * frame; pass `PLAYER_COMPOSITE_GEOMETRY` for the padded canvas the runtime
 * uses. Phaser-free so build scripts can preview the sim.
 */
export function renderTailInto(
  data: Uint8ClampedArray,
  state: TailState,
  geometry: TailRenderGeometry = FRAME_GEOMETRY,
): void {
  const width = geometry.width;
  const height = geometry.height;
  const points = state.points;
  if (points.length < 2) {
    return;
  }
  const framePoints = points.map(
    (point): FramePoint => ({
      x: geometry.anchorX + point.x,
      y: geometry.anchorY + point.y,
    }),
  );
  const last = framePoints.length - 1;
  const radiusOf = (index: number): number => radiusAt(index / last);

  // Dark underlayer peeking out from behind the lit face gives the bush depth.
  for (let index = 0; index < last; index += 1) {
    const a = framePoints[index];
    const b = framePoints[index + 1];
    if (a === undefined || b === undefined) {
      continue;
    }
    fillTaperedCapsule(
      data,
      width,
      height,
      { x: a.x - 0.6, y: a.y + 0.6 },
      { x: b.x - 0.6, y: b.y + 0.6 },
      radiusOf(index) + 0.4,
      radiusOf(index + 1) + 0.4,
      TAIL_PALETTE.tailDark,
    );
  }
  for (let index = 0; index < last; index += 1) {
    const a = framePoints[index];
    const b = framePoints[index + 1];
    if (a === undefined || b === undefined) {
      continue;
    }
    fillTaperedCapsule(
      data,
      width,
      height,
      a,
      b,
      radiusOf(index),
      radiusOf(index + 1),
      TAIL_PALETTE.tail,
    );
  }
  // Lit streak along the top edge so the tail reads against the dark jacket.
  for (let index = 0; index < last; index += 1) {
    const a = framePoints[index];
    const b = framePoints[index + 1];
    if (a === undefined || b === undefined) {
      continue;
    }
    fillTaperedCapsule(
      data,
      width,
      height,
      { x: a.x + 0.4, y: a.y - 0.8 },
      { x: b.x + 0.4, y: b.y - 0.8 },
      Math.max(radiusOf(index) - 1.4, 0.4),
      Math.max(radiusOf(index + 1) - 1.4, 0.3),
      TAIL_PALETTE.tailLight,
    );
  }
  // Cream tuft at the tip — the squirrel read at a glance.
  const tip = framePoints[last];
  if (tip !== undefined) {
    fillDisc(data, width, height, tip, TAIL_TIP_RADIUS, TAIL_PALETTE.tailTip);
  }
}
