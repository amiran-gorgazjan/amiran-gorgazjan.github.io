import { describe, expect, it } from "vitest";

import {
  ENEMY_ALERT_DELAY_SECONDS,
  ENEMY_HEIGHT,
  ENEMY_MEMORY_SECONDS,
  ENEMY_SHOT_INTERVAL_SECONDS,
  ENEMY_SPEED,
  ENEMY_VERTEX_WAIT_SECONDS,
  ENEMY_WIDTH,
  createEnemyState,
  isEnemyAware,
  resetEnemyStates,
  updateEnemy,
  updateEnemies,
  type EnemyState,
} from "@/game/enemies";
import type { EnemyData } from "@/levels";
import type { Solid } from "@/physics";
import type { Vec2 } from "@/types";

function route(...waypoints: EnemyData["waypoints"]): EnemyData {
  return { waypoints };
}

function stepEnemy(
  state: EnemyState,
  definition: EnemyData,
  dt: number,
  solids: readonly Solid[] = [],
  visiblePlayerPosition: Vec2 | null = null,
): EnemyState {
  return updateEnemy(state, definition, dt, solids, {
    visiblePlayerPosition,
  }).state;
}

describe("enemy patrols", () => {
  it("starts with the linked route point centered in the lower 16x16 square", () => {
    const state = createEnemyState(
      route(
        { x: 24, y: 40 },
        { x: 40, y: 40 },
      ),
    );

    expect(state).toEqual({
      bounds: {
        x: 24 - ENEMY_WIDTH / 2,
        y: 40 - (ENEMY_HEIGHT - ENEMY_WIDTH / 2),
        width: ENEMY_WIDTH,
        height: ENEMY_HEIGHT,
      },
      targetWaypointIndex: 1,
      direction: 1,
      facing: 1,
      waitTimeRemaining: ENEMY_VERTEX_WAIT_SECONDS,
      lastKnownPlayerPosition: null,
      memoryTimeRemaining: 0,
      alertDelayRemaining: 0,
      shotTimeRemaining: 0,
    });
  });

  it("faces the first horizontal route intent, including after vertical travel", () => {
    const definition = route(
      { x: 40, y: 20 },
      { x: 40, y: 60 },
      { x: 8, y: 60 },
    );
    const state = createEnemyState(definition);

    expect(state.facing).toBe(-1);
    expect(stepEnemy(state, definition, 2.25).facing).toBe(-1);
  });

  it("waits two seconds at the initial and every reached vertex", () => {
    const definition = route(
      { x: 8, y: 14 },
      { x: 58, y: 14 },
      { x: 58, y: 64 },
    );
    const initial = createEnemyState(definition);

    const stillWaiting = stepEnemy(initial, definition, 1.5);
    const ready = stepEnemy(stillWaiting, definition, 0.5);
    const waitingAtSecondVertex = stepEnemy(ready, definition, 1.75);

    expect(stillWaiting.bounds).toEqual(initial.bounds);
    expect(stillWaiting.waitTimeRemaining).toBe(0.5);
    expect(ready.waitTimeRemaining).toBe(0);
    expect(waitingAtSecondVertex.bounds).toMatchObject({ x: 50, y: 0 });
    expect(waitingAtSecondVertex.waitTimeRemaining).toBe(1.25);
    expect(waitingAtSecondVertex.targetWaypointIndex).toBe(2);
  });

  it("moves toward the next waypoint at 50 pixels per second", () => {
    const definition = route(
      { x: 8, y: 14 },
      { x: 108, y: 14 },
    );

    const state = stepEnemy(createEnemyState(definition), definition, 2.5);

    expect(ENEMY_SPEED).toBe(50);
    expect(state.bounds.x).toBe(25);
    expect(state.bounds.y).toBe(0);
  });

  it("carries remaining movement across multiple route segments", () => {
    const definition = route(
      { x: 8, y: 14 },
      { x: 58, y: 14 },
      { x: 58, y: 64 },
    );

    const state = stepEnemy(createEnemyState(definition), definition, 5.5);

    expect(state.bounds).toMatchObject({ x: 50, y: 25 });
    expect(state.targetWaypointIndex).toBe(2);
    expect(state.direction).toBe(1);
  });

  it("ping-pongs at both ends of a route", () => {
    const definition = route(
      { x: 8, y: 14 },
      { x: 108, y: 14 },
    );

    const state = stepEnemy(createEnemyState(definition), definition, 11);

    expect(state.bounds.x).toBe(50);
    expect(state.targetWaypointIndex).toBe(1);
    expect(state.direction).toBe(1);
  });

  it("turns around only after waiting at a route end", () => {
    const definition = route(
      { x: 8, y: 14 },
      { x: 58, y: 14 },
    );

    const atEnd = stepEnemy(createEnemyState(definition), definition, 3);
    const almostReady = stepEnemy(atEnd, definition, 1.999);
    const ready = stepEnemy(almostReady, definition, 0.001);

    expect(atEnd.bounds.x).toBe(50);
    expect(atEnd.waitTimeRemaining).toBe(2);
    expect(atEnd.facing).toBe(1);
    expect(almostReady.facing).toBe(1);
    expect(ready.waitTimeRemaining).toBe(0);
    expect(ready.facing).toBe(-1);
  });

  it("stops at solid terrain and keeps targeting the blocked waypoint", () => {
    const definition = route(
      { x: 8, y: 14 },
      { x: 108, y: 14 },
    );
    const solid = { x: 40, y: 0, width: 16, height: 22 };

    const blocked = stepEnemy(createEnemyState(definition), definition, 3, [solid]);
    const stillBlocked = stepEnemy(blocked, definition, 1, [solid]);

    expect(blocked.bounds.x).toBe(24);
    expect(stillBlocked.bounds.x).toBe(24);
    expect(stillBlocked.targetWaypointIndex).toBe(1);
    expect(stillBlocked.direction).toBe(1);
  });

  it("updates multiple enemies and resets them to their initial patrol state", () => {
    const definitions = [
      route(
        { x: 8, y: 14 },
        { x: 108, y: 14 },
      ),
      route(
        { x: 24, y: 30 },
        { x: 24, y: 80 },
      ),
    ];
    const initial = resetEnemyStates(definitions);
    const moved = updateEnemies(initial, definitions, 2.5, []).states;

    expect(moved[0]?.bounds.x).toBe(25);
    expect(moved[1]?.bounds.y).toBe(41);
    expect(resetEnemyStates(definitions)).toEqual(initial);
  });
});

