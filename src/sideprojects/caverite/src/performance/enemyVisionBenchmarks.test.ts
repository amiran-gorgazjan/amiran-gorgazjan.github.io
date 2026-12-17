import { describe, expect, it, vi } from "vitest";
// The fixtures supply their own views. Avoid Phaser canvas detection in happy-dom.
vi.mock("phaser", () => ({ default: {} }));

import { evaluateEnemyVisions } from "@/game/enemyVision";
import {
  createEnemyCombatFrameFixture,
  createVisiblePlayerEnemyCombatFrameFixture,
  RAY_SEGMENTS_PER_OPERATION,
  runEnemyCombatFrameFixture,
  runRaySegmentDistanceWorkload,
} from "@/performance/enemyVisionBenchmarks";

describe("enemy vision benchmark fixtures", () => {
  it("uses a deterministic mixed ray-segment workload", () => {
    const first = runRaySegmentDistanceWorkload();
    const second = runRaySegmentDistanceWorkload();

    expect(RAY_SEGMENTS_PER_OPERATION).toBe(96);
    expect(Number.isFinite(first)).toBe(true);
    expect(second).toBe(first);
  });

  it("runs both combat-frame vision passes through real production paths", () => {
    const fixture = createEnemyCombatFrameFixture();
    const result = runEnemyCombatFrameFixture(fixture);

    expect(fixture.states).toHaveLength(6);
    expect(fixture.solids).toHaveLength(18);
    expect(fixture.states.some((state) => state.facing === -1)).toBe(true);
    expect(fixture.states.some((state) => state.facing === 1)).toBe(true);
    expect(result.perceptionVisions).toHaveLength(6);
    expect(result.displayVisions).toHaveLength(6);
    expect(result.displayVisions).not.toBe(result.perceptionVisions);
    expect(result.perceptionVisions.some((vision) => vision.seesPlayer)).toBe(
      true,
    );
    expect(result.perceptionVisions.some((vision) => !vision.seesPlayer)).toBe(
      true,
    );
  });

  it("reuses unchanged perception results without changing display vision", () => {
    const fixture = createEnemyCombatFrameFixture();
    const result = runEnemyCombatFrameFixture(fixture);
    const freshDisplayVisions = evaluateEnemyVisions(
      result.states,
      fixture.playerBounds,
      fixture.solids,
    );

    expect(result.displayVisions).toEqual(freshDisplayVisions);
    expect(
      result.displayVisions.flatMap((vision, index) =>
        vision === result.perceptionVisions[index] ? [index] : [],
      ),
    ).toEqual([0, 2, 3, 5]);
  });

  it("covers the slow frame where every enemy sees and chases the player", () => {
    const fixture = createVisiblePlayerEnemyCombatFrameFixture();
    const result = runEnemyCombatFrameFixture(fixture);

    expect(fixture.states).toHaveLength(6);
    expect(fixture.solids).toHaveLength(18);
    expect(result.perceptionVisions.every((vision) => vision.seesPlayer)).toBe(
      true,
    );
    expect(
      result.states.every((state) => state.lastKnownPlayerPosition !== null),
    ).toBe(true);
    expect(
      result.displayVisions.every(
        (vision, index) => vision !== result.perceptionVisions[index],
      ),
    ).toBe(true);
  });

  it("synchronizes representative enemy and bullet views", () => {
    const result = runEnemyCombatFrameFixture(
      createEnemyCombatFrameFixture(),
    );

    expect(result.enemyViewPointCount).toBe(
      result.displayVisions.reduce(
        (total, vision) => total + vision.polygon.length,
        0,
      ),
    );
    expect(result.bulletViewRectangleCount).toBe(result.bullets.length);
    expect(Number.isFinite(result.checksum)).toBe(true);
  });
});
