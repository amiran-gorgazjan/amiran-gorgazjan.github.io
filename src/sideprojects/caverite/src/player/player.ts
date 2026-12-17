import { rectsOverlap, resolveAabbMove, type Solid } from "@/physics";
import type { PlayerEvent } from "@/player/events";
import {
  compactOverlapsLeaves,
  enterLeavesState,
  tryEnterLeaves,
  updatePlayerInLeaves,
} from "@/player/playerLeaves";
import type { Rect, Vec2 } from "@/types";

export type HorizontalDirection = -1 | 0 | 1;
export type FacingDirection = Exclude<HorizontalDirection, 0>;

export interface PlayerInput {
  /** Horizontal intent in the range [-1, 1]. */
  readonly moveX: number;
  /** Vertical intent in the range [-1, 1]; crouch/roll when grounded, travel in leaves. */
  readonly moveY: number;
  /** True only on the frame the jump control is pressed. */
  readonly jumpPressed: boolean;
  /** True only on the frame the dash control is pressed. */
  readonly dashPressed: boolean;
  /** True while the climb control is held. */
  readonly climbHeld: boolean;
}

export interface PlayerState {
  readonly bounds: Rect;
  readonly velocity: Vec2;
  readonly facing: FacingDirection;
  readonly grounded: boolean;
  /** True while using the compact rolling hitbox. */
  readonly rolling: boolean;
  /** True while using the compact crouching hitbox. */
  readonly crouching: boolean;
  readonly coyoteTimeRemaining: number;
  readonly jumpBufferTimeRemaining: number;
  readonly dashAvailable: boolean;
  readonly dashDirection: Vec2;
  readonly dashTimeRemaining: number;
  /** Whether the active grounded dash should produce Celeste's crouched super. */
  readonly dashStartedCrouched: boolean;
  /** Whether a grounded down-diagonal dash has converted into a dash slide. */
  readonly dashSliding: boolean;
  readonly wallSlideDirection: HorizontalDirection;
  readonly wallSlideTimeRemaining: number;
  readonly forcedMoveX: HorizontalDirection;
  readonly forcedMoveTimeRemaining: number;
  /** Wall being climbed; 0 when not climbing. */
  readonly climbDirection: HorizontalDirection;
  /** Grace period after grab begins before climb move / stamina drain. */
  readonly climbNoMoveTimeRemaining: number;
  /** After a neutral climb-jump, pressing away refunds stamina (Celeste wall-boost). */
  readonly wallBoostDirection: HorizontalDirection;
  readonly wallBoostTimeRemaining: number;
  readonly stamina: number;
  /** Time until the next run or climb footstep event. */
  readonly footstepTimeRemaining: number;
  /** True while grounded ice momentum is carrying the player without input. */
  readonly iceGliding: boolean;
  /** True during noclip flight; skips gravity, collision, and fall audio. */
  readonly flying: boolean;
  /** True while occupying tree-leaf tiles. */
  readonly inLeaves: boolean;
}

export interface PlayerUpdateResult {
  readonly state: PlayerState;
  readonly events: readonly PlayerEvent[];
  /**
   * Snapped pre-move bounds touching the wall jumped off, for crumble triggers.
   * Present only on the frame a wall-jump or climb-jump occurs, so walls that
   * were within `wallJumpCheckDistance` still crumble even though the jump
   * carries the player away before the post-move bounds ever touch them.
   */
  readonly wallJumpContact?: Rect;
}

export interface PlayerConfig {
  readonly width: number;
  readonly height: number;
  /** Compact rolling height; width stays `width`. */
  readonly rollSize: number;
  /** Compact crouching height; width stays `width`. */
  readonly crouchSize: number;
  /** Horizontal deceleration while rolling on normal ground. */
  readonly rollDeceleration: number;
  readonly runSpeed: number;
  /** Speed while noclip-flying; no gravity and no collision. */
  readonly flySpeed: number;
  /** Maximum horizontal speed while crouching and roll-to-crouch threshold. */
  readonly crouchSpeed: number;
  /** Eight-way travel speed while occupying tree leaves. Between crouch and run. */
  readonly leafSpeed: number;
  /** Horizontal deceleration after movement input is released in air. */
  readonly airFriction: number;
  readonly jumpSpeed: number;
  readonly gravity: number;
  readonly maximumFallSpeed: number;
  readonly coyoteTime: number;
  readonly jumpBufferTime: number;
  readonly dashSpeed: number;
  /** Speed set when the dash ends (horizontal/upward dashes only). */
  readonly endDashSpeed: number;
  /** Multiplier applied to upward velocity component at dash end. */
  readonly endDashUpMult: number;
  readonly dashDuration: number;
  /** Horizontal speed multiplier for Celeste's grounded diagonal dash slide. */
  readonly dodgeSlideSpeedMultiplier: number;
  /** Horizontal velocity assigned by a grounded horizontal dash-jump. */
  readonly superJumpHorizontalSpeed: number;
  /** Celeste's crouched-super (hyper) horizontal multiplier. */
  readonly hyperJumpHorizontalMultiplier: number;
  /** Celeste's crouched-super (hyper) vertical multiplier. */
  readonly hyperJumpVerticalMultiplier: number;
  /** Deceleration rate when speed exceeds runSpeed and holding same direction. */
  readonly runReduce: number;
  /** Multiplier for runReduce (and other acceleration) when airborne. */
  readonly airMult: number;
  readonly wallJumpCheckDistance: number;
  readonly wallSlideCheckDistance: number;
  readonly wallJumpHorizontalSpeed: number;
  readonly wallJumpForceTime: number;
  readonly wallSlideTime: number;
  readonly wallSlideInitialMaximumFallSpeed: number;
  /** Celeste ClimbMaxStamina. */
  readonly maximumStamina: number;
  /** Celeste ClimbStillCost (stamina / second while holding still). */
  readonly climbStillCostRate: number;
  /** Celeste ClimbUpCost (stamina / second while climbing up). */
  readonly climbUpCostRate: number;
  /** Celeste ClimbJumpCost (flat cost per climb-jump). */
  readonly climbJumpCost: number;
  /** Celeste ClimbTiredThreshold; cannot start a new grab below this. */
  readonly climbTiredThreshold: number;
  readonly climbUpSpeed: number;
  readonly climbDownSpeed: number;
  readonly climbAccel: number;
  /** Multiplier applied to vertical speed on the frame grab begins. */
  readonly climbGrabYMult: number;
  /** Celeste ClimbNoMoveTime; pause climb move and stamina drain after grab. */
  readonly climbNoMoveTime: number;
  /** Window to convert a neutral climb-jump into a free wall-jump. */
  readonly climbJumpBoostTime: number;
  /** Horizontal acceleration while standing on an Ice Block. */
  readonly iceAcceleration: number;
  /** Horizontal deceleration with no input while standing on an Ice Block. */
  readonly iceFriction: number;
  /** Seconds between footsteps at runSpeed; cadence scales with ground speed. */
  readonly footstepInterval: number;
  /** Seconds between footstep events while climbing up or down. */
  readonly climbFootstepInterval: number;
}

