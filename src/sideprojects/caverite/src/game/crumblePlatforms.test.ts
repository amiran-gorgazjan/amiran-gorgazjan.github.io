import { describe, expect, it } from "vitest";

import {
  activeCrumbleSolids,
  createCrumblePlatformStates,
  CRUMBLE_CLIMB_SECONDS,
  CRUMBLE_RESPAWN_SECONDS,
  CRUMBLE_TOP_MAXIMUM_SECONDS,
  CRUMBLE_TOP_MINIMUM_SECONDS,
  updateCrumblePlatformStates,
  type CrumblePlatformState,
  type CrumblePlayerState,
} from "@/game/crumblePlatforms";
import type { CrumblePlatformData } from "@/levels";

const platform: CrumblePlatformData = {
  tiles: [
    { x: 16, y: 16, width: 16, height: 16 },
    { x: 32, y: 16, width: 16, height: 16 },
  ],
};

const onTop: CrumblePlayerState = {
  bounds: { x: 16, y: -6, width: 16, height: 22 },
  climbDirection: 0,
};

const away: CrumblePlayerState = {
  bounds: { x: 80, y: -6, width: 16, height: 22 },
  climbDirection: 0,
};

function initial(): readonly CrumblePlatformState[] {
  return createCrumblePlatformStates([platform], () => 0.5);
}

function update(
  states: readonly CrumblePlatformState[],
  dt: number,
  player: CrumblePlayerState,
): readonly CrumblePlatformState[] {
  return updateCrumblePlatformStates(states, dt, player).states;
}

describe("Celeste-style crumble platform timing", () => {
  it("collapses after 0.6 seconds while the player remains on top", () => {
    let states = update(initial(), 0.01, onTop);
    expect(states[0]?.phase).toBe("shaking");

    states = update(states, CRUMBLE_TOP_MAXIMUM_SECONDS - 0.01, onTop);
    expect(states[0]?.phase).toBe("shaking");
    states = update(states, 0.01, onTop);
    expect(states[0]?.phase).toBe("gone");
  });

  it("collapses as soon as the player leaves after the 0.2-second minimum", () => {
    let states = update(initial(), 0.01, onTop);
    states = update(states, CRUMBLE_TOP_MINIMUM_SECONDS - 0.01, away);
    expect(states[0]?.phase).toBe("shaking");
    states = update(states, 0.01, away);
    expect(states[0]?.phase).toBe("gone");
  });

  it("uses the full 1-second timer after a climbing trigger", () => {
    const climbing: CrumblePlayerState = {
      bounds: { x: 4, y: 18, width: 12, height: 12 },
      climbDirection: 1,
    };
    let states = update(initial(), 0.01, climbing);
    expect(states[0]?.trigger).toBe("climb");

    states = update(states, CRUMBLE_CLIMB_SECONDS - 0.01, away);
    expect(states[0]?.phase).toBe("shaking");
    states = update(states, 0.01, away);
    expect(states[0]?.phase).toBe("gone");
  });

  it("collapses after a single touch from below, even after the player leaves", () => {
    const touchingBelow: CrumblePlayerState = {
      bounds: { x: 18, y: 32, width: 12, height: 12 },
      climbDirection: 0,
    };
    let states = update(initial(), 0.01, touchingBelow);
    expect(states[0]?.phase).toBe("shaking");
    expect(states[0]?.trigger).toBe("touch");

    states = update(states, CRUMBLE_TOP_MAXIMUM_SECONDS - 0.01, away);
    expect(states[0]?.phase).toBe("shaking");
    states = update(states, 0.01, away);
    expect(states[0]?.phase).toBe("gone");
  });

  it("triggers on side contact without requiring the climb control", () => {
    const touchingSide: CrumblePlayerState = {
      bounds: { x: 4, y: 18, width: 12, height: 12 },
      climbDirection: 0,
    };
    const states = update(initial(), 0.01, touchingSide);

    expect(states[0]?.phase).toBe("shaking");
    expect(states[0]?.trigger).toBe("touch");
  });

  it("returns after 2 seconds but waits while the player occupies its cells", () => {
    let states = update(initial(), 0.01, onTop);
    states = update(states, CRUMBLE_TOP_MAXIMUM_SECONDS, onTop);
    expect(activeCrumbleSolids(states)).toEqual([]);

    const overlapping: CrumblePlayerState = {
      bounds: { x: 18, y: 18, width: 12, height: 12 },
      climbDirection: 0,
    };
    states = update(states, CRUMBLE_RESPAWN_SECONDS, overlapping);
    expect(states[0]?.phase).toBe("gone");

    const result = updateCrumblePlatformStates(states, 0.01, away);
    expect(result.states[0]?.phase).toBe("idle");
    expect(result.events).toContainEqual({ type: "respawn", platformIndex: 0 });
    expect(activeCrumbleSolids(result.states)).toEqual(platform.tiles);
  });

  it("triggers from a wall-jump contact that touched but moved away", () => {
    // Post-move bounds jumped away (4px gap, no touch), but the snapped
    // pre-move contact touched the left tile's side.
    const jumpedAway: CrumblePlayerState = {
      bounds: { x: 0, y: 14, width: 12, height: 12 },
      climbDirection: 0,
      wallJumpContact: { x: 4, y: 18, width: 12, height: 12 },
    };
    const states = update(initial(), 0.01, jumpedAway);

    expect(states[0]?.phase).toBe("shaking");
    expect(states[0]?.trigger).toBe("touch");
  });

  it("ignores a wall-jump contact that touches nothing", () => {
    const missed: CrumblePlayerState = {
      bounds: { x: 80, y: -6, width: 16, height: 22 },
      climbDirection: 0,
      wallJumpContact: { x: 80, y: -6, width: 16, height: 22 },
    };
    const states = update(initial(), 0.01, missed);

    expect(states[0]?.phase).toBe("idle");
  });
});
