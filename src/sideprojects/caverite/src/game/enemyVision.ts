import {
  enemyEyePosition,
  type EnemyState,
} from "@/game/enemies";
import type { Rect, Vec2 } from "@/types";
import {
  computeVisibilityPolygon,
  visibilityPolygonIntersectsRect,
} from "@/visibility/visibility";

export const ENEMY_VISION_RANGE = 15 * 16;
export const ENEMY_VISION_ANGLE_RADIANS = Math.PI / 3;

export interface EnemyVision {
  readonly eye: Vec2;
  readonly polygon: readonly Vec2[];
  readonly seesPlayer: boolean;
}

export interface ReusableEnemyVisions {
  readonly states: readonly EnemyState[];
  readonly playerBounds: Rect;
  readonly occluders: readonly Rect[];
  readonly visions: readonly EnemyVision[];
}

function sameRect(left: Rect, right: Rect): boolean {
  return (
    left.x === right.x &&
    left.y === right.y &&
    left.width === right.width &&
    left.height === right.height
  );
}

function sameOccluders(
  left: readonly Rect[],
  right: readonly Rect[],
): boolean {
  return (
    left.length === right.length &&
    left.every(
      (occluder, index) =>
        right[index] !== undefined && sameRect(occluder, right[index]),
    )
  );
}

function sameVisionGeometry(left: EnemyState, right: EnemyState): boolean {
  return left.facing === right.facing && sameRect(left.bounds, right.bounds);
}

function visionField(state: EnemyState, eye: Vec2): readonly Vec2[] {
  const halfHeight =
    Math.tan(ENEMY_VISION_ANGLE_RADIANS / 2) * ENEMY_VISION_RANGE;
  const farX = eye.x + state.facing * ENEMY_VISION_RANGE;
  return [
    eye,
    { x: farX, y: eye.y - halfHeight },
    { x: farX, y: eye.y + halfHeight },
  ];
}

export function evaluateEnemyVision(
  state: EnemyState,
  playerBounds: Rect,
  occluders: readonly Rect[],
): EnemyVision {
  const eye = enemyEyePosition(state);
  const polygon = computeVisibilityPolygon({
    source: eye,
    field: visionField(state, eye),
    occluders,
  });
  return {
    eye,
    polygon,
    seesPlayer: visibilityPolygonIntersectsRect(polygon, playerBounds),
  };
}

export function evaluateEnemyVisions(
  states: readonly EnemyState[],
  playerBounds: Rect,
  occluders: readonly Rect[],
  reusable?: ReusableEnemyVisions,
): readonly EnemyVision[] {
  const sharedInputsMatch =
    reusable !== undefined &&
    sameRect(playerBounds, reusable.playerBounds) &&
    sameOccluders(occluders, reusable.occluders);

  return states.map((state, index) => {
    const previousState = reusable?.states[index];
    const previousVision = reusable?.visions[index];
    return sharedInputsMatch &&
      previousState !== undefined &&
      previousVision !== undefined &&
      sameVisionGeometry(state, previousState)
      ? previousVision
      : evaluateEnemyVision(state, playerBounds, occluders);
  });
}
