import type { Solid } from "@/physics";
import type { FacingDirection } from "@/player/player";
import type { Rect } from "@/types";

/**
 * Verlet squirrel tail simulated in facing-right anchor space.
 *
 * Coordinates match `vite-plugins/playerSpriteRig.ts`: the origin is the
 * bottom-centre of the hitbox, +x is the way the character faces and +y points
 * down. Frames are only ever drawn facing right; the runtime mirrors them via
 * `flipX`, so on a turn the points stay put in local space and the world
 * appearance flips with the sprite — the tail stays glued behind the back
 * instead of momentarily crossing through the body (which the body colliders
 * would then trap in front, bunching it around the head).
 *
 * Unlike a draping cape, a squirrel tail curls up behind the body at rest. The
 * `lift` config counteracts gravity so the rest pose arcs up and back instead
 * of hanging down the legs.
 *
 * Cosmetic only: never affects the hitbox or gameplay sync. Each client sims
 * its own copy from replicated velocity.
 */
export interface TailPoint {
  readonly x: number;
  readonly y: number;
  readonly prevX: number;
  readonly prevY: number;
}

export interface TailState {
  readonly points: readonly TailPoint[];
  readonly facing: FacingDirection;
  readonly time: number;
}

export interface TailAnchor {
  readonly x: number;
  readonly y: number;
}

/**
 * Root pinned at the back of the hip. Standing hip sits at y ≈ -5.8 (see
 * `idlePose`); the root tucks just behind and above it so it hides inside the
 * torso silhouette where the merged outline swallows the seam.
 */
export const TAIL_STANDING_ANCHOR: TailAnchor = { x: -2.8, y: -5 };
/** Crouch hip sits at y ≈ -2.8; root follows so it stays on the body. */
export const TAIL_CROUCH_ANCHOR: TailAnchor = { x: -2.8, y: -2 };
/** Anchor-space floor; the tail rests here instead of clipping through it. */
export const TAIL_FLOOR_Y = -0.3;

export function tailAnchorForStance(crouched: boolean): TailAnchor {
  return crouched ? TAIL_CROUCH_ANCHOR : TAIL_STANDING_ANCHOR;
}

export interface TailConfig {
  /** Root + free points. 7 gives a ~14px tail at 2.3px segments. */
  readonly pointCount: number;
  readonly segmentLength: number;
  /** Downward pull in px/s². */
  readonly gravity: number;
  /**
   * Upward pull in px/s² (negative). Net `gravity + lift` is slightly upward
   * so the tail curls up behind the body at rest instead of draping.
   */
  readonly lift: number;
  /** Airflow opposing velocity; streams the tail when moving. */
  readonly windFactor: number;
  /** Verlet velocity retention per substep, in (0, 1]. */
  readonly damping: number;
  /** Idle wag amplitude in px/s². */
  readonly swayAmplitude: number;
  /** Idle wag frequency in rad/s. */
  readonly swayFrequency: number;
  /** Share of the airflow that becomes lateral flutter; waves the tail. */
  readonly flutterFactor: number;
  /**
   * Constant backward pull in px/s² so the rest curl leans out from behind
   * the back instead of stacking straight up inside the silhouette.
   */
  readonly drapeBias: number;
  /** Constraint relaxation passes per substep. */
  readonly constraintIterations: number;
}

export const DEFAULT_TAIL_CONFIG: TailConfig = {
  pointCount: 7,
  segmentLength: 2.3,
  gravity: 900,
  lift: -1150,
  windFactor: 9,
  damping: 0.985,
  swayAmplitude: 90,
  swayFrequency: 11,
  flutterFactor: 0.25,
  drapeBias: -120,
  constraintIterations: 12,
};