export const DEFAULT_PLAYER_CONFIG: Readonly<PlayerConfig> = {
  // Celeste standing hitbox is 8×11 on 8×8 tiles. Height is doubled for
  // 16×16 tiles; width and compact height are 14 so the hitbox sits inside
  // a tile.
  width: 14,
  height: 22,
  rollSize: 14,
  crouchSize: 14,
  // Coasts from dash speed to rest in 1.2s, covering about 144px.
  rollDeceleration: 50,
  runSpeed: 135,
  flySpeed: 270,
  crouchSpeed: 135 / 2,
  leafSpeed: (135 + 135 / 2) / 2,
  // Celeste RunAccel (1000) multiplied by AirMult (0.65).
  airFriction: 650,
  jumpSpeed: 180,
  gravity: 600,
  maximumFallSpeed: 240,
  coyoteTime: 0.1,
  jumpBufferTime: 0.1,
  // A 48px burst crosses 3 16px tiles (Celeste DashTime is 0.15).
  dashSpeed: 240,
  endDashSpeed: 205,
  endDashUpMult: 0.75,
  dashDuration: 0.2,
  dodgeSlideSpeedMultiplier: 1.2,
  // Celeste's super is 260 / 240 of dash speed; dash speed is already
  // expressed in this project's 16px-tile movement scale.
  superJumpHorizontalSpeed: 260,
  hyperJumpHorizontalMultiplier: 1.25,
  hyperJumpVerticalMultiplier: 0.5,
  runReduce: 400,
  airMult: 0.65,
  wallJumpCheckDistance: 3,
  wallSlideCheckDistance: 1,
  wallJumpHorizontalSpeed: 130,
  wallJumpForceTime: 0.16,
  wallSlideTime: 1.2,
  wallSlideInitialMaximumFallSpeed: 15,
  // Celeste Player.cs climb stamina constants.
  maximumStamina: 110,
  climbStillCostRate: 100 / 10,
  climbUpCostRate: 100 / 2.2,
  climbJumpCost: 110 / 4,
  climbTiredThreshold: 20,
  climbUpSpeed: 45,
  climbDownSpeed: 80,
  climbAccel: 900,
  climbGrabYMult: 0.2,
  climbNoMoveTime: 0.1,
  climbJumpBoostTime: 0.2,
  iceAcceleration: 450,
  iceFriction: 45,
  footstepInterval: 0.22,
  climbFootstepInterval: 0.4,
};

export function createPlayerState(
  position: Vec2,
  config: Readonly<PlayerConfig> = DEFAULT_PLAYER_CONFIG,
): PlayerState {
  return {
    bounds: {
      x: position.x,
      y: position.y,
      width: config.width,
      height: config.height,
    },
    velocity: { x: 0, y: 0 },
    facing: 1,
    grounded: false,
    rolling: false,
    crouching: false,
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
    flying: false,
    inLeaves: false,
  };
}

/**
 * Celeste CheckStamina: while the wall-boost window is open, treat stamina as if
 * the climb-jump cost were already refunded for tired checks.
 */
export function checkStamina(
  state: Readonly<Pick<PlayerState, "stamina" | "wallBoostTimeRemaining">>,
  config: Readonly<PlayerConfig> = DEFAULT_PLAYER_CONFIG,
): number {
  if (state.wallBoostTimeRemaining > 0) {
    return state.stamina + config.climbJumpCost;
  }
  return state.stamina;
}

/** Celeste IsTired: cannot start a new grab while CheckStamina is below threshold. */
export function isTired(
  state: Readonly<Pick<PlayerState, "stamina" | "wallBoostTimeRemaining">>,
  config: Readonly<PlayerConfig> = DEFAULT_PLAYER_CONFIG,
): boolean {
  return checkStamina(state, config) < config.climbTiredThreshold;
}

function clampHorizontalInput(value: number): number {
  return Math.min(Math.max(value, -1), 1);
}

function horizontalDirection(value: number): HorizontalDirection {
  return value < 0 ? -1 : value > 0 ? 1 : 0;
}

function dashDirection(
  moveX: number,
  moveY: number,
  facing: FacingDirection,
): Vec2 {
  const x = horizontalDirection(clampHorizontalInput(moveX));
  const y = horizontalDirection(clampHorizontalInput(moveY));
  if (x === 0 && y === 0) {
    return { x: facing, y: 0 };
  }

  const magnitude = Math.hypot(x, y);
  return { x: x / magnitude, y: y / magnitude };
}

function decreaseTimer(value: number, dt: number): number {
  return Math.max(0, value - dt);
}

