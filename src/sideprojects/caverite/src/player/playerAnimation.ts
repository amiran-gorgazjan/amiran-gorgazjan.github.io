import {
  PLAYER_ANIMATION_FRAMES,
  type PlayerAnimationKey,
} from "@/player/playerSprites.generated";
import type { PlayerConfig, PlayerState } from "@/player/player";

/** Seconds the hurt recoil plays for before the pose returns to normal. */
export const PLAYER_HURT_DURATION = 0.35;
/** Horizontal speed below which a grounded player counts as standing still. */
const RUN_SPEED_THRESHOLD = 8;
/** Vertical speed above which a climbing player counts as moving. */
const CLIMB_SPEED_THRESHOLD = 6;
/** How long the launch pose holds before airborne frames take over. */
const LAUNCH_DURATION = 0.06;
const MINIMUM_TIME_SCALE = 0.55;
const MAXIMUM_TIME_SCALE = 1.8;

/**
 * Animation state the simulation does not track. Kickback has no counterpart
 * in `PlayerState` yet, so the hurt pose is driven from here; `airTime` exists
 * so the take-off frame can hold briefly before velocity picks the pose.
 */
export interface PlayerAnimationState {
  readonly hurtTimeRemaining: number;
  readonly airTime: number;
}

export interface PlayerAnimationSelection {
  readonly key: PlayerAnimationKey;
  /** Frames are authored facing right, so mirroring is the only flip needed. */
  readonly flipX: boolean;
  /**
   * Vertical mirror used to reuse the up and diagonal dash rows for downward
   * travel. Other poses always leave this false; their origin sits on the
   * hitbox floor, and flipping them would plant the character in the ceiling.
   */
  readonly flipY: boolean;
  /**
   * Frame offset within the animation to freeze on, or null to let it play.
   * Airborne and clinging poses read better when driven by velocity than by a
   * timer.
   */
  readonly heldFrame: number | null;
  readonly timeScale: number;
}

export function createPlayerAnimationState(): PlayerAnimationState {
  return { hurtTimeRemaining: 0, airTime: 0 };
}

export function advancePlayerAnimationState(
  animation: Readonly<PlayerAnimationState>,
  state: Readonly<PlayerState>,
  dt: number,
): PlayerAnimationState {
  return {
    hurtTimeRemaining: Math.max(0, animation.hurtTimeRemaining - dt),
    airTime: state.grounded ? 0 : animation.airTime + dt,
  };
}

export function triggerPlayerHurt(
  animation: Readonly<PlayerAnimationState>,
): PlayerAnimationState {
  return { ...animation, hurtTimeRemaining: PLAYER_HURT_DURATION };
}

function clampTimeScale(value: number): number {
  return Math.min(MAXIMUM_TIME_SCALE, Math.max(MINIMUM_TIME_SCALE, value));
}

function facingFlip(state: Readonly<PlayerState>): boolean {
  return state.facing === -1;
}

/** Spin direction has to match travel, so movement wins over facing. */
function travelFlip(state: Readonly<PlayerState>): boolean {
  if (Math.abs(state.velocity.x) > RUN_SPEED_THRESHOLD) {
    return state.velocity.x < 0;
  }
  return facingFlip(state);
}

/** Map the original 6 jump keys onto whatever pose count the sheet has. */
function jumpHeldFrame(originalIndex: number): number {
  const last = PLAYER_ANIMATION_FRAMES.jump.frameCount - 1;
  return Math.round((originalIndex / 5) * last);
}

function airborneFrame(
  animation: Readonly<PlayerAnimationState>,
  state: Readonly<PlayerState>,
  config: Readonly<PlayerConfig>,
): number {
  const speedY = state.velocity.y;
  if (animation.airTime < LAUNCH_DURATION && speedY < 0) {
    return 0;
  }
  if (speedY <= -0.7 * config.jumpSpeed) {
    return jumpHeldFrame(1);
  }
  if (speedY <= -0.25 * config.jumpSpeed) {
    return jumpHeldFrame(2);
  }
  if (speedY < 0.2 * config.maximumFallSpeed) {
    return jumpHeldFrame(3);
  }
  if (speedY < 0.7 * config.maximumFallSpeed) {
    return jumpHeldFrame(4);
  }
  return PLAYER_ANIMATION_FRAMES.jump.frameCount - 1;
}

