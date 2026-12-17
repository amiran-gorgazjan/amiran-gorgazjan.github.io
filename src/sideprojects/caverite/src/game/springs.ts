import type { Rect, SpringData, SpringDirection } from "@/levels";
import { rectsOverlap, type Solid } from "@/physics";
import {
  DEFAULT_PLAYER_CONFIG,
  type PlayerConfig,
  type PlayerState,
} from "@/player";

/** Upward bounce off a spring pad. Above jumpSpeed (200) like Celeste 140/105. */
export const SPRING_BOUNCE_SPEED = 280;
/** Down-dash super bounce. Above normal like Celeste 185/140. */
export const SPRING_SUPER_BOUNCE_SPEED = 400;
/** Sideways kick for left/right springs, plus the upward bias above. */
export const SPRING_SIDE_SPEED = 260;
/** Sideways kick when super-bouncing off a side spring. */
export const SPRING_SUPER_SIDE_SPEED = 320;
/** Retrigger guard so one landing bounces once and the pad can animate. */
export const SPRING_COOLDOWN_SECONDS = 0.25;
/** Compression-pop animation length. */
export const SPRING_ANIMATION_SECONDS = 0.3;

/** Spring pads are 2 blocks wide in their long axis. */
export const SPRING_LONG_TILES = 2;

export interface SpringState {
  readonly definition: SpringData;
  readonly cooldownRemaining: number;
  /** Time since the last bounce; null while idle. Drives the squash animation. */
  readonly bounceElapsed: number | null;
}

export interface SpringBounceEvent {
  readonly springIndex: number;
  readonly super: boolean;
  readonly direction: SpringDirection;
}

export interface SpringUpdate {
  readonly states: readonly SpringState[];
  readonly player: PlayerState;
  readonly events: readonly SpringBounceEvent[];
}

export function createSpringStates(
  definitions: readonly SpringData[],
): readonly SpringState[] {
  return definitions.map((definition) => ({
    definition,
    cooldownRemaining: 0,
    bounceElapsed: null,
  }));
}

export function resetSpringStates(
  states: readonly SpringState[],
): readonly SpringState[] {
  return states.map((state) => ({
    ...state,
    cooldownRemaining: 0,
    bounceElapsed: null,
  }));
}

/** True while the player is actively dashing with a downward component. */
export function isDashingDown(player: Readonly<PlayerState>): boolean {
  return player.dashTimeRemaining > 0 && player.dashDirection.y > 0;
}

function resizeBoundsPreservingBottom(
  bounds: Readonly<Rect>,
  width: number,
  height: number,
): Rect {
  return {
    x: bounds.x + (bounds.width - width) / 2,
    y: bounds.y + bounds.height - height,
    width,
    height,
  };
}

function canOccupy(bounds: Readonly<Rect>, solids: readonly Solid[]): boolean {
  return !solids.some((solid) => rectsOverlap(bounds, solid));
}