function approach(value: number, target: number, amount: number): number {
  if (value < target) {
    return Math.min(value + amount, target);
  }
  return Math.max(value - amount, target);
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

function resizeToCompact(
  bounds: Readonly<Rect>,
  height: number,
  config: Readonly<PlayerConfig>,
): Rect {
  return resizeBoundsPreservingBottom(bounds, config.width, height);
}

function canOccupy(bounds: Readonly<Rect>, solids: readonly Solid[]): boolean {
  return !solids.some((solid) => rectsOverlap(bounds, solid));
}

function verticalOverlap(first: Rect, second: Rect): number {
  return (
    Math.min(first.y + first.height, second.y + second.height) -
    Math.max(first.y, second.y)
  );
}

function hasWallOverlap(probe: Rect, solid: Solid): boolean {
  return rectsOverlap(probe, solid) && verticalOverlap(probe, solid) > 1;
}

function horizontalOverlap(first: Rect, second: Rect): number {
  return (
    Math.min(first.x + first.width, second.x + second.width) -
    Math.max(first.x, second.x)
  );
}

function hasGroundOverlap(probe: Rect, solid: Solid): boolean {
  return rectsOverlap(probe, solid) && horizontalOverlap(probe, solid) > 1;
}

/**
 * Checks for walls after shifting the player bounds horizontally.
 * More than one pixel of vertical overlap avoids treating floor and ceiling
 * corners as walls.
 */
export function probeWall(
  bounds: Readonly<Rect>,
  direction: Exclude<HorizontalDirection, 0>,
  distance: number,
  solids: readonly Solid[],
): boolean {
  const probe = { ...bounds, x: bounds.x + direction * distance };
  return solids.some((solid) => hasWallOverlap(probe, solid));
}

/** Checks for supporting terrain after shifting the player bounds downward. */
export function probeGround(
  bounds: Readonly<Rect>,
  distance: number,
  solids: readonly Solid[],
): boolean {
  const probe = { ...bounds, y: bounds.y + distance };
  return solids.some((solid) => hasGroundOverlap(probe, solid));
}

/**
 * Like probeGround, but counts any horizontal support. Used for ice friction so
 * momentum is not zeroed on the ≤1px ledge lip that corner-rejection ignores.
 */
function probeIceSupport(
  bounds: Readonly<Rect>,
  solids: readonly Solid[],
): boolean {
  const probe = { ...bounds, y: bounds.y + 1 };
  return solids.some(
    (solid) => rectsOverlap(probe, solid) && horizontalOverlap(probe, solid) > 0,
  );
}

function contactedWallDirection(
  bounds: Readonly<Rect>,
  distance: number,
  solids: readonly Solid[],
  preferredDirection: HorizontalDirection = 0,
): HorizontalDirection {
  if (
    preferredDirection !== 0 &&
    probeWall(bounds, preferredDirection, distance, solids)
  ) {
    return preferredDirection;
  }
  if (probeWall(bounds, -1, distance, solids)) {
    return -1;
  }
  return probeWall(bounds, 1, distance, solids) ? 1 : 0;
}

/** Gap at or below this counts as already touching (matches crumble epsilon). */
const WALL_SNAP_TOUCH_EPSILON = 0.01;

/**
 * Snaps bounds horizontally to touch the closest wall in `direction` that the
 * wall-jump probe overlaps. Returns a copy of `bounds` when no wall is found,
 * when already overlapping (abnormal spawn), or when the snapped position
 * would overlap another solid. Vertical position is preserved, so the
 * >1px vertical overlap that qualified the wall is unchanged.
 */
export function snapBoundsToWall(
  bounds: Readonly<Rect>,
  direction: Exclude<HorizontalDirection, 0>,
  distance: number,
  solids: readonly Solid[],
): Rect {
  const probe = { ...bounds, x: bounds.x + direction * distance };
  let bestX: number | null = null;
  let bestGap = Infinity;
  for (const solid of solids) {
    if (!hasWallOverlap(probe, solid)) {
      continue;
    }
    const candidateX =
      direction === 1 ? solid.x - bounds.width : solid.x + solid.width;
    const gap =
      direction === 1 ? candidateX - bounds.x : bounds.x - candidateX;
    if (gap < 0 || gap >= distance || gap >= bestGap) {
      continue;
    }
    bestGap = gap;
    bestX = candidateX;
  }
  if (bestX === null) {
    return { ...bounds };
  }
  const snapped = { ...bounds, x: bestX };
  if (!canOccupy(snapped, solids)) {
    return { ...bounds };
  }
  return snapped;
}

function assertPlayerUpdateDt(dt: number): void {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new RangeError("Player update dt must be a finite, non-negative value");
  }
}

/**
 * Noclip flight: WASD-style `moveX`/`moveY` at `flySpeed`, no gravity or solids.
 * Clears dash, climb, crouch, leaf occupancy, and related timers so gameplay resumes cleanly.
 */
export function updatePlayerFly(
  state: Readonly<PlayerState>,
  dt: number,
  input: Readonly<PlayerInput>,
  config: Readonly<PlayerConfig> = DEFAULT_PLAYER_CONFIG,
): PlayerUpdateResult {
  assertPlayerUpdateDt(dt);
  if (dt === 0) {
    return { state, events: [] };
  }

  const events: PlayerEvent[] = [];
  const standingBounds = resizeBoundsPreservingBottom(
    state.bounds,
    config.width,
    config.height,
  );
  const moveX = clampHorizontalInput(input.moveX);
  const moveY = clampHorizontalInput(input.moveY);
  const magnitude = Math.hypot(moveX, moveY);
  const velocity =
    magnitude === 0
      ? { x: 0, y: 0 }
      : {
          x: (moveX / magnitude) * config.flySpeed,
          y: (moveY / magnitude) * config.flySpeed,
        };
  const facing: FacingDirection =
    moveX < 0 ? -1 : moveX > 0 ? 1 : state.facing;
  const nextState: PlayerState = {
    bounds: {
      ...standingBounds,
      x: standingBounds.x + velocity.x * dt,
      y: standingBounds.y + velocity.y * dt,
    },
    velocity,
    facing,
    grounded: false,
    rolling: false,
    crouching: false,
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
    flying: true,
    inLeaves: false,
  };
  pushIceGlideTransition(events, state.iceGliding, false);
  pushWallSlideTransition(events, state.wallSlideDirection !== 0, false);
  pushAirWindTransition(
    events,
    isTerminalFalling(state, config.maximumFallSpeed),
    false,
  );

  return { state: nextState, events };
}

/**
 * Advances immutable player state by `dt` seconds using custom AABB solids.
 * Call from a fixed-step loop and render `next.state.bounds` with Phaser.
 * Discrete gameplay events (jumps, dash, land, …) are returned for adapters
 * such as audio — the simulation itself stays Phaser-free.
 *
 * `leafTiles` are occupancy volumes, not solids: the player enters them from
 * any side, travels at `leafSpeed`, and leaves with the same velocity.
 * Entering refills dash; it can be used after exiting, not while inside.
 */
