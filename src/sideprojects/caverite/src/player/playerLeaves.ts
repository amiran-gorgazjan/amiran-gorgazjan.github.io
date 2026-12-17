import {
  rectsOverlap,
  resolveAabbMove,
  type AabbCollisions,
  type Solid,
} from "@/physics";
import type { PlayerEvent } from "@/player/events";
import type {
  FacingDirection,
  PlayerConfig,
  PlayerInput,
  PlayerState,
  PlayerUpdateResult,
} from "@/player/player";
import type { Rect, Vec2 } from "@/types";
import { clamp } from "@/utils/math";

export function overlapsLeaves(
  bounds: Readonly<Rect>,
  leafTiles: readonly Solid[],
): boolean {
  return leafTiles.some((leaf) => rectsOverlap(bounds, leaf));
}

export function compactOverlapsLeaves(
  bounds: Readonly<Rect>,
  leafTiles: readonly Solid[],
  config: Readonly<PlayerConfig>,
): boolean {
  return overlapsLeaves(toCompact(bounds, config), leafTiles);
}

function toCompact(
  bounds: Readonly<Rect>,
  config: Readonly<PlayerConfig>,
): Rect {
  const { width, height } = compactSize(config);
  return resizeBoundsPreservingBottom(bounds, width, height);
}

