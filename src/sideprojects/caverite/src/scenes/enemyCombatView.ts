import type { EnemyBulletState } from "@/game/enemyBullets";
import type { EnemyState } from "@/game/enemies";
import {
  evaluateEnemyVisions,
  type EnemyVision,
  type ReusableEnemyVisions,
} from "@/game/enemyVision";
import type { Rect } from "@/levels";
import type { Solid } from "@/physics";
import {
  syncEnemyBulletView,
  type EnemyBulletView,
} from "@/scenes/enemyBulletView";
import {
  syncEnemyViews,
  type EnemyView,
} from "@/scenes/enemyView";

export interface EnemyCombatViewSync {
  readonly enemyViews: readonly EnemyView[];
  readonly enemyStates: readonly EnemyState[];
  readonly playerBounds: Rect;
  readonly solids: readonly Solid[];
  readonly bulletView: EnemyBulletView;
  readonly bullets: readonly EnemyBulletState[];
  readonly reusableVisions?: ReusableEnemyVisions;
}

/**
 * Synchronizes all enemy-combat presentation for one frame. The returned
 * visions are useful for deterministic tests and performance instrumentation;
 * callers rendering a scene can ignore them.
 */
export function syncEnemyCombatViews(
  input: EnemyCombatViewSync,
): readonly EnemyVision[] {
  const visions = evaluateEnemyVisions(
    input.enemyStates,
    input.playerBounds,
    input.solids,
    input.reusableVisions,
  );
  syncEnemyViews(input.enemyViews, input.enemyStates, visions);
  syncEnemyBulletView(input.bulletView, input.bullets);
  return visions;
}
