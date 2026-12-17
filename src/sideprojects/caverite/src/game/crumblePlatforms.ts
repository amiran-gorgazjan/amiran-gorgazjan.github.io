import type { CrumblePlatformData, Rect } from "@/levels";

export const CRUMBLE_TOP_MINIMUM_SECONDS = 0.2;
export const CRUMBLE_TOP_MAXIMUM_SECONDS = 0.6;
export const CRUMBLE_CLIMB_SECONDS = 1;
export const CRUMBLE_RESPAWN_SECONDS = 2;
export const CRUMBLE_TILE_STAGGER_SECONDS = 0.05;
export const CRUMBLE_TILE_FALL_SECONDS = 0.4;
export const CRUMBLE_TILE_RETURN_SECONDS = 0.25;
export const CRUMBLE_OUTLINE_FADE_SECONDS = 0.5;

const CRUMBLE_STAGGER_GROUPS = 4;
const CONTACT_EPSILON = 0.01;

export type CrumbleTrigger = "top" | "climb" | "touch";
export type CrumblePhase = "idle" | "shaking" | "gone";

export interface CrumblePlatformState {
  readonly platform: CrumblePlatformData;
  readonly phase: CrumblePhase;
  readonly phaseElapsed: number;
  readonly trigger: CrumbleTrigger | null;
  /** Per-tile delays reproduce Celeste's shuffled four-wave fall/return. */
  readonly tileDelays: readonly number[];
  /** Time since collision returned; null after the return animation completes. */
  readonly returnElapsed: number | null;
}

export interface CrumblePlayerState {
  readonly bounds: Rect;
  readonly climbDirection: -1 | 0 | 1;
  /**
   * Snapped pre-move bounds touching the wall jumped off, present only on the
   * frame a wall-jump or climb-jump occurs. Lets walls within the player's
   * `wallJumpCheckDistance` crumble even though the jump carries the post-move
   * bounds away before they ever touch (including top-edge jumps where the
   * upward move loses vertical overlap).
   */
  readonly wallJumpContact?: Rect;
}

export type CrumblePlatformEventType = "trigger" | "collapse" | "respawn";

export interface CrumblePlatformEvent {
  readonly type: CrumblePlatformEventType;
  readonly platformIndex: number;
}

export interface CrumblePlatformUpdate {
  readonly states: readonly CrumblePlatformState[];
  readonly events: readonly CrumblePlatformEvent[];
}

export interface CrumbleTileVisual {
  readonly visible: boolean;
  readonly alpha: number;
  readonly scale: number;
  readonly offsetY: number;
  readonly gray: boolean;
}

function shuffledTileDelays(tileCount: number, random: () => number): readonly number[] {
  const order = Array.from({ length: tileCount }, (_, index) => index);
  for (let index = order.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1));
    [order[index], order[other]] = [order[other] as number, order[index] as number];
  }

  const delays = new Array<number>(tileCount);
  for (let slot = 0; slot < order.length; slot += 1) {
    const tileIndex = order[slot];
    if (tileIndex !== undefined) {
      delays[tileIndex] = (slot % CRUMBLE_STAGGER_GROUPS) * CRUMBLE_TILE_STAGGER_SECONDS;
    }
  }
  return delays;
}

export function createCrumblePlatformStates(
  platforms: readonly CrumblePlatformData[],
  random: () => number = Math.random,
): readonly CrumblePlatformState[] {
  return platforms.map((platform) => ({
    platform,
    phase: "idle",
    phaseElapsed: 0,
    trigger: null,
    tileDelays: shuffledTileDelays(platform.tiles.length, random),
    returnElapsed: null,
  }));
}

export function resetCrumblePlatformStates(
  states: readonly CrumblePlatformState[],
): readonly CrumblePlatformState[] {
  return states.map((state) => ({
    ...state,
    phase: "idle",
    phaseElapsed: 0,
    trigger: null,
    returnElapsed: null,
  }));
}

function horizontalOverlap(first: Rect, second: Rect): number {
  return (
    Math.min(first.x + first.width, second.x + second.width) -
    Math.max(first.x, second.x)
  );
}