export function updatePlayer(
  state: Readonly<PlayerState>,
  dt: number,
  input: Readonly<PlayerInput>,
  solids: readonly Solid[],
  config: Readonly<PlayerConfig> = DEFAULT_PLAYER_CONFIG,
  iceBlocks: readonly Solid[] = [],
  leafTiles: readonly Solid[] = [],
): PlayerUpdateResult {
  assertPlayerUpdateDt(dt);
  if (dt === 0) {
    return { state, events: [] };
  }

  if (state.inLeaves) {
    return updatePlayerInLeaves(state, dt, input, solids, leafTiles, config);
  }
  if (leafTiles.length > 0 && compactOverlapsLeaves(state.bounds, leafTiles, config)) {
    const entered = enterLeavesState(state, config, leafTiles);
    const events: PlayerEvent[] = [];
    if (state.wallSlideDirection !== 0) {
      events.push("wallSlideStop");
    }
    if (state.iceGliding) {
      events.push("iceGlideStop");
    }
    if (isTerminalFalling(state, config.maximumFallSpeed)) {
      events.push("airWindStop");
    }
    const moved = updatePlayerInLeaves(
      entered,
      dt,
      input,
      solids,
      leafTiles,
      config,
    );
    return { state: moved.state, events: [...events, ...moved.events] };
  }

  const result = updatePlayerLocomotion(
    state,
    dt,
    input,
    solids,
    config,
    iceBlocks,
  );
  const entered = tryEnterLeaves(state, result, leafTiles, config);
  return entered ?? result;
}

