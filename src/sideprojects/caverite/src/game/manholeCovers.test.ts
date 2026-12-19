import { describe, expect, it } from "vitest";

import {
  createManholeCoverStates,
  isVerticalDash,
  manholeCoverSolids,
  manholeCoverSolidsForFrame,
  manholeSpinAngle,
  MANHOLE_SPIN_RADIANS,
  MANHOLE_SPIN_SECONDS,
  resetManholeCoverStates,
  updateManholeCoverStates,
} from "@/game/manholeCovers";
import { createPlayerState, DEFAULT_PLAYER_CONFIG } from "@/player";

const COVER = { x: 0, y: 0, width: 32, height: 8 };

function dashingPlayer(directionY: number, bounds = { x: 8, y: 20, width: 14, height: 22 }) {
  const base = createPlayerState({ x: 8, y: 20 }, DEFAULT_PLAYER_CONFIG);
  return {
    ...base,
    bounds: { ...base.bounds, ...bounds },
    dashDirection: { x: 0, y: directionY },
    dashTimeRemaining: 0.15,
  };
}

describe("manhole covers", () => {
  it("is solid for normal movement and horizontal-only dashes", () => {
    const idle = createPlayerState({ x: 100, y: 100 }, DEFAULT_PLAYER_CONFIG);
    expect(manholeCoverSolids([COVER], idle)).toEqual([COVER]);

    const horizontalDash = dashingPlayer(0);
    expect(isVerticalDash(horizontalDash)).toBe(false);
    expect(manholeCoverSolids([COVER], horizontalDash)).toEqual([COVER]);
  });

  it("keeps a lid solid when a low ceiling prevents a rolling dash", () => {
    const rolling = {
      ...createPlayerState({ x: 8, y: -14 }, DEFAULT_PLAYER_CONFIG),
      bounds: { x: 8, y: -14, width: 14, height: 14 },
      rolling: true,
      dashAvailable: true,
    };
    const roof = { x: 0, y: -32, width: 32, height: 16 };
    expect(manholeCoverSolidsForFrame([COVER], rolling, true, [roof])).toEqual([COVER]);
    expect(manholeCoverSolidsForFrame([COVER], rolling, true, [])).toEqual([]);
  });

  it("passes any dash with a vertical component (up, down, diagonal)", () => {
    expect(isVerticalDash(dashingPlayer(1))).toBe(true);
    expect(isVerticalDash(dashingPlayer(-1))).toBe(true);
    expect(
      manholeCoverSolids([COVER], { ...dashingPlayer(1), dashDirection: { x: 0.707, y: 0.707 } }),
    ).toEqual([]);
    expect(manholeCoverSolids([COVER], dashingPlayer(-1))).toEqual([]);
    expect(manholeCoverSolids([COVER], dashingPlayer(1))).toEqual([]);
  });

  it("stays non-solid while overlapped so a dash ending inside never wedges", () => {
    const idleInside = {
      ...createPlayerState({ x: 0, y: 0 }, DEFAULT_PLAYER_CONFIG),
      bounds: { x: 8, y: 2, width: 14, height: 22 },
    };
    expect(manholeCoverSolids([COVER], idleInside)).toEqual([]);
  });

  it("spins twice on vertical dash overlap and is visual-only", () => {
    const states = createManholeCoverStates([COVER]);
    const player = dashingPlayer(1, { x: 8, y: -4, width: 14, height: 22 });
    const update = updateManholeCoverStates(states, 1 / 60, player);
    expect(update.events).toEqual([0]);
    expect(update.states[0]?.spinElapsed).toBe(0);

    // Halfway through: one full turn.
    const mid = updateManholeCoverStates(
      update.states.map((s) => ({ ...s, spinElapsed: MANHOLE_SPIN_SECONDS / 2 })),
      0,
      { ...player, dashTimeRemaining: 0, dashDirection: { x: 0, y: 0 } },
    );
    expect(manholeSpinAngle(mid.states[0]!)).toBeCloseTo(MANHOLE_SPIN_RADIANS / 2, 5);

    // End: back to rest (angle resets as state clears).
    const done = updateManholeCoverStates(update.states, MANHOLE_SPIN_SECONDS, {
      ...player,
      bounds: { x: 100, y: 100, width: 14, height: 22 },
      dashTimeRemaining: 0,
      dashDirection: { x: 0, y: 0 },
    });
    expect(done.states[0]?.spinElapsed).toBeNull();
    expect(manholeSpinAngle(done.states[0]!)).toBe(0);
  });

  it("does not spin on non-vertical overlap", () => {
    const states = createManholeCoverStates([COVER]);
    const idle = {
      ...createPlayerState({ x: 8, y: 20 }, DEFAULT_PLAYER_CONFIG),
      bounds: { x: 8, y: -4, width: 14, height: 22 },
    };
    const update = updateManholeCoverStates(states, 1 / 60, idle);
    expect(update.events).toEqual([]);
    expect(update.states[0]?.spinElapsed).toBeNull();
  });

  it("emits one event per pass-through, then retriggers after leaving", () => {
    const states = createManholeCoverStates([COVER]);
    const player = dashingPlayer(1, { x: 8, y: -4, width: 14, height: 22 });
    const first = updateManholeCoverStates(states, 1 / 60, player);
    expect(first.events).toEqual([0]);
    const held = updateManholeCoverStates(first.states, 1 / 60, player);
    expect(held.events).toEqual([]);
    expect(held.states[0]?.spinElapsed).toBeCloseTo(1 / 60, 5);

    const left = updateManholeCoverStates(held.states, 1 / 60, dashingPlayer(1, {
      x: 100,
      y: 100,
      width: 14,
      height: 22,
    }));
    expect(left.events).toEqual([]);
    const second = updateManholeCoverStates(left.states, 1 / 60, player);
    expect(second.events).toEqual([0]);
    expect(second.states[0]?.spinElapsed).toBe(0);
  });

  it("resets spins", () => {
    const states = createManholeCoverStates([COVER]).map((s) => ({
      ...s,
      spinElapsed: 0.2,
      passThroughLatched: true,
    }));
    expect(resetManholeCoverStates(states)[0]?.spinElapsed).toBeNull();
    expect(resetManholeCoverStates(states)[0]?.passThroughLatched).toBe(false);
  });
});