function clampHorizontalInput(value: number): number {
  return Math.min(Math.max(value, -1), 1);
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

function verticalOverlap(first: Rect, second: Rect): number {
  return (
    Math.min(first.y + first.height, second.y + second.height) -
    Math.max(first.y, second.y)
  );
}

function horizontalOverlap(first: Rect, second: Rect): number {
  return (
    Math.min(first.x + first.width, second.x + second.width) -
    Math.max(first.x, second.x)
  );
}

function anyCollision(collisions: AabbCollisions): boolean {
  return collisions.left || collisions.right || collisions.up || collisions.down;
}

function compactSize(config: Readonly<PlayerConfig>): {
  readonly width: number;
  readonly height: number;
} {
  return { width: config.width, height: config.crouchSize };
}

function clampRectInto(leaf: Readonly<Rect>, width: number, height: number, x: number, y: number): Rect {
  const maxX = leaf.x + Math.max(0, leaf.width - width);
  const maxY = leaf.y + Math.max(0, leaf.height - height);
  return {
    x: clamp(x, leaf.x, maxX),
    y: clamp(y, leaf.y, maxY),
    width,
    height,
  };
}

function compactInsideOverlappingLeaf(
  bounds: Readonly<Rect>,
  leaf: Readonly<Rect>,
  width: number,
  height: number,
): Rect {
  return clampRectInto(
    leaf,
    width,
    height,
    bounds.x + (bounds.width - width) / 2,
    bounds.y + (bounds.height - height) / 2,
  );
}

function placeCompactInLeaf(
  leaf: Readonly<Rect>,
  collisions: AabbCollisions,
  contactRect: Readonly<Rect>,
  width: number,
  height: number,
): Rect {
  let x = contactRect.x + (contactRect.width - width) / 2;
  let y = contactRect.y + contactRect.height - height;
  if (collisions.down) {
    y = leaf.y;
  } else if (collisions.up) {
    y = leaf.y + leaf.height - height;
  }
  if (collisions.right) {
    x = leaf.x;
  } else if (collisions.left) {
    x = leaf.x + leaf.width - width;
  }
  return clampRectInto(leaf, width, height, x, y);
}

const CONTACT_EPSILON = 0.05;

function findContactedLeaf(
  rect: Readonly<Rect>,
  collisions: AabbCollisions,
  leafTiles: readonly Solid[],
): Solid | null {
  for (const leaf of leafTiles) {
    if (
      collisions.down &&
      Math.abs(rect.y + rect.height - leaf.y) <= CONTACT_EPSILON &&
      horizontalOverlap(rect, leaf) > 0
    ) {
      return leaf;
    }
    if (
      collisions.up &&
      Math.abs(leaf.y + leaf.height - rect.y) <= CONTACT_EPSILON &&
      horizontalOverlap(rect, leaf) > 0
    ) {
      return leaf;
    }
    if (
      collisions.right &&
      Math.abs(rect.x + rect.width - leaf.x) <= CONTACT_EPSILON &&
      verticalOverlap(rect, leaf) > 0
    ) {
      return leaf;
    }
    if (
      collisions.left &&
      Math.abs(leaf.x + leaf.width - rect.x) <= CONTACT_EPSILON &&
      verticalOverlap(rect, leaf) > 0
    ) {
      return leaf;
    }
  }
  return leafTiles.find((leaf) => rectsOverlap(rect, leaf)) ?? null;
}

function firstOverlappingLeaf(
  bounds: Readonly<Rect>,
  leafTiles: readonly Solid[],
): Solid | null {
  return leafTiles.find((leaf) => rectsOverlap(bounds, leaf)) ?? null;
}

function leafVelocity(input: Readonly<PlayerInput>, config: Readonly<PlayerConfig>): Vec2 {
  const moveX = clampHorizontalInput(input.moveX);
  const moveY = clampHorizontalInput(input.moveY);
  const magnitude = Math.hypot(moveX, moveY);
  if (magnitude === 0) {
    return { x: 0, y: 0 };
  }
  return {
    x: (moveX / magnitude) * config.leafSpeed,
    y: (moveY / magnitude) * config.leafSpeed,
  };
}

function occupancyState(
  state: Readonly<PlayerState>,
  bounds: Rect,
  velocity: Vec2,
  facing: FacingDirection,
  config: Readonly<PlayerConfig>,
): PlayerState {
  return {
    bounds,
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
    stamina: state.stamina,
    footstepTimeRemaining: 0,
    iceGliding: false,
    flying: false,
    inLeaves: true,
  };
}

function leafOccupancyTransitionEvents(
  previous: Readonly<PlayerState>,
): readonly PlayerEvent[] {
  const events: PlayerEvent[] = [];
  if (previous.wallSlideDirection !== 0) {
    events.push("wallSlideStop");
  }
  if (previous.iceGliding) {
    events.push("iceGlideStop");
  }
  return events;
}

/**
 * Shrinks into the first overlapping leaf. Used when the player already occupies
 * the canopy (spawn, or a frame that began overlapping).
 */
export function enterLeavesState(
  state: Readonly<PlayerState>,
  config: Readonly<PlayerConfig>,
  leafTiles: readonly Solid[],
): PlayerState {
  const { width, height } = compactSize(config);
  const leaf = firstOverlappingLeaf(state.bounds, leafTiles);
  const bounds =
    leaf === null
      ? resizeBoundsPreservingBottom(state.bounds, width, height)
      : compactInsideOverlappingLeaf(state.bounds, leaf, width, height);
  const facing: FacingDirection = state.facing;
  return occupancyState(state, bounds, { x: 0, y: 0 }, facing, config);
}

function bottomDelta(start: Readonly<Rect>, end: Readonly<Rect>): Vec2 {
  return {
    x: end.x - start.x,
    y: end.y + end.height - (start.y + start.height),
  };
}

/**
 * If this frame's travel hits a leaf, snap into that first leaf and begin
 * occupancy. The delta is bottom-anchored so standing up cannot count as
 * moving into the canopy.
 */
export function tryEnterLeaves(
  start: Readonly<PlayerState>,
  worldResult: Readonly<PlayerUpdateResult>,
  leafTiles: readonly Solid[],
  config: Readonly<PlayerConfig>,
): PlayerUpdateResult | null {
  if (leafTiles.length === 0) {
    return null;
  }
  const delta = bottomDelta(start.bounds, worldResult.state.bounds);
  const sweep = resolveAabbMove(start.bounds, delta, leafTiles);
  if (!anyCollision(sweep.collisions)) {
    return null;
  }

  const { width, height } = compactSize(config);
  const contactRect = sweep.rect;
  const leaf =
    findContactedLeaf(contactRect, sweep.collisions, leafTiles) ??
    firstOverlappingLeaf(contactRect, leafTiles);
  const bounds =
    leaf === null
      ? resizeBoundsPreservingBottom(contactRect, width, height)
      : placeCompactInLeaf(leaf, sweep.collisions, contactRect, width, height);

  const events: PlayerEvent[] = [...leafOccupancyTransitionEvents(start)];
  if (
    start.flying !== true &&
    !start.grounded &&
    start.climbDirection === 0 &&
    start.wallSlideDirection === 0 &&
    start.dashTimeRemaining === 0 &&
    start.velocity.y >= config.maximumFallSpeed
  ) {
    events.push("airWindStop");
  }

  return {
    state: occupancyState(
      start,
      bounds,
      { x: 0, y: 0 },
      start.facing,
      config,
    ),
    events,
  };
}

function tryStandOnExit(
  compact: Readonly<Rect>,
  solids: readonly Solid[],
  leafTiles: readonly Solid[],
  config: Readonly<PlayerConfig>,
): { readonly bounds: Rect; readonly crouching: boolean } {
  const standing = resizeBoundsPreservingBottom(
    compact,
    config.width,
    config.height,
  );
  if (canOccupy(standing, solids) && !overlapsLeaves(standing, leafTiles)) {
    return { bounds: standing, crouching: false };
  }
  return { bounds: compact, crouching: true };
}

/**
 * Eight-way travel at `leafSpeed` inside leaf volumes. Ignores dash, jump,
 * crouch, roll, and grab. Real solids still block. Occupancy refills dash
 * for use after exit (tree hopping). Leaving keeps velocity and does not
 * treat the leaves as a climbable wall.
 */
export function updatePlayerInLeaves(
  state: Readonly<PlayerState>,
  dt: number,
  input: Readonly<PlayerInput>,
  solids: readonly Solid[],
  leafTiles: readonly Solid[],
  config: Readonly<PlayerConfig>,
): PlayerUpdateResult {
  const { width, height } = compactSize(config);
  const compact = resizeBoundsPreservingBottom(state.bounds, width, height);
  const moveX = clampHorizontalInput(input.moveX);
  const velocity = leafVelocity(input, config);
  const facing: FacingDirection =
    moveX < 0 ? -1 : moveX > 0 ? 1 : state.facing;
  const movement = resolveAabbMove(
    compact,
    { x: velocity.x * dt, y: velocity.y * dt },
    solids,
  );
  let velocityX = velocity.x;
  let velocityY = velocity.y;
  if (movement.collisions.left || movement.collisions.right) {
    velocityX = 0;
  }
  if (movement.collisions.up || movement.collisions.down) {
    velocityY = 0;
  }

  if (overlapsLeaves(movement.rect, leafTiles)) {
    return {
      state: occupancyState(
        state,
        movement.rect,
        { x: velocityX, y: velocityY },
        facing,
        config,
      ),
      events: [],
    };
  }

  const exited = tryStandOnExit(movement.rect, solids, leafTiles, config);
  const grounded = movement.collisions.down;
  const nextState: PlayerState = {
    bounds: exited.bounds,
    velocity: { x: velocityX, y: velocityY },
    facing,
    grounded,
    rolling: false,
    crouching: exited.crouching,
    coyoteTimeRemaining: grounded ? config.coyoteTime : 0,
    jumpBufferTimeRemaining: 0,
    dashAvailable: grounded || state.dashAvailable,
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
    stamina: grounded ? config.maximumStamina : state.stamina,
    footstepTimeRemaining: 0,
    iceGliding: false,
    flying: false,
    inLeaves: false,
  };
  return { state: nextState, events: [] };
}
