import { describe, expect, it } from "vitest";

import {
  createPlayerState,
  DEFAULT_PLAYER_CONFIG,
  isTerminalFalling,
  updatePlayer,
  updatePlayerFly,
  type PlayerInput,
  type PlayerState,
} from "@/player";
import type { Solid } from "@/physics";

const NO_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  jumpPressed: false,
  dashPressed: false,
  climbHeld: false,
};
const FLY_RIGHT: PlayerInput = { ...NO_INPUT, moveX: 1 };
const FLY_UP: PlayerInput = { ...NO_INPUT, moveY: -1 };
const FLY_UP_RIGHT: PlayerInput = { ...NO_INPUT, moveX: 1, moveY: -1 };
const FRAME = 1 / 60;

const WALL: Solid = {
  x: DEFAULT_PLAYER_CONFIG.width,
  y: -40,
  width: 10,
  height: 80,
};

function fly(
  state: Readonly<PlayerState>,
  dt: number,
  input: Readonly<PlayerInput> = NO_INPUT,
) {
  return updatePlayerFly(state, dt, input);
}

describe("updatePlayerFly", () => {
  it("hovers in place with no gravity", () => {
    const start = createPlayerState({ x: 10, y: 20 });
    const { state } = fly(start, 0.25);

    expect(state.bounds).toEqual(start.bounds);
    expect(state.velocity).toEqual({ x: 0, y: 0 });
    expect(state.grounded).toBe(false);
  });

  it("flies horizontally and vertically from move input", () => {
    const start = createPlayerState({ x: 0, y: 0 });
    const right = fly(start, FRAME, FLY_RIGHT).state;
    const up = fly(start, FRAME, FLY_UP).state;

    expect(right.velocity).toEqual({
      x: DEFAULT_PLAYER_CONFIG.flySpeed,
      y: 0,
    });
    expect(right.bounds.x).toBeCloseTo(DEFAULT_PLAYER_CONFIG.flySpeed * FRAME);
    expect(right.bounds.y).toBe(0);
    expect(right.facing).toBe(1);

    expect(up.velocity).toEqual({
      x: 0,
      y: -DEFAULT_PLAYER_CONFIG.flySpeed,
    });
    expect(up.bounds.y).toBeCloseTo(-DEFAULT_PLAYER_CONFIG.flySpeed * FRAME);
    expect(up.bounds.x).toBe(0);
  });

  it("normalizes diagonal flight so it is not faster than axis-aligned", () => {
    const { state } = fly(createPlayerState({ x: 0, y: 0 }), FRAME, FLY_UP_RIGHT);
    const speed = Math.hypot(state.velocity.x, state.velocity.y);

    expect(speed).toBeCloseTo(DEFAULT_PLAYER_CONFIG.flySpeed);
    expect(state.velocity.x).toBeCloseTo(
      DEFAULT_PLAYER_CONFIG.flySpeed / Math.SQRT2,
    );
    expect(state.velocity.y).toBeCloseTo(
      -DEFAULT_PLAYER_CONFIG.flySpeed / Math.SQRT2,
    );
  });

  it("ignores solids, jump, dash, and climb", () => {
    const start: PlayerState = {
      ...createPlayerState({ x: 0, y: 0 }),
      facing: -1,
    };
    const { state } = updatePlayerFly(
      start,
      FRAME,
      { moveX: 1, moveY: 0, jumpPressed: true, dashPressed: true, climbHeld: true },
    );
    const blocked = updatePlayer(start, FRAME, FLY_RIGHT, [WALL]).state;

    expect(state.bounds.x).toBeCloseTo(DEFAULT_PLAYER_CONFIG.flySpeed * FRAME);
    expect(state.bounds.x).toBeGreaterThan(blocked.bounds.x);
    expect(state.dashTimeRemaining).toBe(0);
    expect(state.climbDirection).toBe(0);
    expect(state.velocity.y).toBe(0);
    expect(state.facing).toBe(1);
  });

  it("stands up from a compact pose and restores stamina", () => {
    const crouched: PlayerState = {
      ...createPlayerState({ x: 0, y: 8 }),
      bounds: {
        x: 0,
        y: 8,
        width: DEFAULT_PLAYER_CONFIG.width,
        height: DEFAULT_PLAYER_CONFIG.crouchSize,
      },
      crouching: true,
      stamina: 12,
    };
    const { state } = fly(crouched, FRAME);

    expect(state.crouching).toBe(false);
    expect(state.rolling).toBe(false);
    expect(state.bounds.height).toBe(DEFAULT_PLAYER_CONFIG.height);
    expect(state.bounds.y).toBe(
      crouched.bounds.y +
        crouched.bounds.height -
        DEFAULT_PLAYER_CONFIG.height,
    );
    expect(state.stamina).toBe(DEFAULT_PLAYER_CONFIG.maximumStamina);
    expect(state.dashAvailable).toBe(true);
    expect(state.flying).toBe(true);
  });

  it("stops wall-slide and air-wind loops when flight begins", () => {
    const sliding = fly(
      {
        ...createPlayerState({ x: 0, y: 0 }),
        wallSlideDirection: 1,
      },
      FRAME,
    );
    const falling = fly(
      {
        ...createPlayerState({ x: 0, y: 0 }),
        velocity: { x: 0, y: DEFAULT_PLAYER_CONFIG.maximumFallSpeed },
      },
      FRAME,
    );

    expect(sliding.events).toContain("wallSlideStop");
    expect(falling.events).toContain("airWindStop");
  });

  it("returns the same state when dt is 0", () => {
    const start = createPlayerState({ x: 4, y: 5 });
    const result = fly(start, 0, FLY_RIGHT);

    expect(result.state).toBe(start);
    expect(result.events).toEqual([]);
  });

  it("rejects a negative dt", () => {
    expect(() => fly(createPlayerState({ x: 0, y: 0 }), -0.01)).toThrow(
      RangeError,
    );
  });

  it("does not treat downward flight as terminal free-fall", () => {
    const { state } = fly(createPlayerState({ x: 0, y: 0 }), FRAME, {
      ...NO_INPUT,
      moveY: 1,
    });

    expect(state.velocity.y).toBe(DEFAULT_PLAYER_CONFIG.flySpeed);
    expect(state.velocity.y).toBeGreaterThan(
      DEFAULT_PLAYER_CONFIG.maximumFallSpeed,
    );
    expect(
      isTerminalFalling(state, DEFAULT_PLAYER_CONFIG.maximumFallSpeed),
    ).toBe(false);
  });

  it("falls under gravity again once flight ends", () => {
    const hovering = fly(createPlayerState({ x: 0, y: 0 }), FRAME).state;
    const falling = updatePlayer(hovering, FRAME, NO_INPUT, []).state;

    expect(hovering.flying).toBe(true);
    expect(falling.flying).toBe(false);
    expect(hovering.velocity.y).toBe(0);
    expect(falling.velocity.y).toBeGreaterThan(0);
    expect(falling.bounds.y).toBeGreaterThan(hovering.bounds.y);
  });
});
