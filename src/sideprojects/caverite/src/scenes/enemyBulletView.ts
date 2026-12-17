import type Phaser from "phaser";

import type { EnemyBulletState } from "@/game/enemyBullets";

const BULLET_COLOR = 0xfff1a8;
const BULLET_OUTLINE_COLOR = 0xf59e0b;

export interface EnemyBulletGraphicsView {
  clear(): EnemyBulletGraphicsView;
  fillStyle(color: number): EnemyBulletGraphicsView;
  fillRect(x: number, y: number, width: number, height: number): EnemyBulletGraphicsView;
  lineStyle(width: number, color: number): EnemyBulletGraphicsView;
  strokeRect(
    x: number,
    y: number,
    width: number,
    height: number,
  ): EnemyBulletGraphicsView;
}

export interface EnemyBulletView {
  readonly graphics: EnemyBulletGraphicsView;
}

export function createEnemyBulletView(scene: Phaser.Scene): EnemyBulletView {
  return { graphics: scene.add.graphics().setDepth(5) };
}

export function syncEnemyBulletView(
  view: EnemyBulletView,
  bullets: readonly EnemyBulletState[],
): void {
  view.graphics.clear();
  for (const bullet of bullets) {
    view.graphics
      .fillStyle(BULLET_COLOR)
      .fillRect(
        bullet.bounds.x,
        bullet.bounds.y,
        bullet.bounds.width,
        bullet.bounds.height,
      )
      .lineStyle(1, BULLET_OUTLINE_COLOR)
      .strokeRect(
        bullet.bounds.x,
        bullet.bounds.y,
        bullet.bounds.width,
        bullet.bounds.height,
      );
  }
}
