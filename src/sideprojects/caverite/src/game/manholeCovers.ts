import type { ManholeCoverData, Rect } from "@/levels";
import { rectsOverlap, type Solid } from "@/physics";
import type { PlayerState } from "@/player";
import { GAME_PLAYER_CONFIG } from "./playerConfig";

/**
 * Manhole covers are thin (2 tiles wide, half a tile tall) lids that behave
 * as ordinary solids except when dashed through vertically:
 * - Walking, running, rolling, jumping, and horizontal-only dashes collide.
 * - Any dash with a vertical component (`dashDirection.y !== 0`) passes through.
 * - The double spin triggered by a pass-through is visual only; solidity is
 *   unchanged except for the dash pass-through (plus an overlap grace so a
 *   dash ending inside the lid never wedges the player).
 */

/** Two full spins, fast enough to read as a flip. */
export const MANHOLE_SPIN_SECONDS = 0.45;
/** Full rotation for the spin (two turns). */
export const MANHOLE_SPIN_RADIANS = Math.PI * 4;

export interface ManholeCoverState {
  readonly definition: ManholeCoverData;
  /** Time since the dash-through spin started; null while idle. */
  readonly spinElapsed: number | null;
  /** True while a vertical dash still overlaps after this pass already triggered. */
  readonly passThroughLatched: boolean;
}

export function createManholeCoverStates(
  definitions: readonly ManholeCoverData[],
): readonly ManholeCoverState[] {
  return definitions.map((definition) => ({
    definition,
    spinElapsed: null,
    passThroughLatched: false,
  }));
}

export function resetManholeCoverStates(
  states: readonly ManholeCoverState[],
): readonly ManholeCoverState[] {
  return states.map((state) => ({
    ...state,
    spinElapsed: null,
    passThroughLatched: false,
  }));
}

/** True while actively dashing with an up/down component (incl. diagonals). */
export function isVerticalDash(player: Readonly<PlayerState>): boolean {
  return player.dashTimeRemaining > 0 && player.dashDirection.y !== 0;
}

/**
 * Solids for the current frame. Vertical dashes exclude every cover;
 * otherwise covers are solid except where the player already overlaps one
 * (dash ending inside, respawn overlap) so AABB never starts wedged.
 */
export function manholeCoverSolids(
  covers: readonly ManholeCoverData[],
  player: Readonly<PlayerState>,
  playerBounds: Readonly<Rect> = player.bounds,
): readonly Solid[] {
  if (isVerticalDash(player)) {
    return [];
  }
  return covers.filter((cover) => !rectsOverlap(playerBounds, cover));
}

/**
 * Convenience for GameScene: full solid list contribution, including the
 * dash-start frame where `updatePlayer` has not yet set `dashDirection`.
 * `dashVerticalIntent` should be `input.moveY !== 0` on a dash-press frame
 * (dash y-component equals the sign of moveY).
 */
export function manholeCoverSolidsForFrame(
  covers: readonly ManholeCoverData[],
  player: Readonly<PlayerState>,
  dashVerticalIntent: boolean,
  terrain: readonly Solid[],
): readonly Solid[] {
  if (
    dashVerticalIntent && !player.inLeaves && player.dashAvailable &&
    player.dashTimeRemaining <= 0
  ) {
    // updatePlayer rejects a dash out of a roll without standing clearance.
    // Removing a lid even for that single frame would grant overlap grace.
    if (player.rolling) {
      const { height, width } = GAME_PLAYER_CONFIG;
      const b = player.bounds;
      const standing = {
        x: b.x + (b.width - width) / 2,
        y: b.y + b.height - height,
        width,
        height,
      };
      if (terrain.some((solid) => rectsOverlap(solid, standing)))
        return manholeCoverSolids(covers, player);
    }
    return [];
  }
  return manholeCoverSolids(covers, player);
}

export interface ManholeCoverUpdate {
  readonly states: readonly ManholeCoverState[];
  /** Indices into `states` whose spin (re)triggered this frame. */
  readonly events: readonly number[];
}

/**
 * Advances spin timers and triggers a double spin on any cover the player
 * overlaps while vertical-dashing. One event per pass-through; leaving the
 * lid (or ending the dash) clears the latch so a later dash can retrigger.
 */
export function updateManholeCoverStates(
  states: readonly ManholeCoverState[],
  dt: number,
  player: Readonly<PlayerState>,
): ManholeCoverUpdate {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new RangeError("Manhole dt must be a finite, non-negative value");
  }
  if (dt === 0) {
    return { states, events: [] };
  }

  const vertical = isVerticalDash(player);
  const events: number[] = [];
  const nextStates = states.map((state, index) => {
    const spinElapsed =
      state.spinElapsed === null
        ? null
        : state.spinElapsed + dt >= MANHOLE_SPIN_SECONDS
          ? null
          : state.spinElapsed + dt;
    const overlapping = vertical && rectsOverlap(player.bounds, state.definition);
    if (overlapping) {
      if (state.passThroughLatched) {
        if (spinElapsed === state.spinElapsed) {
          return state;
        }
        return { ...state, spinElapsed };
      }
      events.push(index);
      return { ...state, spinElapsed: 0, passThroughLatched: true };
    }
    if (spinElapsed === state.spinElapsed && !state.passThroughLatched) {
      return state;
    }
    return { ...state, spinElapsed, passThroughLatched: false };
  });

  return { states: nextStates, events };
}

/** 0 at rest, 1 at spin end. Drives the 720° lid rotation. */
export function manholeSpinProgress(state: Readonly<ManholeCoverState>): number {
  if (state.spinElapsed === null) {
    return 0;
  }
  return Math.min(state.spinElapsed / MANHOLE_SPIN_SECONDS, 1);
}

/** Current lid angle in radians (0 at rest, two turns at spin end). */
export function manholeSpinAngle(state: Readonly<ManholeCoverState>): number {
  return manholeSpinProgress(state) * MANHOLE_SPIN_RADIANS;
}
