import { isGrassForegroundGid, isVineForegroundGid } from "@/levels/tiles";
import { rectsOverlap } from "@/physics";
import type { Rect } from "@/types";
import { clamp } from "@/utils/math";

/** Seconds for a tuft to ease from its leave-time lean back to rest. */
export const GRASS_LEAN_RECOVER_SECONDS = 0.2;

/**
 * Seconds for a hanging vine to swing back through rest, overshoot, and settle.
 * Longer than grass so the overshoot reads as a swing.
 */
export const VINE_LEAN_RECOVER_SECONDS = 0.4;

/**
 * Exponential decay of the vine recover envelope. At 2/3 of the duration the
 * opposite-side peak is `exp(-decay * 2/3)` (~0.32 at 1.7).
 */
export const VINE_LEAN_SWING_DECAY = 1.7;

/** Horizontal shift of the free end, in pixels, at full lean. */
export const GRASS_LEAN_MAX_OFFSET = 6;

/** Spine samples from top to bottom, inclusive. */
export const GRASS_LEAN_SLICE_COUNT = 8;

/** How much of the spring slope becomes slice rotation. 0 is pure shear. */
const GRASS_LEAN_TILT = 0.4;

/** Ignore sub-pixel velocity remnants when deciding whether the player is moving. */
const HORIZONTAL_MOVE_EPSILON = 0.01;

export type FoliageKind = "grass" | "vine";

export interface GrassTuft {
  readonly tileX: number;
  readonly tileY: number;
  readonly bounds: Rect;
  readonly kind: FoliageKind;
}

export interface GrassTuftState {
  readonly tuft: GrassTuft;
  /** -1 full left, 0 rest, 1 full right. */
  readonly lean: number;
  /** Lean captured when recovery began; unused while moving on the tuft. */
  readonly recoverFrom: number;
  /** Elapsed recovery time; null while moving on the tuft or at rest. */
  readonly recoverElapsed: number | null;
}

export interface GrassLeanPlayer {
  readonly bounds: Rect;
  readonly velocity: { readonly x: number };
  readonly grounded: boolean;
}

export interface CollectGrassTuftsOptions {
  readonly data: readonly number[];
  readonly width: number;
  readonly height: number;
  readonly tileSize: number;
  readonly firstGid: number;
  readonly baseTileCount: number;
}

function tuftKey(tileX: number, tileY: number): string {
  return `${tileX},${tileY}`;
}

/** Fast start, slow settle. Remaining lean is `(1 - progress)³`. */
function easeOutCubic(progress: number): number {
  return 1 - (1 - progress) ** 3;
}

/**
 * Remaining lean for a hanging vine: 1 at release, 0 at the first rest
 * crossing (progress = 1/3), a small opposite peak (progress = 2/3), then 0.
 */
function vineSwingRemaining(progress: number): number {
  return (
    Math.exp(-VINE_LEAN_SWING_DECAY * progress) *
    Math.cos(1.5 * Math.PI * progress)
  );
}

function recoverDuration(kind: FoliageKind): number {
  return kind === "vine" ? VINE_LEAN_RECOVER_SECONDS : GRASS_LEAN_RECOVER_SECONDS;
}

/** Cantilever displacement along a spring rooted at t=0, free at t=1. */
function cantilever(t: number): number {
  return (t * t * (3 - t)) / 2;
}

function cantileverDerivative(t: number): number {
  return (3 * t * (2 - t)) / 2;
}

/**
 * Vertex strip for a tuft, origin at the tile center, Y down.
 * Each slice is right then left, top slice first.
 * Grass is rooted at the bottom; vines are rooted at the top.
 */
export function grassLeanStripVertices(
  width: number,
  height: number,
  lean: number,
  kind: FoliageKind = "grass",
): readonly number[] {
  const halfW = width / 2;
  const halfH = height / 2;
  const last = GRASS_LEAN_SLICE_COUNT - 1;
  const verts: number[] = [];
  for (let index = 0; index < GRASS_LEAN_SLICE_COUNT; index += 1) {
    const t = kind === "vine" ? index / last : 1 - index / last;
    const shift = lean * GRASS_LEAN_MAX_OFFSET * cantilever(t);
    const tilt =
      Math.atan2(
        lean * GRASS_LEAN_MAX_OFFSET * cantileverDerivative(t),
        height,
      ) * GRASS_LEAN_TILT;
    const y = -halfH + (index / last) * height;
    const cos = Math.cos(tilt);
    const sin = Math.sin(tilt);
    verts.push(
      shift + halfW * cos,
      y + halfW * sin,
      shift - halfW * cos,
      y - halfW * sin,
    );
  }
  return verts;
}

function horizontalMoveSign(velocityX: number): -1 | 0 | 1 {
  if (velocityX > HORIZONTAL_MOVE_EPSILON) {
    return 1;
  }
  if (velocityX < -HORIZONTAL_MOVE_EPSILON) {
    return -1;
  }
  return 0;
}

