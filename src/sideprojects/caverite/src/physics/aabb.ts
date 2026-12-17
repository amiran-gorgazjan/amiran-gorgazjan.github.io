import type { Rect, Vec2 } from "@/types";

export type Solid = Rect;

export interface AabbCollisions {
  readonly left: boolean;
  readonly right: boolean;
  readonly up: boolean;
  readonly down: boolean;
}

export interface AabbMoveResult {
  readonly rect: Rect;
  readonly moved: Vec2;
  readonly collisions: AabbCollisions;
}

export function rectsOverlap(first: Rect, second: Rect): boolean {
  return (
    first.x < second.x + second.width &&
    first.x + first.width > second.x &&
    first.y < second.y + second.height &&
    first.y + first.height > second.y
  );
}

function rangesOverlap(
  firstStart: number,
  firstLength: number,
  secondStart: number,
  secondLength: number,
): boolean {
  return (
    firstStart < secondStart + secondLength &&
    firstStart + firstLength > secondStart
  );
}

function resolveX(
  rect: Rect,
  amount: number,
  solids: readonly Solid[],
): { readonly x: number; readonly collided: boolean } {
  let resolvedX = rect.x + amount;
  let collided = false;

  for (const solid of solids) {
    if (!rangesOverlap(rect.y, rect.height, solid.y, solid.height)) {
      continue;
    }

    if (
      amount > 0 &&
      rect.x + rect.width <= solid.x &&
      resolvedX + rect.width >= solid.x
    ) {
      resolvedX = Math.min(resolvedX, solid.x - rect.width);
      collided = true;
    } else if (
      amount < 0 &&
      rect.x >= solid.x + solid.width &&
      resolvedX <= solid.x + solid.width
    ) {
      resolvedX = Math.max(resolvedX, solid.x + solid.width);
      collided = true;
    }
  }

  return { x: resolvedX, collided };
}

function resolveY(
  rect: Rect,
  amount: number,
  solids: readonly Solid[],
): { readonly y: number; readonly collided: boolean } {
  let resolvedY = rect.y + amount;
  let collided = false;

  for (const solid of solids) {
    if (!rangesOverlap(rect.x, rect.width, solid.x, solid.width)) {
      continue;
    }

    if (
      amount > 0 &&
      rect.y + rect.height <= solid.y &&
      resolvedY + rect.height >= solid.y
    ) {
      resolvedY = Math.min(resolvedY, solid.y - rect.height);
      collided = true;
    } else if (
      amount < 0 &&
      rect.y >= solid.y + solid.height &&
      resolvedY <= solid.y + solid.height
    ) {
      resolvedY = Math.max(resolvedY, solid.y + solid.height);
      collided = true;
    }
  }

  return { y: resolvedY, collided };
}

/**
 * Moves an initially non-overlapping body along X, then Y, stopping at solids.
 * Swept axis checks prevent tunneling through thin solids on large fixed steps.
 */
export function resolveAabbMove(
  rect: Rect,
  movement: Vec2,
  solids: readonly Solid[],
): AabbMoveResult {
  const horizontal = resolveX(rect, movement.x, solids);
  const horizontallyMoved = { ...rect, x: horizontal.x };
  const vertical = resolveY(horizontallyMoved, movement.y, solids);
  const resolvedRect = { ...horizontallyMoved, y: vertical.y };

  return {
    rect: resolvedRect,
    moved: {
      x: resolvedRect.x - rect.x,
      y: resolvedRect.y - rect.y,
    },
    collisions: {
      left: horizontal.collided && movement.x < 0,
      right: horizontal.collided && movement.x > 0,
      up: vertical.collided && movement.y < 0,
      down: vertical.collided && movement.y > 0,
    },
  };
}