function climbSelection(
  state: Readonly<PlayerState>,
  config: Readonly<PlayerConfig>,
  flipX: boolean,
): PlayerAnimationSelection {
  if (Math.abs(state.velocity.y) > CLIMB_SPEED_THRESHOLD) {
    const referenceSpeed =
      state.velocity.y < 0 ? config.climbUpSpeed : config.climbDownSpeed;
    return {
      key: "climb",
      flipX,
      flipY: false,
      heldFrame: null,
      timeScale: clampTimeScale(
        Math.abs(state.velocity.y) / referenceSpeed,
      ),
    };
  }
  return {
    key: "climbHang",
    flipX,
    flipY: false,
    heldFrame: null,
    timeScale: 1,
  };
}

/**
 * Eight-way dashes share three authored rows: horizontal, up, and up-right.
 * Left is `flipX`, down is `flipY`, and the other diagonals are both.
 */
function dashSelection(
  state: Readonly<PlayerState>,
): PlayerAnimationSelection {
  const { x, y } = state.dashDirection;
  const key: PlayerAnimationKey =
    x !== 0 && y !== 0 ? "dashDiagonal" : y !== 0 ? "dashUp" : "dash";
  return {
    key,
    flipX: x === 0 ? facingFlip(state) : x < 0,
    flipY: y > 0,
    heldFrame: null,
    timeScale: 1,
  };
}

/**
 * Maps simulation state onto one of the generated animations. Ordering is a
 * priority list: the states that override the player's silhouette come first.
 */
export function selectPlayerAnimation(
  animation: Readonly<PlayerAnimationState>,
  state: Readonly<PlayerState>,
  config: Readonly<PlayerConfig>,
): PlayerAnimationSelection {
  if (animation.hurtTimeRemaining > 0) {
    return {
      key: "hurt",
      flipX: facingFlip(state),
      flipY: false,
      heldFrame: null,
      timeScale: 1,
    };
  }
  if (state.rolling) {
    return {
      key: "roll",
      flipX: travelFlip(state),
      flipY: false,
      heldFrame: null,
      timeScale: clampTimeScale(Math.abs(state.velocity.x) / config.runSpeed),
    };
  }
  if (state.dashTimeRemaining > 0) {
    return dashSelection(state);
  }
  if (state.crouching) {
    const speedX = Math.abs(state.velocity.x);
    if (speedX > RUN_SPEED_THRESHOLD) {
      return {
        key: "crouchWalk",
        flipX: facingFlip(state),
        flipY: false,
        heldFrame: null,
        timeScale: clampTimeScale(speedX / config.crouchSpeed),
      };
    }
    return {
      key: "crouchIdle",
      flipX: facingFlip(state),
      flipY: false,
      heldFrame: null,
      timeScale: 1,
    };
  }
  if (state.climbDirection !== 0) {
    return climbSelection(state, config, state.climbDirection === -1);
  }
  if (state.wallSlideDirection !== 0) {
    return {
      key: "climbHang",
      flipX: state.wallSlideDirection === -1,
      flipY: false,
      heldFrame: null,
      timeScale: 1,
    };
  }
  if (!state.grounded) {
    return {
      key: "jump",
      flipX: facingFlip(state),
      flipY: false,
      heldFrame: airborneFrame(animation, state, config),
      timeScale: 1,
    };
  }
  const speedX = Math.abs(state.velocity.x);
  if (speedX > RUN_SPEED_THRESHOLD) {
    return {
      key: "run",
      flipX: facingFlip(state),
      flipY: false,
      heldFrame: null,
      timeScale: clampTimeScale(speedX / config.runSpeed),
    };
  }
  return {
    key: "idle",
    flipX: facingFlip(state),
    flipY: false,
    heldFrame: null,
    timeScale: 1,
  };
}