function bouncePlayerFromSpring(
  player: Readonly<PlayerState>,
  spring: Readonly<SpringData>,
  superBounce: boolean,
  solids: readonly Solid[],
  config: Readonly<PlayerConfig>,
): PlayerState {
  const upward = superBounce ? SPRING_SUPER_BOUNCE_SPEED : SPRING_BOUNCE_SPEED;
  const sideways = superBounce ? SPRING_SUPER_SIDE_SPEED : SPRING_SIDE_SPEED;

  let velocityX = player.velocity.x;
  const velocityY = -upward;
  let facing = player.facing;
  let bounds: Rect;
  if (spring.direction === "left") {
    velocityX = -sideways;
    facing = -1;
    bounds = {
      ...player.bounds,
      x: spring.x - player.bounds.width,
    };
  } else if (spring.direction === "right") {
    velocityX = sideways;
    facing = 1;
    bounds = {
      ...player.bounds,
      x: spring.x + spring.width,
    };
  } else {
    bounds = {
      ...player.bounds,
      y: spring.y - player.bounds.height,
    };
  }

  let rolling = player.rolling;
  let crouching = player.crouching;
  if (rolling || crouching) {
    const standing = resizeBoundsPreservingBottom(
      bounds,
      config.width,
      config.height,
    );
    if (canOccupy(standing, solids)) {
      rolling = false;
      crouching = false;
      bounds = standing;
    }
  }

  return {
    ...player,
    bounds,
    velocity: { x: velocityX, y: velocityY },
    facing,
    grounded: false,
    rolling,
    crouching,
    coyoteTimeRemaining: 0,
    jumpBufferTimeRemaining: 0,
    dashAvailable: true,
    dashDirection: { x: 0, y: 0 },
    dashTimeRemaining: 0,
    dashStartedCrouched: false,
    dashSliding: false,
    wallSlideDirection: 0,
    wallSlideTimeRemaining: config.wallSlideTime,
    forcedMoveX: 0,
    forcedMoveTimeRemaining: 0,
    climbDirection: 0,
    climbNoMoveTimeRemaining: 0,
    wallBoostDirection: 0,
    wallBoostTimeRemaining: 0,
    stamina: config.maximumStamina,
    footstepTimeRemaining: 0,
    iceGliding: false,
    inLeaves: false,
  };
}

/**
 * Springs are non-solid triggers: overlapping the pad bounces the player in
 * the pad's facing direction with upward momentum, refills dash + stamina,
 * and breaks the active dash. Dashing down into the pad super-charges it,
 * including when the pad is already compressing from a normal bounce.
 */
export function updateSprings(
  states: readonly SpringState[],
  dt: number,
  player: Readonly<PlayerState>,
  solids: readonly Solid[] = [],
  config: Readonly<PlayerConfig> = DEFAULT_PLAYER_CONFIG,
): SpringUpdate {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new RangeError("Spring dt must be a finite, non-negative value");
  }
  if (dt === 0 || player.flying) {
    return { states, player: { ...player }, events: [] };
  }

  const events: SpringBounceEvent[] = [];
  let nextPlayer: PlayerState = { ...player };
  let bounced = false;

  const nextStates = states.map((state, springIndex): SpringState => {
    const cooldownRemaining = Math.max(0, state.cooldownRemaining - dt);
    const bounceElapsed =
      state.bounceElapsed === null
        ? null
        : state.bounceElapsed + dt >= SPRING_ANIMATION_SECONDS
          ? null
          : state.bounceElapsed + dt;
    const overlapping = rectsOverlap(nextPlayer.bounds, state.definition);
    const superBounce = isDashingDown(nextPlayer);
    // A landing bounce starts cooldown so the pad is not retriggered every
    // frame. A down-dash during that window is the super-bounce upgrade, so
    // it must still fire — otherwise the dash carries through the non-solid
    // pad and the extra kick is lost.
    const canBounce =
      !bounced && overlapping && (cooldownRemaining <= 0 || superBounce);

    if (!canBounce) {
      return { ...state, cooldownRemaining, bounceElapsed };
    }

    nextPlayer = bouncePlayerFromSpring(
      nextPlayer,
      state.definition,
      superBounce,
      solids,
      config,
    );
    bounced = true;
    events.push({
      springIndex,
      super: superBounce,
      direction: state.definition.direction,
    });
    return {
      ...state,
      cooldownRemaining: SPRING_COOLDOWN_SECONDS,
      bounceElapsed: 0,
    };
  });

  return { states: nextStates, player: nextPlayer, events };
}

/** 0 at rest, 1 at full squash. Drives the wooden pad compression. */
export function springSquash(state: Readonly<SpringState>): number {
  if (state.bounceElapsed === null) {
    return 0;
  }
  const progress = Math.min(
    state.bounceElapsed / SPRING_ANIMATION_SECONDS,
    1,
  );
  return Math.sin(progress * Math.PI);
}