function updatePlayerLocomotion(
  state: Readonly<PlayerState>,
  dt: number,
  input: Readonly<PlayerInput>,
  solids: readonly Solid[],
  config: Readonly<PlayerConfig>,
  iceBlocks: readonly Solid[],
): PlayerUpdateResult {
  assertPlayerUpdateDt(dt);
  if (dt === 0) {
    return { state, events: [] };
  }

  const events: PlayerEvent[] = [];
  let coyoteTimeRemaining = decreaseTimer(
    state.coyoteTimeRemaining,
    dt,
  );
  let jumpBufferTimeRemaining = decreaseTimer(
    state.jumpBufferTimeRemaining,
    dt,
  );
  if (input.jumpPressed) {
    jumpBufferTimeRemaining = config.jumpBufferTime;
  }
  const inputDirection = horizontalDirection(
    clampHorizontalInput(input.moveX),
  );
  const holdingDown =
    horizontalDirection(clampHorizontalInput(input.moveY)) > 0;
  const startsGroundRoll =
    !state.rolling &&
    !state.crouching &&
    holdingDown &&
    state.grounded &&
    Math.abs(state.velocity.x) > config.crouchSpeed;
  const facing: FacingDirection =
    state.rolling || startsGroundRoll || inputDirection === 0
      ? state.facing
      : inputDirection;
  // Any supporting overlap (not the >1px probe used for corner rejection) so
  // ice friction keeps applying through the ledge lip until AABB leaves the floor.
  const standingOnIce = probeIceSupport(state.bounds, iceBlocks);
  let dashAvailable =
    state.dashTimeRemaining > 0
      ? state.dashAvailable
      : state.grounded || state.dashAvailable;
  let currentDashDirection = state.dashDirection;
  let dashTimeRemaining = state.dashTimeRemaining;
  let dashStartedCrouched = state.dashStartedCrouched;
  let dashSliding = state.dashSliding;
  let dashBounds = state.bounds;
  let dashKeepsCrouch = state.crouching;
  if (input.dashPressed && dashAvailable) {
    const compact = state.rolling || state.crouching;
    const standingBounds = compact
      ? resizeBoundsPreservingBottom(
          state.bounds,
          config.width,
          config.height,
        )
      : state.bounds;
    if (!state.rolling || canOccupy(standingBounds, solids)) {
      currentDashDirection = dashDirection(input.moveX, input.moveY, facing);
      dashTimeRemaining = config.dashDuration;
      dashAvailable = false;
      dashStartedCrouched =
        state.grounded &&
        (compact ||
          (currentDashDirection.x !== 0 && currentDashDirection.y > 0));
      dashSliding = false;
      if (state.rolling || canOccupy(standingBounds, solids)) {
        dashBounds = standingBounds;
        dashKeepsCrouch = false;
      }
      events.push("dash");
    }
  }

  const continuesWallSlide =
    dashTimeRemaining === 0 &&
    state.wallSlideDirection !== 0 &&
    inputDirection === state.wallSlideDirection &&
    !state.grounded &&
    state.velocity.y >= 0 &&
    probeWall(
      state.bounds,
      state.wallSlideDirection,
      config.wallSlideCheckDistance,
      solids,
    ) &&
    !probeWall(
      state.bounds,
      state.wallSlideDirection,
      config.wallSlideCheckDistance,
      iceBlocks,
    );
  let wallSlideTimeRemaining =
    continuesWallSlide
      ? decreaseTimer(state.wallSlideTimeRemaining, dt)
      : state.wallSlideTimeRemaining;
  let forcedMoveTimeRemaining = decreaseTimer(
    state.forcedMoveTimeRemaining,
    dt,
  );
  let forcedMoveX: HorizontalDirection =
    forcedMoveTimeRemaining > 0 ? state.forcedMoveX : 0;
  let stamina = state.grounded ? config.maximumStamina : state.stamina;
  let wallBoostTimeRemaining = decreaseTimer(
    state.wallBoostTimeRemaining,
    dt,
  );
  let wallBoostDirection: HorizontalDirection =
    wallBoostTimeRemaining > 0 ? state.wallBoostDirection : 0;

  if (state.grounded) {
    coyoteTimeRemaining = config.coyoteTime;
  }

  if (dashTimeRemaining > 0) {
    const supportedAtDashStart =
      state.grounded || probeGround(dashBounds, 1, solids);
    if (
      supportedAtDashStart &&
      currentDashDirection.x !== 0 &&
      currentDashDirection.y > 0
    ) {
      currentDashDirection = {
        x: horizontalDirection(currentDashDirection.x),
        y: 0,
      };
      dashSliding = true;
    }
    if (supportedAtDashStart) {
      coyoteTimeRemaining = config.coyoteTime;
    }
    if (supportedAtDashStart && holdingDown) {
      dashBounds = resizeToCompact(dashBounds, config.crouchSize, config);
      dashKeepsCrouch = true;
    }
    const standingDashBounds = resizeBoundsPreservingBottom(
      dashBounds,
      config.width,
      config.height,
    );
    const canStandForDashJump =
      dashBounds.width === config.width &&
      dashBounds.height === config.height
        ? true
        : canOccupy(standingDashBounds, solids);
    const horizontalDash = currentDashDirection.y === 0;
    const crouchedSuper =
      dashStartedCrouched && currentDashDirection.x !== 0;
    if (
      jumpBufferTimeRemaining > 0 &&
      coyoteTimeRemaining > 0 &&
      canStandForDashJump &&
      (horizontalDash || crouchedSuper)
    ) {
      const jumpFacing: FacingDirection =
        currentDashDirection.x < 0
          ? -1
          : currentDashDirection.x > 0
            ? 1
            : facing;
      let velocityX = config.superJumpHorizontalSpeed * jumpFacing;
      let velocityY = -config.jumpSpeed;
      if (crouchedSuper) {
        velocityX *= config.hyperJumpHorizontalMultiplier;
        velocityY *= config.hyperJumpVerticalMultiplier;
      }
      const movement = resolveAabbMove(
        standingDashBounds,
        { x: velocityX * dt, y: velocityY * dt },
        solids,
      );
      if (movement.collisions.left || movement.collisions.right) {
        velocityX = 0;
      }
      if (movement.collisions.up || movement.collisions.down) {
        velocityY = 0;
      }
      const dashJumpState = {
        bounds: movement.rect,
        velocity: { x: velocityX, y: velocityY },
        facing: jumpFacing,
        grounded: false,
        rolling: false,
        crouching: false,
        coyoteTimeRemaining: 0,
        jumpBufferTimeRemaining: 0,
        dashAvailable,
        dashDirection: { x: 0, y: 0 },
        dashTimeRemaining: 0,
        dashStartedCrouched: false,
        dashSliding: false,
        wallSlideDirection: 0 as const,
        wallSlideTimeRemaining,
        forcedMoveX: 0 as const,
        forcedMoveTimeRemaining: 0,
        climbDirection: 0 as const,
        climbNoMoveTimeRemaining: 0,
        wallBoostDirection: 0 as const,
        wallBoostTimeRemaining: 0,
        stamina,
        footstepTimeRemaining: 0,
        iceGliding: false,
        flying: false,
        inLeaves: false,
      };
      events.push("jump");
      pushWallSlideTransition(
        events,
        state.wallSlideDirection !== 0,
        false,
      );
      pushIceGlideTransition(events, state.iceGliding, false);
      pushAirWindTransition(
        events,
        isTerminalFalling(state, config.maximumFallSpeed),
        false,
      );
      return {
        state: dashJumpState,
        events,
      };
    }

    const dashSlideSpeed =
      config.dashSpeed *
      Math.SQRT1_2 *
      config.dodgeSlideSpeedMultiplier;
    const activeDashSpeed = dashSliding ? dashSlideSpeed : config.dashSpeed;
    let velocityX = currentDashDirection.x * activeDashSpeed;
    let velocityY = currentDashDirection.y * activeDashSpeed;
    const dashStepTime = Math.min(dt, dashTimeRemaining);
    const movement = resolveAabbMove(
      dashBounds,
      {
        x: velocityX * dashStepTime,
        y: velocityY * dashStepTime,
      },
      solids,
    );
    const horizontalCollision =
      movement.collisions.left || movement.collisions.right;
    const verticalCollision =
      movement.collisions.up || movement.collisions.down;

    if (horizontalCollision) {
      velocityX = 0;
    }
    if (verticalCollision) {
      velocityY = 0;
    }
    if (
      !dashSliding &&
      currentDashDirection.x !== 0 &&
      currentDashDirection.y > 0 &&
      movement.collisions.down
    ) {
      currentDashDirection = {
        x: horizontalDirection(currentDashDirection.x),
        y: 0,
      };
      dashSliding = true;
      velocityX *= config.dodgeSlideSpeedMultiplier;
    }

    dashTimeRemaining = decreaseTimer(dashTimeRemaining, dt);
    const dashFullyBlocked =
      (currentDashDirection.y === 0 && horizontalCollision) ||
      (currentDashDirection.x === 0 && verticalCollision) ||
      (horizontalCollision && verticalCollision);
    if (dashFullyBlocked) {
      dashTimeRemaining = 0;
    }

    if (dashTimeRemaining === 0 && currentDashDirection.y <= 0) {
      const endScale =
        config.endDashSpeed /
        (dashSliding ? dashSlideSpeed : config.dashSpeed);
      if (velocityX !== 0) velocityX *= endScale;
      if (velocityY !== 0) velocityY *= endScale;
      if (velocityY < 0) velocityY *= config.endDashUpMult;
    }

    const supported =
      movement.collisions.down || probeGround(movement.rect, 1, solids);
    const finishesCompact =
      dashTimeRemaining === 0 && supported && holdingDown;
    const rolling =
      finishesCompact && Math.abs(velocityX) > config.crouchSpeed;
    let crouching =
      (finishesCompact && !rolling) ||
      (dashKeepsCrouch && (dashTimeRemaining > 0 || holdingDown));
    let bounds = rolling
      ? resizeToCompact(movement.rect, config.rollSize, config)
      : crouching
        ? resizeToCompact(movement.rect, config.crouchSize, config)
        : movement.rect;
    if (
      state.crouching &&
      dashTimeRemaining === 0 &&
      !holdingDown &&
      !rolling
    ) {
      const standingBounds = resizeBoundsPreservingBottom(
        movement.rect,
        config.width,
        config.height,
      );
      if (canOccupy(standingBounds, solids)) {
        crouching = false;
        bounds = standingBounds;
      } else {
        crouching = true;
      }
    }
    const grounded = supported;
    if (movement.collisions.down) {
      if (dashTimeRemaining === 0) {
        dashAvailable = true;
      }
      wallSlideTimeRemaining = config.wallSlideTime;
      stamina = config.maximumStamina;
      if (!state.grounded) {
        events.push("land");
      }
    }

    const dashState = {
      bounds,
      velocity: { x: velocityX, y: velocityY },
      facing,
      grounded,
      rolling,
      crouching,
      coyoteTimeRemaining,
      jumpBufferTimeRemaining,
      dashAvailable,
      dashDirection:
        dashTimeRemaining > 0
          ? currentDashDirection
          : { x: 0, y: 0 },
      dashTimeRemaining,
      dashStartedCrouched:
        dashTimeRemaining > 0 ? dashStartedCrouched : false,
      dashSliding: dashTimeRemaining > 0 && dashSliding,
      wallSlideDirection: 0 as const,
      wallSlideTimeRemaining,
      forcedMoveX: 0 as const,
      forcedMoveTimeRemaining: 0,
      climbDirection: 0 as const,
      climbNoMoveTimeRemaining: 0,
      wallBoostDirection: 0 as const,
      wallBoostTimeRemaining: 0,
      stamina,
      footstepTimeRemaining: 0,
      iceGliding: false,
      flying: false,
      inLeaves: false,
    };
    pushWallSlideTransition(events, state.wallSlideDirection !== 0, false);
    pushIceGlideTransition(events, state.iceGliding, false);
    pushAirWindTransition(
      events,
      isTerminalFalling(state, config.maximumFallSpeed),
      isTerminalFalling(dashState, config.maximumFallSpeed),
    );

    return {
      state: dashState,
      events,
    };
  }

  // Celeste wall-boost: press away after a neutral climb-jump to refund stamina.
  if (wallBoostTimeRemaining > 0 && inputDirection === wallBoostDirection) {
    forcedMoveX = wallBoostDirection;
    forcedMoveTimeRemaining = config.wallJumpForceTime;
    stamina = Math.min(
      config.maximumStamina,
      stamina + config.climbJumpCost,
    );
    wallBoostDirection = 0;
    wallBoostTimeRemaining = 0;
    events.push("wallBoost");
  }

  const moveX = clampHorizontalInput(input.moveX);
  const moveY = horizontalDirection(clampHorizontalInput(input.moveY));
  const wallJumpDirection = contactedWallDirection(
    state.bounds,
    config.wallJumpCheckDistance,
    solids,
    inputDirection,
  );
  const wallJumpingFromIce =
    wallJumpDirection !== 0 &&
    probeWall(
      state.bounds,
      wallJumpDirection,
      config.wallJumpCheckDistance,
      iceBlocks,
    );
  let jumped = false;
  let wallJumped = false;
  let climbJumped = false;
  let velocityY = state.velocity.y;

  if (jumpBufferTimeRemaining > 0 && coyoteTimeRemaining > 0) {
    velocityY = -config.jumpSpeed;
    coyoteTimeRemaining = 0;
    jumpBufferTimeRemaining = 0;
    jumped = true;
  } else if (
    jumpBufferTimeRemaining > 0 &&
    !state.grounded &&
    wallJumpDirection !== 0
  ) {
    const awayFromWall: FacingDirection =
      wallJumpDirection === -1 ? 1 : -1;
    const holdingAway = inputDirection === awayFromWall;
    const climbJumpAllowed =
      !state.rolling &&
      input.climbHeld &&
      !wallJumpingFromIce &&
      stamina > 0 &&
      !holdingAway &&
      (state.climbDirection !== 0 ||
        state.facing === wallJumpDirection ||
        inputDirection === wallJumpDirection);

    velocityY = -config.jumpSpeed;
    jumpBufferTimeRemaining = 0;
    wallSlideTimeRemaining = config.wallSlideTime;
    jumped = true;

    if (climbJumpAllowed) {
      climbJumped = true;
      stamina = Math.max(0, stamina - config.climbJumpCost);
      if (inputDirection === 0) {
        wallBoostDirection = awayFromWall;
        wallBoostTimeRemaining = config.climbJumpBoostTime;
      } else {
        wallBoostDirection = 0;
        wallBoostTimeRemaining = 0;
      }
      forcedMoveX = 0;
      forcedMoveTimeRemaining = 0;
    } else {
      wallJumped = true;
      wallBoostDirection = 0;
      wallBoostTimeRemaining = 0;
      if (inputDirection !== 0) {
        forcedMoveX = awayFromWall;
        forcedMoveTimeRemaining = config.wallJumpForceTime;
      } else {
        forcedMoveX = 0;
        forcedMoveTimeRemaining = 0;
      }
    }
  }

  if (climbJumped) {
    events.push("climbJump");
  } else if (wallJumped) {
    events.push("wallJump");
  } else if (jumped) {
    events.push("jump");
  }

  const wallJumpMoveX: HorizontalDirection =
    wallJumpDirection === -1 ? 1 : -1;
  const usesCrouchMovement =
    state.crouching ||
    (!state.rolling &&
      !startsGroundRoll &&
      holdingDown &&
      state.grounded);
  const movementSpeed =
    usesCrouchMovement
      ? config.crouchSpeed
      : config.runSpeed;
  const iceTargetSpeed = moveX * movementSpeed;
  const iceAcceleration =
    moveX === 0 ? config.iceFriction : config.iceAcceleration;
  let velocityX = wallJumped
    ? wallJumpMoveX * config.wallJumpHorizontalSpeed
    : climbJumped
      ? 0
      : forcedMoveTimeRemaining > 0
        ? forcedMoveX * config.wallJumpHorizontalSpeed
        : state.rolling || startsGroundRoll
          ? state.grounded && !jumped
            ? approach(
                state.velocity.x,
                0,
                (standingOnIce
                  ? config.iceFriction
                  : config.rollDeceleration) * dt,
              )
            : state.velocity.x
        : standingOnIce
          ? usesCrouchMovement
            ? Math.min(
                Math.max(
                  approach(
                    state.velocity.x,
                    iceTargetSpeed,
                    iceAcceleration * dt,
                  ),
                  -movementSpeed,
                ),
                movementSpeed,
              )
            : approach(
                state.velocity.x,
                iceTargetSpeed,
                iceAcceleration * dt,
              )
          : Math.abs(state.velocity.x) > movementSpeed &&
              moveX !== 0 &&
              Math.sign(state.velocity.x) === Math.sign(moveX)
            ? approach(
                state.velocity.x,
                moveX * movementSpeed,
                config.runReduce *
                  (state.grounded && !jumped ? 1 : config.airMult) *
                  dt,
              )
            : (!state.grounded || jumped) && moveX === 0
              ? approach(state.velocity.x, 0, config.airFriction * dt)
              : iceTargetSpeed;

  const slideWallDirection = contactedWallDirection(
    state.bounds,
    config.wallSlideCheckDistance,
    solids,
    inputDirection !== 0 ? inputDirection : state.climbDirection,
  );
  const canContinueClimb =
    !state.rolling &&
    !jumped &&
    !state.grounded &&
    state.climbDirection !== 0 &&
    input.climbHeld &&
    stamina > 0 &&
    probeWall(
      state.bounds,
      state.climbDirection,
      config.wallSlideCheckDistance,
      solids,
    ) &&
    !probeWall(
      state.bounds,
      state.climbDirection,
      config.wallSlideCheckDistance,
      iceBlocks,
    );
  const touchingIceWall =
    slideWallDirection !== 0 &&
    probeWall(
      state.bounds,
      slideWallDirection,
      config.wallSlideCheckDistance,
      iceBlocks,
    );
  const canStartClimb =
    !state.rolling &&
    !jumped &&
    !state.grounded &&
    state.climbDirection === 0 &&
    input.climbHeld &&
    !isTired({ stamina, wallBoostTimeRemaining }, config) &&
    inputDirection !== 0 &&
    slideWallDirection === inputDirection &&
    !touchingIceWall;
  let climbDirection: HorizontalDirection = canContinueClimb
    ? state.climbDirection
    : canStartClimb
      ? inputDirection
      : 0;
  let climbNoMoveTimeRemaining =
    climbDirection === 0 ? 0 : state.climbNoMoveTimeRemaining;

  if (climbDirection !== 0) {
    if (canStartClimb) {
      velocityY *= config.climbGrabYMult;
      climbNoMoveTimeRemaining = config.climbNoMoveTime;
      events.push("climbGrab");
    }
    climbNoMoveTimeRemaining = decreaseTimer(climbNoMoveTimeRemaining, dt);

    let climbTargetY = 0;
    if (climbNoMoveTimeRemaining <= 0) {
      if (moveY < 0) {
        climbTargetY = -config.climbUpSpeed;
        stamina = Math.max(0, stamina - config.climbUpCostRate * dt);
      } else if (moveY > 0) {
        climbTargetY = config.climbDownSpeed;
      } else {
        stamina = Math.max(0, stamina - config.climbStillCostRate * dt);
      }
    }

    if (stamina <= 0) {
      climbDirection = 0;
      climbNoMoveTimeRemaining = 0;
      stamina = 0;
      events.push("staminaDepleted");
    } else {
      velocityY = approach(velocityY, climbTargetY, config.climbAccel * dt);
    }
  }

  const isClimbing = climbDirection !== 0;
  let wallSlideDirection: HorizontalDirection =
    !state.rolling &&
    !jumped &&
    !state.grounded &&
    !isClimbing &&
    velocityY >= 0 &&
    wallSlideTimeRemaining > 0 &&
    inputDirection !== 0 &&
    slideWallDirection === inputDirection &&
    !touchingIceWall
      ? inputDirection
      : 0;
  const slideProgress =
    config.wallSlideTime > 0
      ? Math.min(wallSlideTimeRemaining / config.wallSlideTime, 1)
      : 0;
  const fallSpeedTarget =
    wallSlideDirection === 0
      ? config.maximumFallSpeed
      : config.maximumFallSpeed +
        (config.wallSlideInitialMaximumFallSpeed -
          config.maximumFallSpeed) *
          slideProgress;

  if (!isClimbing && !jumped) {
    velocityY = approach(
      velocityY,
      fallSpeedTarget,
      config.gravity * dt,
    );
  }

  let wallJumpContact: Rect | undefined;
  let originBounds: Rect = state.bounds;
  let moveXForThisFrame = velocityX;
  if ((wallJumped || climbJumped) && wallJumpDirection !== 0) {
    const snapped = snapBoundsToWall(
      state.bounds,
      wallJumpDirection,
      config.wallJumpCheckDistance,
      solids,
    );
    originBounds = snapped;
    wallJumpContact = snapped;
    // Air jumps (gap beyond touch epsilon) defer the horizontal push-off by one
    // frame so the rendered jump frame visibly touches the wall. Inertia is
    // preserved via velocityX; only this frame's displacement is held.
    // Already-touching jumps keep the immediate move-away (they touched last frame).
    if (
      wallJumped &&
      Math.abs(snapped.x - state.bounds.x) > WALL_SNAP_TOUCH_EPSILON
    ) {
      moveXForThisFrame = 0;
    }
  }

  const movement = resolveAabbMove(
    originBounds,
    { x: moveXForThisFrame * dt, y: velocityY * dt },
    solids,
  );
  let grounded = movement.collisions.down;
  const touchedGround = movement.collisions.down && !state.grounded;

  if (movement.collisions.left || movement.collisions.right) {
    velocityX = 0;
  }
  if (movement.collisions.up || movement.collisions.down) {
    velocityY = 0;
  }

  if (grounded && jumpBufferTimeRemaining > 0) {
    velocityY = -config.jumpSpeed;
    grounded = false;
    coyoteTimeRemaining = 0;
    jumpBufferTimeRemaining = 0;
    events.push("jump");
  } else if (touchedGround) {
    events.push("land");
  }

  if (movement.collisions.down) {
    wallSlideDirection = 0;
    wallSlideTimeRemaining = config.wallSlideTime;
    climbDirection = 0;
    climbNoMoveTimeRemaining = 0;
    wallBoostDirection = 0;
    wallBoostTimeRemaining = 0;
    stamina = config.maximumStamina;
  }

  let footstepTimeRemaining = state.footstepTimeRemaining;
  const isGroundStepping =
    grounded &&
    !state.rolling &&
    !jumped &&
    !wallJumped &&
    !climbJumped &&
    inputDirection !== 0 &&
    Math.abs(velocityX) > 0.01;
  const iceGliding =
    grounded &&
    !state.rolling &&
    !jumped &&
    !wallJumped &&
    !climbJumped &&
    inputDirection === 0 &&
    Math.abs(velocityX) > 0.01 &&
    probeIceSupport(movement.rect, iceBlocks);
  const isClimbStepping =
    isClimbing &&
    climbNoMoveTimeRemaining <= 0 &&
    !climbJumped &&
    moveY !== 0;
  if (isGroundStepping) {
    const speed = Math.abs(velocityX);
    const interval = (config.footstepInterval * config.runSpeed) / speed;
    const previousSpeed = Math.abs(state.velocity.x);
    if (footstepTimeRemaining > 0 && previousSpeed > 0.01) {
      const previousInterval =
        (config.footstepInterval * config.runSpeed) / previousSpeed;
      footstepTimeRemaining *= interval / previousInterval;
    }
    footstepTimeRemaining -= dt;
    if (footstepTimeRemaining <= 0) {
      events.push("run");
      footstepTimeRemaining = interval;
    }
  } else if (isClimbStepping) {
    footstepTimeRemaining -= dt;
    if (footstepTimeRemaining <= 0) {
      events.push("climb");
      footstepTimeRemaining = config.climbFootstepInterval;
    }
  } else {
    footstepTimeRemaining = 0;
  }

  let rolling = state.rolling || startsGroundRoll;
  let crouching = state.crouching;
  let bounds = startsGroundRoll
    ? resizeToCompact(movement.rect, config.rollSize, config)
    : movement.rect;
  if (rolling && Math.abs(velocityX) <= config.crouchSpeed) {
    rolling = false;
    crouching = true;
    bounds = resizeToCompact(movement.rect, config.crouchSize, config);
  }

  if ((rolling || crouching) && moveY <= 0) {
    const standingBounds = resizeBoundsPreservingBottom(
      bounds,
      config.width,
      config.height,
    );
    if (canOccupy(standingBounds, solids)) {
      rolling = false;
      crouching = false;
      bounds = standingBounds;
    }
  } else if (!rolling && !crouching && holdingDown && grounded) {
    if (Math.abs(velocityX) > config.crouchSpeed) {
      rolling = true;
      bounds = resizeToCompact(movement.rect, config.rollSize, config);
    } else {
      crouching = true;
      bounds = resizeToCompact(movement.rect, config.crouchSize, config);
    }
  }

  const nextState = {
    bounds,
    velocity: { x: velocityX, y: velocityY },
    facing,
    grounded,
    rolling,
    crouching,
    coyoteTimeRemaining,
    jumpBufferTimeRemaining,
    dashAvailable: movement.collisions.down || dashAvailable,
    dashDirection: { x: 0, y: 0 },
    dashTimeRemaining: 0,
    dashStartedCrouched: false,
    dashSliding: false,
    wallSlideDirection,
    wallSlideTimeRemaining,
    forcedMoveX,
    forcedMoveTimeRemaining,
    climbDirection,
    climbNoMoveTimeRemaining,
    wallBoostDirection,
    wallBoostTimeRemaining,
    stamina,
    footstepTimeRemaining,
    iceGliding,
    flying: false,
    inLeaves: false,
  };
  pushIceGlideTransition(events, state.iceGliding, iceGliding);
  pushWallSlideTransition(
    events,
    state.wallSlideDirection !== 0,
    wallSlideDirection !== 0,
  );
  pushAirWindTransition(
    events,
    isTerminalFalling(state, config.maximumFallSpeed),
    isTerminalFalling(nextState, config.maximumFallSpeed),
  );

  return {
    state: nextState,
    events,
    ...(wallJumpContact === undefined ? {} : { wallJumpContact }),
  };
}