describe("enemy awareness and attacks", () => {
  const definition = route(
    { x: 8, y: 14 },
    { x: 108, y: 14 },
  );
  const platform: Solid = { x: 0, y: 22, width: 240, height: 16 };
  const player = { x: 180, y: 5 };

  it("telegraphs for 500ms before firing and beginning its chase", () => {
    const initial = createEnemyState(definition);
    const warning = updateEnemy(initial, definition, 0.499, [platform], {
      visiblePlayerPosition: player,
    });
    const firing = updateEnemy(warning.state, definition, 0.001, [platform], {
      visiblePlayerPosition: player,
    });
    const chasing = updateEnemy(firing.state, definition, 0.25, [platform], {
      visiblePlayerPosition: player,
    });

    expect(ENEMY_ALERT_DELAY_SECONDS).toBe(0.5);
    expect(isEnemyAware(warning.state)).toBe(true);
    expect(warning.state.bounds).toEqual(initial.bounds);
    expect(warning.shots).toEqual([]);
    expect(firing.shots).toHaveLength(1);
    expect(firing.shots[0]?.target).toEqual(player);
    expect(firing.state.bounds).toEqual(initial.bounds);
    expect(chasing.state.bounds.x).toBeCloseTo(initial.bounds.x + 12.5);
    expect(chasing.state.bounds.y).toBe(initial.bounds.y);
  });

  it("fires every 500ms for as long as it remains aware", () => {
    const update = updateEnemy(
      createEnemyState(definition),
      definition,
      1.5,
      [platform],
      { visiblePlayerPosition: player },
    );

    expect(ENEMY_SHOT_INTERVAL_SECONDS).toBe(0.5);
    expect(update.shots).toHaveLength(3);
    expect(update.shots.map((shot) => shot.target)).toEqual([
      player,
      player,
      player,
    ]);
  });

  it("chases and fires at the frozen last-known position for two seconds", () => {
    const acquired = updateEnemy(
      createEnemyState(definition),
      definition,
      0.5,
      [platform],
      { visiblePlayerPosition: player },
    );
    const remembered = updateEnemy(
      acquired.state,
      definition,
      1.99,
      [platform],
      { visiblePlayerPosition: null },
    );
    const forgotten = updateEnemy(
      remembered.state,
      definition,
      0.01,
      [platform],
      { visiblePlayerPosition: null },
    );

    expect(ENEMY_MEMORY_SECONDS).toBe(2);
    expect(isEnemyAware(remembered.state)).toBe(true);
    expect(remembered.state.lastKnownPlayerPosition).toEqual(player);
    expect(remembered.shots.map((shot) => shot.target)).toEqual([
      player,
      player,
      player,
    ]);
    expect(isEnemyAware(forgotten.state)).toBe(false);
    expect(forgotten.state.lastKnownPlayerPosition).toBeNull();
  });

  it("refreshes its target on reacquisition without a second warning delay", () => {
    const firstTarget = { x: 100, y: 5 };
    const secondTarget = { x: 200, y: 30 };
    const warned = updateEnemy(
      createEnemyState(definition),
      definition,
      0.25,
      [platform],
      { visiblePlayerPosition: firstTarget },
    );
    const firstShot = updateEnemy(warned.state, definition, 0.25, [platform], {
      visiblePlayerPosition: null,
    });
    const secondShot = updateEnemy(firstShot.state, definition, 0.5, [platform], {
      visiblePlayerPosition: secondTarget,
    });

    expect(firstShot.shots[0]?.target).toEqual(firstTarget);
    expect(secondShot.shots).toHaveLength(1);
    expect(secondShot.shots[0]?.target).toEqual(secondTarget);
    expect(secondShot.state.alertDelayRemaining).toBe(0);
    expect(secondShot.state.memoryTimeRemaining).toBe(ENEMY_MEMORY_SECONDS);
  });

  it("moves only horizontally and stops at its current platform edge", () => {
    const shortPlatform: Solid = { x: 0, y: 22, width: 48, height: 16 };
    const fired = updateEnemy(
      createEnemyState(definition),
      definition,
      0.5,
      [shortPlatform],
      { visiblePlayerPosition: { x: 200, y: -100 } },
    );
    const chased = updateEnemy(fired.state, definition, 2, [shortPlatform], {
      visiblePlayerPosition: { x: 200, y: -100 },
    });

    expect(chased.state.bounds.x).toBe(48 - ENEMY_WIDTH);
    expect(chased.state.bounds.y).toBe(0);
  });

  it("stops its chase at walls", () => {
    const wall: Solid = { x: 40, y: 0, width: 16, height: 22 };
    const fired = updateEnemy(
      createEnemyState(definition),
      definition,
      0.5,
      [platform, wall],
      { visiblePlayerPosition: player },
    );
    const chased = updateEnemy(fired.state, definition, 2, [platform, wall], {
      visiblePlayerPosition: player,
    });

    expect(chased.state.bounds.x).toBe(40 - ENEMY_WIDTH);
  });

  it("resumes the paused patrol state after forgetting the player", () => {
    const initial = createEnemyState(definition);
    const acquired = updateEnemy(initial, definition, 0.5, [platform], {
      visiblePlayerPosition: player,
    });
    const forgotten = updateEnemy(
      acquired.state,
      definition,
      ENEMY_MEMORY_SECONDS,
      [platform],
      { visiblePlayerPosition: null },
    );
    const patrolling = updateEnemy(
      forgotten.state,
      definition,
      1,
      [platform],
      { visiblePlayerPosition: null },
    );

    expect(isEnemyAware(forgotten.state)).toBe(false);
    expect(forgotten.state.targetWaypointIndex).toBe(initial.targetWaypointIndex);
    expect(forgotten.state.waitTimeRemaining).toBe(initial.waitTimeRemaining);
    expect(patrolling.state.waitTimeRemaining).toBe(
      ENEMY_VERTEX_WAIT_SECONDS - 1,
    );
  });

  it("collects indexed shots from multiple enemies", () => {
    const definitions = [definition, definition];
    const perceptions = definitions.map(() => ({
      visiblePlayerPosition: player,
    }));
    const update = updateEnemies(
      resetEnemyStates(definitions),
      definitions,
      0.5,
      [platform],
      perceptions,
    );

    expect(update.shots.map((shot) => shot.enemyIndex)).toEqual([0, 1]);
  });
});