function verticalOverlap(first: Rect, second: Rect): number {
  return (
    Math.min(first.y + first.height, second.y + second.height) -
    Math.max(first.y, second.y)
  );
}

function nearlyEqual(first: number, second: number): boolean {
  return Math.abs(first - second) <= CONTACT_EPSILON;
}

function playerOnTop(player: CrumblePlayerState, platform: CrumblePlatformData): boolean {
  return platform.tiles.some(
    (tile) =>
      nearlyEqual(player.bounds.y + player.bounds.height, tile.y) &&
      horizontalOverlap(player.bounds, tile) > 1,
  );
}

function playerClimbing(
  player: CrumblePlayerState,
  platform: CrumblePlatformData,
): boolean {
  if (player.climbDirection === 0) {
    return false;
  }

  return platform.tiles.some((tile) => {
    if (verticalOverlap(player.bounds, tile) <= 1) {
      return false;
    }
    return player.climbDirection === 1
      ? nearlyEqual(player.bounds.x + player.bounds.width, tile.x)
      : nearlyEqual(player.bounds.x, tile.x + tile.width);
  });
}

function playerOverlapsPlatform(
  player: CrumblePlayerState,
  platform: CrumblePlatformData,
): boolean {
  return platform.tiles.some(
    (tile) =>
      player.bounds.x < tile.x + tile.width &&
      player.bounds.x + player.bounds.width > tile.x &&
      player.bounds.y < tile.y + tile.height &&
      player.bounds.y + player.bounds.height > tile.y,
  );
}

function playerTouchesPlatform(
  player: CrumblePlayerState,
  platform: CrumblePlatformData,
): boolean {
  return platform.tiles.some(
    (tile) =>
      player.bounds.x <= tile.x + tile.width + CONTACT_EPSILON &&
      player.bounds.x + player.bounds.width >= tile.x - CONTACT_EPSILON &&
      player.bounds.y <= tile.y + tile.height + CONTACT_EPSILON &&
      player.bounds.y + player.bounds.height >= tile.y - CONTACT_EPSILON,
  );
}

function triggerForPlayer(
  player: CrumblePlayerState,
  platform: CrumblePlatformData,
): CrumbleTrigger | null {
  if (playerOnTop(player, platform)) {
    return "top";
  }
  if (playerClimbing(player, platform)) {
    return "climb";
  }
  if (playerTouchesPlatform(player, platform)) {
    return "touch";
  }
  if (player.wallJumpContact !== undefined) {
    const contactPlayer: CrumblePlayerState = {
      bounds: player.wallJumpContact,
      climbDirection: player.climbDirection,
    };
    if (playerTouchesPlatform(contactPlayer, platform)) {
      return "touch";
    }
  }
  return null;
}

function advanceReturnAnimation(state: CrumblePlatformState, dt: number): number | null {
  if (state.returnElapsed === null) {
    return null;
  }
  const elapsed = state.returnElapsed + dt;
  return elapsed >= CRUMBLE_OUTLINE_FADE_SECONDS ? null : elapsed;
}

export function updateCrumblePlatformStates(
  states: readonly CrumblePlatformState[],
  dt: number,
  player: CrumblePlayerState,
): CrumblePlatformUpdate {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new RangeError("Crumble platform dt must be a finite, non-negative value");
  }
  if (dt === 0) {
    return { states, events: [] };
  }

  const events: CrumblePlatformEvent[] = [];
  const nextStates = states.map((state, platformIndex): CrumblePlatformState => {
    const returnElapsed = advanceReturnAnimation(state, dt);

    if (state.phase === "idle") {
      const trigger = triggerForPlayer(player, state.platform);
      if (trigger === null) {
        return { ...state, returnElapsed };
      }
      events.push({ type: "trigger", platformIndex });
      return {
        ...state,
        phase: "shaking",
        phaseElapsed: 0,
        trigger,
        returnElapsed,
      };
    }

    if (state.phase === "shaking") {
      const phaseElapsed = state.phaseElapsed + dt;
      const topReleased =
        state.trigger === "top" &&
        phaseElapsed >= CRUMBLE_TOP_MINIMUM_SECONDS &&
        !playerOnTop(player, state.platform);
      const timerExpired =
        phaseElapsed >=
        (state.trigger === "top"
          ? CRUMBLE_TOP_MAXIMUM_SECONDS
          : state.trigger === "climb"
            ? CRUMBLE_CLIMB_SECONDS
            : CRUMBLE_TOP_MAXIMUM_SECONDS);
      if (!topReleased && !timerExpired) {
        return { ...state, phaseElapsed, returnElapsed };
      }

      events.push({ type: "collapse", platformIndex });
      return {
        ...state,
        phase: "gone",
        phaseElapsed: 0,
        trigger: null,
        returnElapsed: null,
      };
    }

    const phaseElapsed = state.phaseElapsed + dt;
    if (
      phaseElapsed < CRUMBLE_RESPAWN_SECONDS ||
      playerOverlapsPlatform(player, state.platform)
    ) {
      return { ...state, phaseElapsed, returnElapsed: null };
    }

    events.push({ type: "respawn", platformIndex });
    return {
      ...state,
      phase: "idle",
      phaseElapsed: 0,
      trigger: null,
      returnElapsed: 0,
    };
  });

  return { states: nextStates, events };
}