function pushIceGlideTransition(
  events: PlayerEvent[],
  wasGliding: boolean,
  isGliding: boolean,
): void {
  if (!wasGliding && isGliding) {
    events.push("iceGlideStart");
  } else if (wasGliding && !isGliding) {
    events.push("iceGlideStop");
  }
}

function pushWallSlideTransition(
  events: PlayerEvent[],
  wasSliding: boolean,
  isSliding: boolean,
): void {
  if (!wasSliding && isSliding) {
    events.push("wallSlideStart");
  } else if (wasSliding && !isSliding) {
    events.push("wallSlideStop");
  }
}

/**
 * True when the player is falling freely: airborne, not dashing / climbing /
 * wall-sliding / flying, and moving downward.
 */
export function isFreeFalling(state: {
  readonly grounded: boolean;
  readonly climbDirection: number;
  readonly wallSlideDirection: number;
  readonly dashTimeRemaining: number;
  readonly velocity: { readonly y: number };
  readonly flying?: boolean;
  readonly inLeaves?: boolean;
}): boolean {
  return (
    state.flying !== true &&
    state.inLeaves !== true &&
    !state.grounded &&
    state.climbDirection === 0 &&
    state.wallSlideDirection === 0 &&
    state.dashTimeRemaining === 0 &&
    state.velocity.y > 0
  );
}

/**
 * True when free-falling at (or past) terminal fall speed. Gates the air-wind
 * loop so it only plays during sustained max-speed falls.
 */
export function isTerminalFalling(
  state: {
    readonly grounded: boolean;
    readonly climbDirection: number;
    readonly wallSlideDirection: number;
    readonly dashTimeRemaining: number;
    readonly velocity: { readonly y: number };
    readonly flying?: boolean;
    readonly inLeaves?: boolean;
  },
  maximumFallSpeed: number,
): boolean {
  return isFreeFalling(state) && state.velocity.y >= maximumFallSpeed;
}

function pushAirWindTransition(
  events: PlayerEvent[],
  wasTerminalFalling: boolean,
  isFallingAtTerminal: boolean,
): void {
  if (!wasTerminalFalling && isFallingAtTerminal) {
    events.push("airWindStart");
  } else if (wasTerminalFalling && !isFallingAtTerminal) {
    events.push("airWindStop");
  }
}
