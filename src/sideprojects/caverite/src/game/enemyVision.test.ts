import { describe, expect, it } from "vitest";

import { createEnemyState } from "@/game/enemies";
import {
  ENEMY_VISION_ANGLE_RADIANS,
  ENEMY_VISION_RANGE,
  evaluateEnemyVision,
  evaluateEnemyVisions,
} from "@/game/enemyVision";
import type { EnemyData, Rect } from "@/levels";

function enemy(...waypoints: EnemyData["waypoints"]) {
  return createEnemyState({ waypoints });
}

const FAR_AWAY_PLAYER: Rect = {
  x: -1_000,
  y: -1_000,
  width: 8,
  height: 11,
};

describe("enemy vision", () => {
  it("places the eye 16px above the enemy base at its leading edge", () => {
    const state = enemy(
      { x: 8, y: 14 },
      { x: 108, y: 14 },
    );

    const vision = evaluateEnemyVision(state, FAR_AWAY_PLAYER, []);

    expect(vision.eye).toEqual({ x: 13, y: 6 });
  });

  it("builds a 240px triangle with a 60 degree total angle", () => {
    const state = enemy(
      { x: 8, y: 14 },
      { x: 108, y: 14 },
    );

    const vision = evaluateEnemyVision(state, FAR_AWAY_PLAYER, []);
    const halfHeight =
      Math.tan(ENEMY_VISION_ANGLE_RADIANS / 2) * ENEMY_VISION_RANGE;

    expect(ENEMY_VISION_RANGE).toBe(240);
    expect(ENEMY_VISION_ANGLE_RADIANS).toBe(Math.PI / 3);
    expect(vision.polygon).toHaveLength(3);
    expect(vision.polygon[1]?.x).toBeCloseTo(vision.eye.x + 240);
    expect(vision.polygon[1]?.y).toBeCloseTo(vision.eye.y - halfHeight);
    expect(vision.polygon[2]?.x).toBeCloseTo(vision.eye.x + 240);
    expect(vision.polygon[2]?.y).toBeCloseTo(vision.eye.y + halfHeight);
  });

  it("mirrors the eye and cone for a left-facing enemy", () => {
    const state = enemy(
      { x: 108, y: 14 },
      { x: 8, y: 14 },
    );

    const vision = evaluateEnemyVision(state, FAR_AWAY_PLAYER, []);

    expect(state.facing).toBe(-1);
    expect(vision.eye).toEqual({ x: 103, y: 6 });
    expect(vision.polygon.slice(1).every((point) => point.x < vision.eye.x)).toBe(
      true,
    );
  });

  it("sees any part of the player hitbox inside the unobstructed cone", () => {
    const state = enemy(
      { x: 8, y: 14 },
      { x: 108, y: 14 },
    );

    const inside = evaluateEnemyVision(
      state,
      { x: 100, y: 0, width: 8, height: 11 },
      [],
    );
    const edgeOverlap = evaluateEnemyVision(
      state,
      { x: 250, y: 100, width: 8, height: 11 },
      [],
    );
    const outside = evaluateEnemyVision(
      state,
      { x: 100, y: 110, width: 8, height: 11 },
      [],
    );

    expect(inside.seesPlayer).toBe(true);
    expect(edgeOverlap.seesPlayer).toBe(true);
    expect(outside.seesPlayer).toBe(false);
  });

  it("uses the clipped polygon for both occlusion and detection", () => {
    const state = enemy(
      { x: 8, y: 14 },
      { x: 108, y: 14 },
    );
    const wall = { x: 60, y: -300, width: 16, height: 600 };
    const player = { x: 100, y: 0, width: 8, height: 11 };

    const vision = evaluateEnemyVision(state, player, [wall]);

    expect(vision.seesPlayer).toBe(false);
    expect(Math.max(...vision.polygon.map((point) => point.x))).toBeCloseTo(60);
  });

  it("reuses only unchanged enemy results and remains equal to a fresh batch", () => {
    const states = [
      enemy({ x: 8, y: 14 }, { x: 108, y: 14 }),
      enemy({ x: 108, y: 30 }, { x: 8, y: 30 }),
    ];
    const player = { x: 80, y: 0, width: 8, height: 11 };
    const occluders = [{ x: 140, y: -20, width: 16, height: 80 }];
    const previous = evaluateEnemyVisions(states, player, occluders);
    const nextStates = [
      states[0]!,
      {
        ...states[1]!,
        bounds: { ...states[1]!.bounds, x: states[1]!.bounds.x - 1 },
      },
    ];

    const reused = evaluateEnemyVisions(nextStates, player, occluders, {
      states,
      playerBounds: player,
      occluders,
      visions: previous,
    });
    const fresh = evaluateEnemyVisions(nextStates, player, occluders);

    expect(reused).toEqual(fresh);
    expect(reused[0]).toBe(previous[0]);
    expect(reused[1]).not.toBe(previous[1]);
  });

  it("recomputes a result when the enemy turns", () => {
    const state = enemy({ x: 8, y: 14 }, { x: 108, y: 14 });
    const previous = evaluateEnemyVisions([state], FAR_AWAY_PLAYER, []);
    const turned = { ...state, facing: -1 as const };

    const reused = evaluateEnemyVisions([turned], FAR_AWAY_PLAYER, [], {
      states: [state],
      playerBounds: FAR_AWAY_PLAYER,
      occluders: [],
      visions: previous,
    });

    expect(reused).toEqual(
      evaluateEnemyVisions([turned], FAR_AWAY_PLAYER, []),
    );
    expect(reused[0]).not.toBe(previous[0]);
  });

  it("recomputes all results when player or occluder geometry changes", () => {
    const state = enemy({ x: 8, y: 14 }, { x: 108, y: 14 });
    const player = { x: 80, y: 0, width: 8, height: 11 };
    const occluders = [{ x: 140, y: -20, width: 16, height: 80 }];
    const previous = evaluateEnemyVisions([state], player, occluders);
    const reusable = {
      states: [state],
      playerBounds: player,
      occluders,
      visions: previous,
    };
    const movedPlayer = { ...player, x: player.x + 1 };
    const movedOccluders = [{ ...occluders[0]!, x: occluders[0]!.x + 1 }];

    const afterPlayerMove = evaluateEnemyVisions(
      [state],
      movedPlayer,
      occluders,
      reusable,
    );
    const afterOccluderMove = evaluateEnemyVisions(
      [state],
      player,
      movedOccluders,
      reusable,
    );

    expect(afterPlayerMove).toEqual(
      evaluateEnemyVisions([state], movedPlayer, occluders),
    );
    expect(afterOccluderMove).toEqual(
      evaluateEnemyVisions([state], player, movedOccluders),
    );
    expect(afterPlayerMove[0]).not.toBe(previous[0]);
    expect(afterOccluderMove[0]).not.toBe(previous[0]);
  });
});