export function activeCrumbleSolids(
  states: readonly CrumblePlatformState[],
): readonly Rect[] {
  return states.flatMap((state) => (state.phase === "gone" ? [] : state.platform.tiles));
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}

function cubeIn(value: number): number {
  return value * value * value;
}

function cubeInOut(value: number): number {
  return value < 0.5
    ? 4 * value * value * value
    : 1 - Math.pow(-2 * value + 2, 3) / 2;
}

function bounceOut(value: number): number {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (value < 1 / d1) {
    return n1 * value * value;
  }
  if (value < 2 / d1) {
    const shifted = value - 1.5 / d1;
    return n1 * shifted * shifted + 0.75;
  }
  if (value < 2.5 / d1) {
    const shifted = value - 2.25 / d1;
    return n1 * shifted * shifted + 0.9375;
  }
  const shifted = value - 2.625 / d1;
  return n1 * shifted * shifted + 0.984375;
}

export function crumbleOutlineAlpha(state: CrumblePlatformState): number {
  if (state.phase === "gone") {
    return cubeInOut(clamp01(state.phaseElapsed / CRUMBLE_OUTLINE_FADE_SECONDS));
  }
  if (state.returnElapsed !== null) {
    return 1 - cubeInOut(clamp01(state.returnElapsed / CRUMBLE_OUTLINE_FADE_SECONDS));
  }
  return 0;
}

export function crumbleTileVisual(
  state: CrumblePlatformState,
  tileIndex: number,
): CrumbleTileVisual {
  const tile = state.platform.tiles[tileIndex];
  if (tile === undefined) {
    throw new RangeError(`Missing crumble tile ${tileIndex}`);
  }
  const delay = state.tileDelays[tileIndex] ?? 0;

  if (state.phase === "gone") {
    const elapsed = state.phaseElapsed - delay;
    if (elapsed < 0) {
      return { visible: true, alpha: 1, scale: 1, offsetY: 0, gray: true };
    }
    const progress = clamp01(elapsed / CRUMBLE_TILE_FALL_SECONDS);
    if (progress >= 1) {
      return { visible: false, alpha: 0, scale: 0.5, offsetY: 0, gray: true };
    }
    const column = Math.abs(Math.round(tile.x / tile.width));
    const distance = ((column * 7) % 3 + 1) * tile.height * 1.5;
    return {
      visible: true,
      alpha: 1 - progress,
      scale: 1 - progress * 0.5,
      offsetY: cubeIn(progress) * distance,
      gray: true,
    };
  }

  if (state.returnElapsed !== null) {
    const elapsed = state.returnElapsed - delay;
    if (elapsed < 0) {
      return { visible: false, alpha: 0, scale: 1, offsetY: 0, gray: false };
    }
    const progress = clamp01(elapsed / CRUMBLE_TILE_RETURN_SECONDS);
    return {
      visible: true,
      alpha: 1,
      scale: 1 + bounceOut(1 - progress) * 0.2,
      offsetY: 0,
      gray: false,
    };
  }

  return { visible: true, alpha: 1, scale: 1, offsetY: 0, gray: false };
}