function horizontalOverlap(first: Rect, second: Rect): number {
  return (
    Math.min(first.x + first.width, second.x + second.width) -
    Math.max(first.x, second.x)
  );
}

/** Share of the player hitbox that sits on the tuft horizontally, in [0, 1]. */
function horizontalCoverage(player: Rect, tuft: Rect): number {
  if (player.width <= 0) {
    return 0;
  }
  return clamp(horizontalOverlap(player, tuft) / player.width, 0, 1);
}

function restState(tuft: GrassTuft): GrassTuftState {
  return {
    tuft,
    lean: 0,
    recoverFrom: 0,
    recoverElapsed: null,
  };
}

function recoverLean(
  kind: FoliageKind,
  recoverFrom: number,
  elapsed: number,
): number {
  const duration = recoverDuration(kind);
  const progress = clamp(elapsed / duration, 0, 1);
  if (kind === "vine") {
    return recoverFrom * vineSwingRemaining(progress);
  }
  return recoverFrom * (1 - easeOutCubic(progress));
}

function foliageKindFromGid(
  gid: number,
  firstGid: number,
  baseTileCount: number,
): FoliageKind | null {
  if (isGrassForegroundGid(gid, firstGid, baseTileCount)) {
    return "grass";
  }
  if (isVineForegroundGid(gid, firstGid, baseTileCount)) {
    return "vine";
  }
  return null;
}

export function collectGrassTufts(
  options: CollectGrassTuftsOptions,
): readonly GrassTuft[] {
  const { data, width, height, tileSize, firstGid, baseTileCount } = options;
  const tufts: GrassTuft[] = [];
  for (let index = 0; index < data.length; index += 1) {
    const gid = data[index] ?? 0;
    const kind = foliageKindFromGid(gid, firstGid, baseTileCount);
    if (kind === null) {
      continue;
    }
    const tileX = index % width;
    const tileY = Math.floor(index / width);
    if (tileY >= height) {
      continue;
    }
    tufts.push({
      tileX,
      tileY,
      bounds: {
        x: tileX * tileSize,
        y: tileY * tileSize,
        width: tileSize,
        height: tileSize,
      },
      kind,
    });
  }
  return tufts;
}

export function createGrassLeanStates(
  tufts: readonly GrassTuft[],
): readonly GrassTuftState[] {
  return tufts.map(restState);
}

export function reconcileGrassLeanStates(
  previous: readonly GrassTuftState[],
  tufts: readonly GrassTuft[],
): readonly GrassTuftState[] {
  const byId = new Map<string, GrassTuftState>();
  for (const state of previous) {
    byId.set(tuftKey(state.tuft.tileX, state.tuft.tileY), state);
  }
  return tufts.map((tuft) => {
    const existing = byId.get(tuftKey(tuft.tileX, tuft.tileY));
    if (existing === undefined) {
      return restState(tuft);
    }
    return existing.tuft === tuft ? existing : { ...existing, tuft };
  });
}

/** Coverage can raise lean; it cannot lower it while the player keeps moving. */
function heldLean(current: number, move: -1 | 1, coverage: number): number {
  if (current === 0 || current * move > 0) {
    return move * Math.max(Math.abs(current), coverage);
  }
  return move * coverage;
}

/** Horizontal sign while this tuft is being driven; 0 if it should recover. */
function influenceMove(player: GrassLeanPlayer, tuft: GrassTuft): -1 | 0 | 1 {
  const move = horizontalMoveSign(player.velocity.x);
  if (move === 0 || !rectsOverlap(player.bounds, tuft.bounds)) {
    return 0;
  }
  if (tuft.kind !== "vine" && !player.grounded) {
    return 0;
  }
  return move;
}

function updateTuft(
  state: GrassTuftState,
  dt: number,
  player: GrassLeanPlayer,
): GrassTuftState {
  const move = influenceMove(player, state.tuft);
  if (move !== 0) {
    const lean = heldLean(
      state.lean,
      move,
      horizontalCoverage(player.bounds, state.tuft.bounds),
    );
    if (state.lean === lean && state.recoverElapsed === null) {
      return state;
    }
    return {
      tuft: state.tuft,
      lean,
      recoverFrom: lean,
      recoverElapsed: null,
    };
  }

  if (state.lean === 0 && state.recoverElapsed === null) {
    return state;
  }

  const recoverFrom =
    state.recoverElapsed === null ? state.lean : state.recoverFrom;
  const recoverElapsed = (state.recoverElapsed ?? 0) + dt;
  if (recoverElapsed >= recoverDuration(state.tuft.kind)) {
    return restState(state.tuft);
  }
  return {
    tuft: state.tuft,
    lean: recoverLean(state.tuft.kind, recoverFrom, recoverElapsed),
    recoverFrom,
    recoverElapsed,
  };
}

export function updateGrassLeanStates(
  states: readonly GrassTuftState[],
  dt: number,
  player: GrassLeanPlayer,
): readonly GrassTuftState[] {
  return states.map((state) => updateTuft(state, dt, player));
}
