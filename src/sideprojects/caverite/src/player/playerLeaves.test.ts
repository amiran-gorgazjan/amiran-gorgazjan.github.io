import { describe, expect, it } from "vitest";

import type { Solid } from "@/physics";
import {
  createPlayerState,
  DEFAULT_PLAYER_CONFIG,
  updatePlayer,
  type PlayerInput,
  type PlayerState,
} from "@/player";

const FRAME = 1 / 60;
const NO_INPUT: PlayerInput = {
  moveX: 0,
  moveY: 0,
  jumpPressed: false,
  dashPressed: false,
  climbHeld: false,
};
const MOVE_RIGHT: PlayerInput = { ...NO_INPUT, moveX: 1 };
const MOVE_LEFT: PlayerInput = { ...NO_INPUT, moveX: -1 };
const MOVE_UP: PlayerInput = { ...NO_INPUT, moveY: -1 };
const DASH: PlayerInput = { ...NO_INPUT, dashPressed: true };
const JUMP: PlayerInput = { ...NO_INPUT, jumpPressed: true };
const CLIMB_RIGHT: PlayerInput = { ...NO_INPUT, moveX: 1, climbHeld: true };
const CONFIG = DEFAULT_PLAYER_CONFIG;

const FIRST_LEAF: Solid = { x: 0, y: 40, width: 16, height: 16 };
const SECOND_LEAF: Solid = { x: 0, y: 56, width: 16, height: 16 };
const STACKED_LEAVES: readonly Solid[] = [FIRST_LEAF, SECOND_LEAF];

function step(
  state: Readonly<PlayerState>,
  input: Readonly<PlayerInput> = NO_INPUT,
  solids: readonly Solid[] = [],
  leafTiles: readonly Solid[] = STACKED_LEAVES,
  dt = FRAME,
): PlayerState {
  return updatePlayer(state, dt, input, solids, CONFIG, [], leafTiles).state;
}

function overlappingFirstLeaf(): PlayerState {
  return createPlayerState({ x: 1, y: FIRST_LEAF.y });
}

