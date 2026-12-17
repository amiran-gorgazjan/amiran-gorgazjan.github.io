import type { EnemyShotEvent } from "@/game/enemies";
import { rectsOverlap, type Solid } from "@/physics";
import type { Rect, Vec2 } from "@/types";

export const ENEMY_BULLET_SIZE = 4;
export const ENEMY_BULLET_SPEED = 960;

const COLLISION_EPSILON = 0.000_001;

export interface EnemyBulletState {
  readonly id: number;
  readonly bounds: Rect;
  readonly velocity: Vec2;
}

export interface EnemyBulletSystemState {
  readonly nextId: number;
  readonly bullets: readonly EnemyBulletState[];
}

export interface EnemyBulletUpdate {
  readonly state: EnemyBulletSystemState;
  readonly hitPlayer: boolean;
}

export function createEnemyBulletSystemState(): EnemyBulletSystemState {
  return { nextId: 0, bullets: [] };
}

function bulletFromShot(id: number, shot: EnemyShotEvent): EnemyBulletState | null {
  const offset = {
    x: shot.target.x - shot.origin.x,
    y: shot.target.y - shot.origin.y,
  };
  const distance = Math.hypot(offset.x, offset.y);
  if (distance <= COLLISION_EPSILON) {
    return null;
  }

  return {
    id,
    bounds: {
      x: shot.origin.x - ENEMY_BULLET_SIZE / 2,
      y: shot.origin.y - ENEMY_BULLET_SIZE / 2,
      width: ENEMY_BULLET_SIZE,
      height: ENEMY_BULLET_SIZE,
    },
    velocity: {
      x: (offset.x / distance) * ENEMY_BULLET_SPEED,
      y: (offset.y / distance) * ENEMY_BULLET_SPEED,
    },
  };
}

export function addEnemyShots(
  state: EnemyBulletSystemState,
  shots: readonly EnemyShotEvent[],
): EnemyBulletSystemState {
  let nextId = state.nextId;
  const spawned: EnemyBulletState[] = [];
  for (const shot of shots) {
    const bullet = bulletFromShot(nextId, shot);
    if (bullet !== null) {
      spawned.push(bullet);
      nextId += 1;
    }
  }
  return {
    nextId,
    bullets: [...state.bullets, ...spawned],
  };
}

function axisTimes(
  movingStart: number,
  movingLength: number,
  movement: number,
  targetStart: number,
  targetLength: number,
): { readonly entry: number; readonly exit: number } | null {
  if (Math.abs(movement) <= COLLISION_EPSILON) {
    const overlaps =
      movingStart < targetStart + targetLength &&
      movingStart + movingLength > targetStart;
    return overlaps
      ? { entry: Number.NEGATIVE_INFINITY, exit: Number.POSITIVE_INFINITY }
      : null;
  }

  const firstDistance =
    targetStart - (movingStart + movingLength);
  const secondDistance =
    targetStart + targetLength - movingStart;
  const firstTime = firstDistance / movement;
  const secondTime = secondDistance / movement;
  return {
    entry: Math.min(firstTime, secondTime),
    exit: Math.max(firstTime, secondTime),
  };
}

/** Returns the first normalized time in [0, 1] where the moving AABB hits target. */
function sweptAabbTime(
  moving: Rect,
  movement: Vec2,
  target: Rect,
): number | null {
  if (rectsOverlap(moving, target)) {
    return 0;
  }

  const xTimes = axisTimes(
    moving.x,
    moving.width,
    movement.x,
    target.x,
    target.width,
  );
  const yTimes = axisTimes(
    moving.y,
    moving.height,
    movement.y,
    target.y,
    target.height,
  );
  if (xTimes === null || yTimes === null) {
    return null;
  }

  const entry = Math.max(xTimes.entry, yTimes.entry);
  const exit = Math.min(xTimes.exit, yTimes.exit);
  if (
    entry > exit + COLLISION_EPSILON ||
    exit < 0 ||
    entry > 1 ||
    entry < 0
  ) {
    return null;
  }
  return entry;
}

function earliestCollisionTime(
  bullet: EnemyBulletState,
  movement: Vec2,
  targets: readonly Rect[],
): number | null {
  let earliest: number | null = null;
  for (const target of targets) {
    const time = sweptAabbTime(bullet.bounds, movement, target);
    if (time !== null && (earliest === null || time < earliest)) {
      earliest = time;
    }
  }
  return earliest;
}

export function updateEnemyBullets(
  state: EnemyBulletSystemState,
  dt: number,
  solids: readonly Solid[],
  playerBounds: Rect,
  worldBounds: Rect,
): EnemyBulletUpdate {
  if (dt <= 0) {
    return { state, hitPlayer: false };
  }

  let hitPlayer = false;
  const bullets: EnemyBulletState[] = [];
  for (const bullet of state.bullets) {
    const movement = {
      x: bullet.velocity.x * dt,
      y: bullet.velocity.y * dt,
    };
    const solidHitTime = earliestCollisionTime(bullet, movement, solids);
    const playerHitTime = sweptAabbTime(bullet.bounds, movement, playerBounds);
    if (
      playerHitTime !== null &&
      (solidHitTime === null ||
        playerHitTime < solidHitTime - COLLISION_EPSILON)
    ) {
      hitPlayer = true;
      continue;
    }
    if (solidHitTime !== null) {
      continue;
    }

    const moved = {
      ...bullet,
      bounds: {
        ...bullet.bounds,
        x: bullet.bounds.x + movement.x,
        y: bullet.bounds.y + movement.y,
      },
    };
    if (rectsOverlap(moved.bounds, worldBounds)) {
      bullets.push(moved);
    }
  }

  return {
    state: { ...state, bullets },
    hitPlayer,
  };
}
