import { describe, expect, it } from "vitest";

import {
  createSpringStates,
  SPRING_BOUNCE_SPEED,
  SPRING_COOLDOWN_SECONDS,
  SPRING_SIDE_SPEED,
  SPRING_SUPER_BOUNCE_SPEED,
  SPRING_SUPER_SIDE_SPEED,
  springSquash,
  updateSprings,
} from "@/game/springs";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import {
  createPlayerState,
  DEFAULT_PLAYER_CONFIG,
  updatePlayer,
  type PlayerState,
} from "@/player";

const UP_SPRING = { x: 32, y: 64, width: 32, height: 16, direction: "up" as const };
const LEFT_SPRING = { x: 64, y: 32, width: 16, height: 32, direction: "left" as const };
const RIGHT_SPRING = { x: 96, y: 32, width: 16, height: 32, direction: "right" as const };

function playerOverlapping(spring: typeof UP_SPRING, overrides: Partial<PlayerState> = {}): PlayerState {
  const base = createPlayerState(
    { x: spring.x + 8, y: spring.y - 10 },
    DEFAULT_PLAYER_CONFIG,
  );
  return {
    ...base,
    dashAvailable: false,
    stamina: 10,
    velocity: { x: 40, y: 120 },
    ...overrides,
  };
}

describe("springs", () => {
  it("bounces up, preserves horizontal speed, and refills dash + stamina", () => {
    const player = playerOverlapping(UP_SPRING);
    const update = updateSprings(createSpringStates([UP_SPRING]), 0.016, player);

    expect(update.events).toEqual([{ springIndex: 0, super: false, direction: "up" }]);
    expect(update.player.velocity).toEqual({ x: 40, y: -SPRING_BOUNCE_SPEED });
    expect(update.player.dashAvailable).toBe(true);
    expect(update.player.dashTimeRemaining).toBe(0);
    expect(update.player.stamina).toBe(DEFAULT_PLAYER_CONFIG.maximumStamina);
    expect(update.player.grounded).toBe(false);
    expect(update.player.bounds.y).toBe(UP_SPRING.y - player.bounds.height);
    expect(update.states[0]?.cooldownRemaining).toBeCloseTo(SPRING_COOLDOWN_SECONDS, 5);
  });

  it("kicks sideways with added upward momentum and faces the bounce", () => {
    const left = updateSprings(
      createSpringStates([LEFT_SPRING]),
      0.016,
      playerOverlapping({ ...LEFT_SPRING, direction: "up" }),
    );
    expect(left.player.velocity).toEqual({ x: -SPRING_SIDE_SPEED, y: -SPRING_BOUNCE_SPEED });
    expect(left.player.facing).toBe(-1);
    expect(left.player.dashAvailable).toBe(true);

    const right = updateSprings(
      createSpringStates([RIGHT_SPRING]),
      0.016,
      playerOverlapping({ ...RIGHT_SPRING, direction: "up" }),
    );
    expect(right.player.velocity).toEqual({ x: SPRING_SIDE_SPEED, y: -SPRING_BOUNCE_SPEED });
    expect(right.player.facing).toBe(1);
  });

  it("super-bounces when dashing down into the pad", () => {
    const dashing = playerOverlapping(UP_SPRING, {
      dashAvailable: false,
      dashDirection: { x: 0, y: 1 },
      dashTimeRemaining: 0.15,
      velocity: { x: 0, y: 240 },
    });
    const update = updateSprings(createSpringStates([UP_SPRING]), 0.016, dashing);

    expect(update.events).toEqual([{ springIndex: 0, super: true, direction: "up" }]);
    expect(update.player.velocity).toEqual({ x: 0, y: -SPRING_SUPER_BOUNCE_SPEED });
    expect(update.player.dashAvailable).toBe(true);

    const sideDashing = playerOverlapping(
      { ...LEFT_SPRING, direction: "up" },
      {
        dashDirection: { x: 0.7, y: 0.7 },
        dashTimeRemaining: 0.1,
      },
    );
    const side = updateSprings(createSpringStates([LEFT_SPRING]), 0.016, sideDashing);
    expect(side.events[0]?.super).toBe(true);
    expect(side.player.velocity).toEqual({
      x: -SPRING_SUPER_SIDE_SPEED,
      y: -SPRING_SUPER_BOUNCE_SPEED,
    });
  });

  it("ignores sideways dashes for the super boost", () => {
    const dashing = playerOverlapping(UP_SPRING, {
      dashDirection: { x: 1, y: 0 },
      dashTimeRemaining: 0.15,
    });
    const update = updateSprings(createSpringStates([UP_SPRING]), 0.016, dashing);

    expect(update.events[0]?.super).toBe(false);
    expect(update.player.velocity.y).toBe(-SPRING_BOUNCE_SPEED);
  });

  it("upgrades a compressing pad when the player dashes down onto it", () => {
    const frame = 1 / 60;
    const player = playerOverlapping(UP_SPRING);
    const landed = updateSprings(createSpringStates([UP_SPRING]), frame, player);
    expect(landed.events).toEqual([{ springIndex: 0, super: false, direction: "up" }]);
    expect(landed.player.bounds.y + landed.player.bounds.height).toBe(UP_SPRING.y);

    const dashed = updatePlayer(
      landed.player,
      frame,
      {
        moveX: 0,
        moveY: 1,
        jumpPressed: false,
        dashPressed: true,
        climbHeld: false,
      },
      [],
    ).state;
    expect(dashed.dashTimeRemaining).toBeGreaterThan(0);
    expect(dashed.dashDirection.y).toBeGreaterThan(0);
    expect(dashed.bounds.y + dashed.bounds.height).toBeGreaterThan(UP_SPRING.y);

    const upgrade = updateSprings(landed.states, frame, dashed);
    expect(upgrade.events).toEqual([{ springIndex: 0, super: true, direction: "up" }]);
    expect(upgrade.player.velocity.y).toBe(-SPRING_SUPER_BOUNCE_SPEED);
    expect(upgrade.player.dashAvailable).toBe(true);
    expect(upgrade.player.dashTimeRemaining).toBe(0);
    expect(upgrade.player.bounds.y + upgrade.player.bounds.height).toBe(UP_SPRING.y);
  });

  it("does not retrigger during cooldown and animates the squash", () => {
    const states = createSpringStates([UP_SPRING]);
    const player = playerOverlapping(UP_SPRING);
    const first = updateSprings(states, 0.016, player);
    expect(first.events).toHaveLength(1);
    expect(springSquash(first.states[0]!)).toBeCloseTo(0, 5);

    const stillOverlapping = playerOverlapping(UP_SPRING, {
      velocity: { x: 0, y: 80 },
    });
    const mid = updateSprings(first.states, 0.15, stillOverlapping);
    expect(mid.events).toHaveLength(0);
    expect(springSquash(mid.states[0]!)).toBeGreaterThan(0.9);

    const settled = updateSprings(mid.states, 0.2, mid.player);
    expect(springSquash(settled.states[0]!)).toBe(0);
  });

  it("bounces only once per frame across overlapping pads", () => {
    const twin = { ...UP_SPRING, x: UP_SPRING.x + 4 };
    const update = updateSprings(
      createSpringStates([UP_SPRING, twin]),
      0.016,
      playerOverlapping(UP_SPRING),
    );
    expect(update.events).toHaveLength(1);
  });

  it("parses spring rectangles with facing from Tiled objects", () => {
    const level = createLevelFromTiled({
      orientation: "orthogonal",
      width: 4,
      height: 4,
      tilewidth: 16,
      tileheight: 16,
      layers: [
        { id: 1, name: "tiles", type: "tilelayer", width: 4, height: 4, data: new Array(16).fill(0) },
        {
          id: 2,
          name: "entities",
          type: "objectgroup",
          objects: [
            { id: 1, name: "spawn", x: 0, y: 0, width: 16, height: 32 },
            { id: 2, name: "goal", x: 32, y: 0, width: 16, height: 16 },
            { id: 3, name: "spring", x: 16, y: 32, width: 32, height: 16 },
            {
              id: 4,
              name: "spring",
              x: 48,
              y: 0,
              width: 16,
              height: 32,
              properties: [{ name: "direction", type: "string", value: "left" }],
            },
          ],
        },
      ],
      tilesets: [
        { firstgid: 1, name: "poc-ground", image: "x.png", tilewidth: 16, tileheight: 16, columns: 8 },
      ],
    });

    expect(level.springs).toEqual([
      { x: 16, y: 32, width: 32, height: 16, direction: "up" },
      { x: 48, y: 0, width: 16, height: 32, direction: "left" },
    ]);
  });

  it("rejects springs with an unknown facing", () => {
    expect(() =>
      createLevelFromTiled({
        orientation: "orthogonal",
        width: 2,
        height: 2,
        tilewidth: 16,
        tileheight: 16,
        layers: [
          { id: 1, name: "tiles", type: "tilelayer", width: 2, height: 2, data: [0, 0, 0, 0] },
          {
            id: 2,
            name: "entities",
            type: "objectgroup",
            objects: [
              { id: 1, name: "spawn", x: 0, y: 0, width: 16, height: 32 },
              { id: 2, name: "goal", x: 16, y: 0, width: 16, height: 16 },
              {
                id: 3,
                name: "spring",
                x: 0,
                y: 16,
                width: 32,
                height: 16,
                properties: [{ name: "direction", type: "string", value: "diagonal" }],
              },
            ],
          },
        ],
        tilesets: [
          { firstgid: 1, name: "poc-ground", image: "x.png", tilewidth: 16, tileheight: 16, columns: 8 },
        ],
      }),
    ).toThrow('"direction" of "up", "left", or "right"');
  });
});