describe("leaf occupancy", () => {
  it("uses a speed between crouching and running", () => {
    expect(CONFIG.leafSpeed).toBeGreaterThan(CONFIG.crouchSpeed);
    expect(CONFIG.leafSpeed).toBeLessThan(CONFIG.runSpeed);
  });

  it("enters the first leaf when falling onto a stack instead of passing through", () => {
    const falling = {
      ...createPlayerState({ x: 1, y: 0 }),
      velocity: { x: 0, y: 8000 },
      dashAvailable: false,
    };
    const next = step(falling, NO_INPUT, [], STACKED_LEAVES, 1);

    expect(next.inLeaves).toBe(true);
    expect(next.bounds.height).toBe(CONFIG.crouchSize);
    expect(next.bounds.width).toBe(CONFIG.width);
    expect(next.bounds.y).toBe(FIRST_LEAF.y);
    expect(next.bounds.y + next.bounds.height).toBeLessThanOrEqual(
      FIRST_LEAF.y + FIRST_LEAF.height,
    );
    expect(next.rolling).toBe(false);
    expect(next.crouching).toBe(false);
    expect(next.dashTimeRemaining).toBe(0);
    expect(next.dashAvailable).toBe(true);
    expect(next.climbDirection).toBe(0);
  });

  it("enters from the left, right, and below by moving toward the canopy", () => {
    const leaf: Solid = { x: 32, y: 16, width: 16, height: 16 };
    const fromLeft = step(
      createPlayerState({ x: 32 - CONFIG.width - 1, y: 14 }),
      MOVE_RIGHT,
      [],
      [leaf],
    );
    const fromRight = step(
      createPlayerState({ x: 32 + 16 + 1, y: 14 }),
      MOVE_LEFT,
      [],
      [leaf],
    );
    const fromBelow: PlayerState = {
      ...createPlayerState({ x: 33, y: 16 + 16 + 1 }),
      velocity: { x: 0, y: -180 },
    };
    const up = step(fromBelow, MOVE_UP, [], [leaf]);

    expect(fromLeft.inLeaves).toBe(true);
    expect(fromLeft.bounds.x).toBe(leaf.x);
    expect(fromRight.inLeaves).toBe(true);
    expect(fromRight.bounds.x + fromRight.bounds.width).toBe(
      leaf.x + leaf.width,
    );
    expect(up.inLeaves).toBe(true);
    expect(up.bounds.y + up.bounds.height).toBe(leaf.y + leaf.height);
  });

  it("travels eight-way at leafSpeed and ignores dash, jump, and grab", () => {
    const inside = step(overlappingFirstLeaf(), NO_INPUT);
    expect(inside.inLeaves).toBe(true);

    const right = step(inside, { ...DASH, ...JUMP, ...CLIMB_RIGHT, moveX: 1 });
    expect(right.inLeaves).toBe(true);
    expect(right.dashTimeRemaining).toBe(0);
    expect(right.climbDirection).toBe(0);
    expect(right.velocity.x).toBeCloseTo(CONFIG.leafSpeed);
    expect(right.velocity.y).toBe(0);
    expect(right.bounds.x).toBeGreaterThan(inside.bounds.x);

    const diagonal = step(inside, { ...NO_INPUT, moveX: 1, moveY: -1 });
    const speed = Math.hypot(diagonal.velocity.x, diagonal.velocity.y);
    expect(speed).toBeCloseTo(CONFIG.leafSpeed);
  });

  it("hovers when there is no input", () => {
    const inside = step(overlappingFirstLeaf(), NO_INPUT);
    const still = step(inside, NO_INPUT);
    expect(still.inLeaves).toBe(true);
    expect(still.velocity).toEqual({ x: 0, y: 0 });
    expect(still.bounds).toEqual(inside.bounds);
  });

  it("still collides with real solids inside the canopy", () => {
    const wall: Solid = { x: 16, y: 32, width: 8, height: 40 };
    const inside = step(overlappingFirstLeaf(), NO_INPUT, [wall]);
    const blocked = step(inside, MOVE_RIGHT, [wall]);
    expect(blocked.inLeaves).toBe(true);
    expect(blocked.bounds.x + blocked.bounds.width).toBeLessThanOrEqual(wall.x);
    expect(blocked.velocity.x).toBe(0);
  });

  it("exits with inertia and does not grab the leaves", () => {
    const canopy: Solid = { x: 0, y: 0, width: 32, height: 16 };
    const inside: PlayerState = {
      ...createPlayerState({ x: 16, y: 1 }),
      bounds: {
        x: 16,
        y: 1,
        width: CONFIG.width,
        height: CONFIG.crouchSize,
      },
      inLeaves: true,
    };
    const next = step(inside, MOVE_RIGHT, [], [canopy], 0.2);

    expect(next.inLeaves).toBe(false);
    expect(next.velocity.x).toBeCloseTo(CONFIG.leafSpeed);
    expect(next.climbDirection).toBe(0);
    expect(next.bounds.x).toBeGreaterThan(canopy.x + canopy.width - 1);
  });

  it("cancels a dash when the burst reaches a leaf", () => {
    const leaf: Solid = { x: 40, y: 0, width: 16, height: 32 };
    let state: PlayerState = { ...createPlayerState({ x: 0, y: 4 }), grounded: true };
    state = updatePlayer(state, FRAME, { ...DASH, moveX: 1 }, [], CONFIG, [], [
      leaf,
    ]).state;
    for (let i = 0; i < 20 && !state.inLeaves; i += 1) {
      state = updatePlayer(state, FRAME, MOVE_RIGHT, [], CONFIG, [], [leaf]).state;
    }
    expect(state.inLeaves).toBe(true);
    expect(state.dashTimeRemaining).toBe(0);
    expect(state.dashAvailable).toBe(true);
    expect(state.bounds.height).toBe(CONFIG.crouchSize);
  });

  it("refills dash on enter so an airborne exit can dash once", () => {
    const canopy: Solid = { x: 0, y: 0, width: 32, height: 16 };
    const spent: PlayerState = {
      ...createPlayerState({ x: 16, y: 1 }),
      bounds: {
        x: 16,
        y: 1,
        width: CONFIG.width,
        height: CONFIG.crouchSize,
      },
      grounded: false,
      dashAvailable: false,
      inLeaves: true,
    };

    const inside = step(spent, { ...DASH, moveX: 1 }, [], [canopy]);
    expect(inside.inLeaves).toBe(true);
    expect(inside.dashAvailable).toBe(true);
    expect(inside.dashTimeRemaining).toBe(0);

    const exited = step(inside, MOVE_RIGHT, [], [canopy], 0.2);
    expect(exited.inLeaves).toBe(false);
    expect(exited.grounded).toBe(false);
    expect(exited.dashAvailable).toBe(true);

    const hopped = step(exited, { ...DASH, moveX: 1 });
    expect(hopped.dashTimeRemaining).toBeGreaterThan(0);
    expect(hopped.dashAvailable).toBe(false);

    const spentAgain = step(hopped, NO_INPUT, [], [], CONFIG.dashDuration);
    const blocked = step(spentAgain, { ...DASH, moveX: 1 });
    expect(blocked.dashAvailable).toBe(false);
    expect(blocked.dashTimeRemaining).toBe(0);
  });

  it("cannot start a grab on leaf tiles because they are not solids", () => {
    const leaf: Solid = { x: CONFIG.width, y: -4, width: 16, height: 32 };
    const hugging = {
      ...createPlayerState({ x: 0, y: 0 }),
      grounded: false,
      velocity: { x: 0, y: 20 },
    };
    const next = updatePlayer(hugging, FRAME, CLIMB_RIGHT, [], CONFIG, [], [
      leaf,
    ]).state;

    expect(next.climbDirection).toBe(0);
  });
});