export interface TailInput {
  readonly velocityX: number;
  readonly velocityY: number;
  readonly facing: FacingDirection;
  readonly anchor: TailAnchor;
  readonly grounded: boolean;
  /**
   * Compact (crouch/roll) stance selects the crouched body colliders.
   * Defaults to false (standing) when omitted.
   */
  readonly crouched?: boolean;
  /**
   * World solids pre-converted to facing-right anchor space via
   * `tailAnchorSolids`. Defaults to no solids.
   */
  readonly solids?: readonly TailAabb[];
}

/** Circle collider in facing-right anchor space. */
export interface TailCircle {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

/** Axis-aligned box collider in facing-right anchor space. */
export interface TailAabb {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

/**
 * Collision skin around each tail point. Small on purpose: the bushy visual
 * (up to 3.8px) is allowed to overlap walls and the body slightly, where the
 * merged outline swallows the seam. The skin just stops the chain itself from
 * passing through.
 */
export const TAIL_COLLISION_RADIUS = 0.8;

/**
 * Cap on implicit Verlet speed in px/s. A facing flip teleports world solids
 * across the chain in local space — a wall the tail streamed past can engulf
 * several points at once — and the resulting multi-pixel projections would
 * otherwise bake into velocity and slingshot points through the body. 360px/s
 * is 3px per 1/120 substep: clear of legit whip peaks (~300px/s), while steps
 * stay well under every collider's diameter so endpoint sampling cannot
 * tunnel through to the far side.
 */
export const TAIL_MAX_SPEED = 360;

/**
 * Standing body approximation in anchor space, from `idlePose`: hips (0,-5.8),
 * shoulder (0.15,-10), head (0.9,-16.2) with the rig's 4.5px head. Radii run
 * slightly under the visual fill so the tail root can tuck into the silhouette.
 */
export const TAIL_STANDING_BODY: readonly TailCircle[] = [
  { x: 0, y: -4.5, radius: 2.8 },
  { x: 0.1, y: -8, radius: 3.2 },
  { x: 0.15, y: -10.5, radius: 2.8 },
  { x: 0.9, y: -16.2, radius: 4.2 },
];

/**
 * Crouched body from `crouchIdlePose`: hips (0.2,-2.8), head (0.4,-10.2).
 * Rolling uses these too; the tail is hidden while rolling anyway.
 */
export const TAIL_CROUCH_BODY: readonly TailCircle[] = [
  { x: 0.2, y: -2.5, radius: 2.8 },
  { x: 0.6, y: -4.5, radius: 3.2 },
  { x: 0.4, y: -10.2, radius: 4.2 },
];

export function tailBodyCollidersForStance(
  crouched: boolean,
): readonly TailCircle[] {
  return crouched ? TAIL_CROUCH_BODY : TAIL_STANDING_BODY;
}

/** Tail reach plus margin; solids outside this never touch the chain. */
const TAIL_SOLID_REACH = 24;

/**
 * Converts world solids to facing-right anchor space, keeping only those near
 * the player. Local point (lx,ly) maps to world
 * `(centerX + facing*lx, bottomY + ly)`, so the inverse mirrors x when facing
 * left; the min/max normalisation below absorbs the flip.
 */
export function tailAnchorSolids(
  bounds: Rect,
  facing: FacingDirection,
  solids: readonly Solid[],
): TailAabb[] {
  const centerX = bounds.x + bounds.width / 2;
  const bottomY = bounds.y + bounds.height;
  const result: TailAabb[] = [];
  for (const solid of solids) {
    if (
      solid.x > bounds.x + bounds.width + TAIL_SOLID_REACH ||
      solid.x + solid.width < bounds.x - TAIL_SOLID_REACH ||
      solid.y > bounds.y + bounds.height + TAIL_SOLID_REACH ||
      solid.y + solid.height < bounds.y - TAIL_SOLID_REACH
    ) {
      continue;
    }
    const lx0 = facing * (solid.x - centerX);
    const lx1 = facing * (solid.x + solid.width - centerX);
    result.push({
      minX: Math.min(lx0, lx1),
      minY: solid.y - bottomY,
      maxX: Math.max(lx0, lx1),
      maxY: solid.y + solid.height - bottomY,
    });
  }
  return result;
}

/** Largest physics step; bigger frames are split into substeps. */
const MAX_SUBSTEP = 1 / 120;

/** Up-back diagonal the tail rests along: rises ~1.7px per segment. */
const REST_DIRECTION = { x: -0.55, y: -0.83 };

function restPoints(anchor: TailAnchor, config: TailConfig): TailPoint[] {
  return Array.from({ length: config.pointCount }, (_unused, index) => {
    const x = anchor.x + REST_DIRECTION.x * index * config.segmentLength;
    const y = anchor.y + REST_DIRECTION.y * index * config.segmentLength;
    return { x, y, prevX: x, prevY: y };
  });
}

export function createTailState(
  facing: FacingDirection = 1,
  anchor: TailAnchor = TAIL_STANDING_ANCHOR,
  config: TailConfig = DEFAULT_TAIL_CONFIG,
): TailState {
  return { points: restPoints(anchor, config), facing, time: 0 };
}

export function resetTailState(
  state: TailState,
  anchor: TailAnchor,
  config: TailConfig = DEFAULT_TAIL_CONFIG,
): TailState {
  return { points: restPoints(anchor, config), facing: state.facing, time: 0 };
}

function copyForFacing(points: readonly TailPoint[]): TailPoint[] {
  // The sprite flips instantly via `flipX`, so the tail flips with it: local
  // positions (and local velocities, via prev) are preserved, keeping the
  // chain glued behind the back. Mirroring to preserve the world pose instead
  // would stretch the chain across the torso, where the body colliders trap it
  // in front around the head.
  return [...points];
}

function integrate(
  points: readonly TailPoint[],
  dt: number,
  time: number,
  input: TailInput,
  config: TailConfig,
): TailPoint[] {
  // Forward-positive so the wind pushes the tail backwards when running.
  const forwardSpeed = input.velocityX * input.facing;
  const windX = -forwardSpeed * config.windFactor;
  const windY = -input.velocityY * config.windFactor;
  const speed = Math.hypot(input.velocityX, input.velocityY);
  const flutter =
    config.swayAmplitude * (0.35 + Math.min(speed / 240, 1)) +
    (Math.abs(windX) + Math.abs(windY)) * config.flutterFactor;
  const stepSquared = dt * dt;

  return points.map((point, index) => {
    if (index === 0) {
      return {
        x: input.anchor.x,
        y: input.anchor.y,
        prevX: input.anchor.x,
        prevY: input.anchor.y,
      };
    }
    const phase = time * config.swayFrequency + index * 0.9;
    const swayX = Math.sin(phase) * flutter;
    const swayY = Math.cos(phase * 0.7) * flutter * 0.5;
    const accelX = windX + config.drapeBias + swayX;
    const accelY = config.gravity + config.lift + windY + swayY;
    const velocityX = (point.x - point.prevX) * config.damping;
    const velocityY = (point.y - point.prevY) * config.damping;
    return {
      x: point.x + velocityX + accelX * stepSquared,
      y: point.y + velocityY + accelY * stepSquared,
      prevX: point.x,
      prevY: point.y,
    };
  });
}

function pushOutOfCircle(point: TailPoint, circle: TailCircle): TailPoint {
  const dx = point.x - circle.x;
  const dy = point.y - circle.y;
  const minDistance = circle.radius + TAIL_COLLISION_RADIUS;
  const distance = Math.hypot(dx, dy);
  if (distance >= minDistance) {
    return point;
  }
  if (distance === 0) {
    // Dead centre: shove backwards, away from the face.
    return { ...point, x: circle.x - minDistance, y: circle.y };
  }
  const scale = minDistance / distance;
  return { ...point, x: circle.x + dx * scale, y: circle.y + dy * scale };
}

function pushOutOfAabb(point: TailPoint, box: TailAabb): TailPoint {
  const minX = box.minX - TAIL_COLLISION_RADIUS;
  const minY = box.minY - TAIL_COLLISION_RADIUS;
  const maxX = box.maxX + TAIL_COLLISION_RADIUS;
  const maxY = box.maxY + TAIL_COLLISION_RADIUS;
  if (point.x < minX || point.x > maxX || point.y < minY || point.y > maxY) {
    return point;
  }
  const toMinX = point.x - minX;
  const toMaxX = maxX - point.x;
  const toMinY = point.y - minY;
  const toMaxY = maxY - point.y;
  const exit = Math.min(toMinX, toMaxX, toMinY, toMaxY);
  if (exit === toMinX) {
    return { ...point, x: minX };
  }
  if (exit === toMaxX) {
    return { ...point, x: maxX };
  }
  if (exit === toMinY) {
    return { ...point, y: minY };
  }
  return { ...point, y: maxY };
}

/**
 * A hooked segment passes through the body with its endpoints resting outside
 * on opposite sides — a local minimum no per-iteration push can leave, since
 * every small move digs deeper into one circle or another. Both signals are
 * necessary: spanning any body circle stretches the segment far past its
 * length, and the midpoint sits deep inside. Legit surface contact keeps
 * midpoints ~0.5px outside the visual fill with ~1.0x stretch, so the
 * thresholds below have wide margins on both sides.
 */
const HOOK_STRETCH_THRESHOLD = 1.6;
const HOOK_DEPTH_THRESHOLD = -0.4;

function segmentMidpointClearance(
  a: TailPoint,
  b: TailPoint,
  circle: TailCircle,
): number {
  const midX = (a.x + b.x) / 2;
  const midY = (a.y + b.y) / 2;
  return Math.hypot(midX - circle.x, midY - circle.y) - circle.radius;
}

/**
 * True when a free segment (root segment excluded — the root lives pinned
 * inside the hip by design) is hooked through the stance's body. Exported for
 * tests; the solver uses it to trigger a rest-pose repair.
 */
export function isTailHookedOnBody(
  points: readonly TailPoint[],
  crouched: boolean,
  config: TailConfig = DEFAULT_TAIL_CONFIG,
): boolean {
  const body = tailBodyCollidersForStance(crouched);
  for (let index = 1; index + 1 < points.length; index += 1) {
    const a = points[index];
    const b = points[index + 1];
    if (a === undefined || b === undefined) {
      continue;
    }
    const stretch =
      Math.hypot(b.x - a.x, b.y - a.y) / config.segmentLength;
    if (stretch <= HOOK_STRETCH_THRESHOLD) {
      continue;
    }
    for (const circle of body) {
      if (segmentMidpointClearance(a, b, circle) < HOOK_DEPTH_THRESHOLD) {
        return true;
      }
    }
  }
  return false;
}

function collide(
  points: TailPoint[],
  input: TailInput,
): void {
  const body = tailBodyCollidersForStance(input.crouched === true);
  const solids = input.solids ?? [];
  for (let index = 1; index < points.length; index += 1) {
    // The root is pinned inside the hip, so it skips collision.
    const point = points[index];
    if (point === undefined) {
      continue;
    }
    if (input.grounded && point.y > TAIL_FLOOR_Y) {
      points[index] = { ...point, y: TAIL_FLOOR_Y };
    }
  }
  // Two passes: the torso circles overlap deeply, so pushing out of the head
  // can land back inside the shoulder; the second pass converges the union.
  for (let pass = 0; pass < 2; pass += 1) {
    for (let index = 1; index < points.length; index += 1) {
      let point = points[index];
      if (point === undefined) {
        continue;
      }
      for (const circle of body) {
        point = pushOutOfCircle(point, circle);
      }
      points[index] = point;
    }
  }
  for (let index = 1; index < points.length; index += 1) {
    let point = points[index];
    if (point === undefined) {
      continue;
    }
    for (const box of solids) {
      point = pushOutOfAabb(point, box);
    }
    points[index] = point;
  }
}

/**
 * Bounds the implicit Verlet velocity (`pos - prev`) that projections bake
 * in. Constraint and collision corrections move `pos` without touching
 * `prev`, so a multi-pixel un-engulfing projection would otherwise become
 * just as many pixels of velocity aimed through the body on the next substep.
 */
function clampTailSpeed(points: TailPoint[], maxStep: number): void {
  for (let index = 1; index < points.length; index += 1) {
    const point = points[index];
    if (point === undefined) {
      continue;
    }
    const dx = point.x - point.prevX;
    const dy = point.y - point.prevY;
    const speed = Math.hypot(dx, dy);
    if (speed <= maxStep) {
      continue;
    }
    const scale = maxStep / speed;
    points[index] = {
      ...point,
      prevX: point.x - dx * scale,
      prevY: point.y - dy * scale,
    };
  }
}

function constrain(
  points: TailPoint[],
  input: TailInput,
  config: TailConfig,
): void {
  const anchor = input.anchor;
  for (
    let iteration = 0;
    iteration < config.constraintIterations;
    iteration += 1
  ) {
    points[0] = {
      x: anchor.x,
      y: anchor.y,
      prevX: anchor.x,
      prevY: anchor.y,
    };
    for (let index = 0; index + 1 < points.length; index += 1) {
      const current = points[index];
      const next = points[index + 1];
      if (current === undefined || next === undefined) {
        continue;
      }
      const dx = next.x - current.x;
      const dy = next.y - current.y;
      const distance = Math.hypot(dx, dy);
      if (distance === 0) {
        continue;
      }
      const difference = (distance - config.segmentLength) / distance;
      if (index === 0) {
        // Root is pinned, so the second point takes the full correction.
        points[index + 1] = {
          ...next,
          x: next.x - dx * difference,
          y: next.y - dy * difference,
        };
      } else {
        const halfX = dx * 0.5 * difference;
        const halfY = dy * 0.5 * difference;
        points[index] = { ...current, x: current.x + halfX, y: current.y + halfY };
        points[index + 1] = { ...next, x: next.x - halfX, y: next.y - halfY };
      }
    }
    // Collisions run after the distance pass each iteration so the two
    // converge together and the final points rest outside every collider.
    collide(points, input);
  }
}

export function updateTailState(
  state: TailState,
  dt: number,
  input: TailInput,
  config: TailConfig = DEFAULT_TAIL_CONFIG,
): TailState {
  if (!Number.isFinite(dt) || dt < 0) {
    throw new RangeError("Tail update dt must be a finite, non-negative value");
  }
  if (dt === 0) {
    if (input.facing === state.facing) {
      return state;
    }
    return {
      points: copyForFacing(state.points),
      facing: input.facing,
      time: state.time,
    };
  }
  if (config.pointCount < 2) {
    throw new RangeError("Tail needs at least 2 points");
  }

  let points = copyForFacing(state.points);
  // Anchor changes (stand <-> crouch) snap the root; the chain follows over a
  // few frames via the constraints.
  if (points.length !== config.pointCount) {
    points = restPoints(input.anchor, config);
  }

  const steps = Math.max(1, Math.ceil(dt / MAX_SUBSTEP));
  const substep = dt / steps;
  let time = state.time;
  let current: TailPoint[] = points;
  for (let step = 0; step < steps; step += 1) {
    time += substep;
    current = integrate(current, substep, time, input, config);
    constrain(current, input, config);
    clampTailSpeed(current, TAIL_MAX_SPEED * substep);
  }

  if (isTailHookedOnBody(current, input.crouched === true, config)) {
    // Last resort: a hooked chain reads as the tail stuffed inside the body
    // (the composite draws the body over it), so snapping to the rest curl is
    // barely visible — and the speed cap above keeps this unreachable in
    // normal play. Without the repair the hook holds forever.
    return {
      points: restPoints(input.anchor, config),
      facing: input.facing,
      time,
    };
  }

  return { points: current, facing: input.facing, time };
}
