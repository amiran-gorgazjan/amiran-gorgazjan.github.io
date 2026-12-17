import { describe, expect, it } from "vitest";

import {
  ENEMY_BULLET_SIZE,
  ENEMY_BULLET_SPEED,
  addEnemyShots,
  createEnemyBulletSystemState,
  updateEnemyBullets,
} from "@/game/enemyBullets";

const WORLD = { x: 0, y: 0, width: 320, height: 180 };
const FAR_PLAYER = { x: 280, y: 150, width: 8, height: 11 };

describe("enemy bullets", () => {
  it("spawns a 4px projectile with normalized velocity toward the target", () => {
    const state = addEnemyShots(createEnemyBulletSystemState(), [
      { origin: { x: 10, y: 20 }, target: { x: 13, y: 24 } },
    ]);

    expect(ENEMY_BULLET_SIZE).toBe(4);
    expect(ENEMY_BULLET_SPEED).toBe(960);
    expect(state.bullets).toEqual([
      {
        id: 0,
        bounds: { x: 8, y: 18, width: 4, height: 4 },
        velocity: { x: 576, y: 768 },
      },
    ]);
    expect(state.nextId).toBe(1);
  });

  it("ignores a shot whose origin and target coincide", () => {
    const state = addEnemyShots(createEnemyBulletSystemState(), [
      { origin: { x: 10, y: 20 }, target: { x: 10, y: 20 } },
    ]);

    expect(state).toEqual(createEnemyBulletSystemState());
  });

  it("moves every active projectile according to delta time", () => {
    const initial = addEnemyShots(createEnemyBulletSystemState(), [
      { origin: { x: 10, y: 20 }, target: { x: 100, y: 20 } },
      { origin: { x: 30, y: 20 }, target: { x: 30, y: 100 } },
    ]);
    const update = updateEnemyBullets(initial, 0.0625, [], FAR_PLAYER, WORLD);

    expect(update.hitPlayer).toBe(false);
    expect(update.state.bullets[0]?.bounds).toMatchObject({ x: 68, y: 18 });
    expect(update.state.bullets[1]?.bounds).toMatchObject({ x: 28, y: 78 });
  });

  it("removes bullets when solid terrain blocks them", () => {
    const initial = addEnemyShots(createEnemyBulletSystemState(), [
      { origin: { x: 10, y: 20 }, target: { x: 100, y: 20 } },
    ]);
    const update = updateEnemyBullets(
      initial,
      0.5,
      [{ x: 40, y: 0, width: 16, height: 80 }],
      FAR_PLAYER,
      WORLD,
    );

    expect(update.hitPlayer).toBe(false);
    expect(update.state.bullets).toEqual([]);
  });

  it("culls bullets after they leave the level bounds", () => {
    const initial = addEnemyShots(createEnemyBulletSystemState(), [
      { origin: { x: 310, y: 20 }, target: { x: 400, y: 20 } },
    ]);
    const update = updateEnemyBullets(initial, 0.25, [], FAR_PLAYER, WORLD);

    expect(update.state.bullets).toEqual([]);
  });

  it("detects a swept player hit even when the bullet crosses in one step", () => {
    const initial = addEnemyShots(createEnemyBulletSystemState(), [
      { origin: { x: 10, y: 20 }, target: { x: 200, y: 20 } },
    ]);
    const update = updateEnemyBullets(
      initial,
      0.5,
      [],
      { x: 70, y: 15, width: 8, height: 11 },
      WORLD,
    );

    expect(update.hitPlayer).toBe(true);
    expect(update.state.bullets).toEqual([]);
  });

  it("lets terrain shield the player from a bullet", () => {
    const initial = addEnemyShots(createEnemyBulletSystemState(), [
      { origin: { x: 10, y: 20 }, target: { x: 200, y: 20 } },
    ]);
    const update = updateEnemyBullets(
      initial,
      0.5,
      [{ x: 50, y: 0, width: 16, height: 80 }],
      { x: 80, y: 15, width: 8, height: 11 },
      WORLD,
    );

    expect(update.hitPlayer).toBe(false);
    expect(update.state.bullets).toEqual([]);
  });
});
