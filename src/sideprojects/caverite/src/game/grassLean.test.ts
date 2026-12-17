import { describe, expect, it } from "vitest";

import {
  collectGrassTufts,
  createGrassLeanStates,
  GRASS_LEAN_MAX_OFFSET,
  GRASS_LEAN_RECOVER_SECONDS,
  GRASS_LEAN_SLICE_COUNT,
  grassLeanStripVertices,
  reconcileGrassLeanStates,
  updateGrassLeanStates,
  VINE_LEAN_RECOVER_SECONDS,
  VINE_LEAN_SWING_DECAY,
  type FoliageKind,
  type GrassLeanPlayer,
  type GrassTuft,
  type GrassTuftState,
} from "@/game/grassLean";
import {
  GRASS_LEFT_TRUNCATED_TILE_GID,
  GRASS_NARROW_TILE_GID,
  GRASS_RIGHT_TRUNCATED_TILE_GID,
  GRASS_TILE_GID,
  VINE_TILE_GID,
} from "@/levels/tiles";

const TILE = 16;
const BASE_TILE_COUNT = 88;

const grass: GrassTuft = {
  tileX: 1,
  tileY: 0,
  bounds: { x: 16, y: 0, width: TILE, height: TILE },
  kind: "grass",
};

const vine: GrassTuft = {
  tileX: 1,
  tileY: 0,
  bounds: { x: 16, y: 0, width: TILE, height: TILE },
  kind: "vine",
};

const neighbor: GrassTuft = {
  tileX: 3,
  tileY: 0,
  bounds: { x: 48, y: 0, width: TILE, height: TILE },
  kind: "grass",
};

const PLAYER_WIDTH = 14;

function playerAt(
  x: number,
  y: number,
  velocityX: number,
  grounded = true,
): GrassLeanPlayer {
  return {
    bounds: { x, y, width: PLAYER_WIDTH, height: 22 },
    velocity: { x: velocityX },
    grounded,
  };
}

const overlappingRight = playerAt(17, 0, 135);
const overlappingLeft = playerAt(17, 0, -135);
const overlappingStill = playerAt(17, 0, 0);
const away = playerAt(80, 0, 135);

function initial(tufts: readonly GrassTuft[] = [grass]): readonly GrassTuftState[] {
  return createGrassLeanStates(tufts);
}

function step(
  states: readonly GrassTuftState[],
  dt: number,
  player: GrassLeanPlayer,
): readonly GrassTuftState[] {
  return updateGrassLeanStates(states, dt, player);
}

describe("collectGrassTufts", () => {
  it("collects every grass shape and hanging vines, and skips empty cells", () => {
    const tufts = collectGrassTufts({
      data: [
        0,
        GRASS_TILE_GID,
        VINE_TILE_GID,
        GRASS_LEFT_TRUNCATED_TILE_GID,
        GRASS_RIGHT_TRUNCATED_TILE_GID,
        GRASS_NARROW_TILE_GID,
      ],
      width: 3,
      height: 2,
      tileSize: TILE,
      firstGid: 1,
      baseTileCount: BASE_TILE_COUNT,
    });

    expect(tufts).toEqual([
      {
        tileX: 1,
        tileY: 0,
        bounds: { x: 16, y: 0, width: TILE, height: TILE },
        kind: "grass",
      },
      {
        tileX: 2,
        tileY: 0,
        bounds: { x: 32, y: 0, width: TILE, height: TILE },
        kind: "vine",
      },
      {
        tileX: 0,
        tileY: 1,
        bounds: { x: 0, y: 16, width: TILE, height: TILE },
        kind: "grass",
      },
      {
        tileX: 1,
        tileY: 1,
        bounds: { x: 16, y: 16, width: TILE, height: TILE },
        kind: "grass",
      },
      {
        tileX: 2,
        tileY: 1,
        bounds: { x: 32, y: 16, width: TILE, height: TILE },
        kind: "grass",
      },
    ]);
  });

  it("collects cosmetic grass and vine banks", () => {
    const tufts = collectGrassTufts({
      data: [GRASS_TILE_GID + BASE_TILE_COUNT, VINE_TILE_GID + BASE_TILE_COUNT],
      width: 2,
      height: 1,
      tileSize: TILE,
      firstGid: 1,
      baseTileCount: BASE_TILE_COUNT,
    });

    expect(tufts).toHaveLength(2);
    expect(tufts[0]?.kind).toBe("grass");
    expect(tufts[1]?.kind).toBe("vine");
  });
});

describe("grass lean", () => {
  it("stays at rest when the player stands on grass without horizontal speed", () => {
    const states = step(initial(), 0.1, overlappingStill);
    expect(states[0]?.lean).toBe(0);
  });

  it("snaps in the horizontal move direction while grounded and overlapping", () => {
    const walking = step(initial(), 0.016, overlappingRight);
    expect(walking[0]?.lean).toBe(1);

    const dashing = step(initial(), 0.016, playerAt(17, 0, 240));
    expect(dashing[0]?.lean).toBe(1);
  });

  it("does not lean while airborne even when overlapping", () => {
    const airborne = step(initial(), 0.016, playerAt(17, 0, 40, false));
    expect(airborne[0]?.lean).toBe(0);
  });

  it("scales lean with how much of the hitbox sits on the tuft horizontally", () => {
    const onePixel = step(initial(), 0.016, playerAt(3, 0, 135));
    expect(onePixel[0]?.lean).toBeCloseTo(1 / PLAYER_WIDTH, 5);

    const half = step(initial(), 0.016, playerAt(9, 0, 135));
    expect(half[0]?.lean).toBeCloseTo(7 / PLAYER_WIDTH, 5);

    const full = step(initial(), 0.016, playerAt(16, 0, 135));
    expect(full[0]?.lean).toBe(1);
  });

  it("raises lean with coverage but keeps the peak while still moving on the tuft", () => {
    let states = step(initial(), 0.016, playerAt(3, 0, 135));
    expect(states[0]?.lean).toBeCloseTo(1 / PLAYER_WIDTH, 5);

    states = step(states, 0.016, playerAt(16, 0, 135));
    expect(states[0]?.lean).toBe(1);

    states = step(states, 0.016, playerAt(31, 0, 135));
    expect(states[0]?.lean).toBe(1);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, away);
    expect(states[0]?.lean).toBeCloseTo(0.75 ** 3, 5);
  });

  it("snaps to the new direction when the player reverses on the tuft", () => {
    let states = step(initial(), 0.016, overlappingRight);
    states = step(states, 0.016, overlappingLeft);
    expect(states[0]?.lean).toBe(-1);
  });

  it("recovers while the player stands still on the tuft", () => {
    let states = step(initial(), 0.016, overlappingRight);
    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, overlappingStill);
    expect(states[0]?.lean).toBeCloseTo(0.75 ** 3, 5);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS, overlappingStill);
    expect(states[0]?.lean).toBe(0);
  });

  it("bends again when the player resumes horizontal movement on the tuft", () => {
    let states = step(initial(), 0.016, overlappingRight);
    states = step(states, GRASS_LEAN_RECOVER_SECONDS, overlappingStill);
    expect(states[0]?.lean).toBe(0);

    states = step(states, 0.016, overlappingRight);
    expect(states[0]?.lean).toBe(1);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, overlappingStill);
    expect(states[0]?.lean).toBeCloseTo(0.75 ** 3, 5);

    states = step(states, 0.016, overlappingRight);
    expect(states[0]?.lean).toBe(1);
  });

  it("does not lean a tuft the player is not overlapping", () => {
    const states = step(initial([grass, neighbor]), 0.016, overlappingRight);
    expect(states[0]?.lean).toBe(1);
    expect(states[1]?.lean).toBe(0);
  });

  it("springs back quickly then settles over 0.2s without overshoot", () => {
    let states = step(initial(), 0.016, overlappingRight);
    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, away);
    expect(states[0]?.lean).toBeCloseTo(0.75 ** 3, 5);
    expect(states[0]?.lean).toBeGreaterThan(0.4);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, away);
    expect(states[0]?.lean).toBeCloseTo(0.5 ** 3, 5);
    expect(states[0]?.lean).toBeLessThan(0.2);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.5, away);
    expect(states[0]?.lean).toBe(0);
  });

  it("keeps recovering if the player stands still, then leaves", () => {
    let states = step(initial(), 0.016, overlappingRight);
    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, overlappingStill);
    expect(states[0]?.lean).toBeCloseTo(0.75 ** 3, 5);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, away);
    expect(states[0]?.lean).toBeCloseTo(0.5 ** 3, 5);
  });

  it("snaps to the new direction on reverse, then keeps that peak while still moving", () => {
    let states = step(initial(), 0.016, overlappingRight);
    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, away);
    states = step(states, 0.016, overlappingLeft);
    expect(states[0]?.lean).toBe(-1);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, away);
    expect(states[0]?.lean).toBeCloseTo(-(0.75 ** 3), 5);

    states = step(states, 0.016, playerAt(3, 0, -135));
    expect(states[0]?.lean).toBeCloseTo(-(0.75 ** 3), 5);
  });

  it("starts recovery when the player leaves the ground while still overlapping", () => {
    let states = step(initial(), 0.016, overlappingRight);
    expect(states[0]?.lean).toBe(1);

    states = step(states, GRASS_LEAN_RECOVER_SECONDS * 0.25, playerAt(17, 0, 40, false));
    expect(states[0]?.lean).toBeCloseTo(0.75 ** 3, 5);
  });
});

function vineSwingRemaining(progress: number): number {
  return (
    Math.exp(-VINE_LEAN_SWING_DECAY * progress) *
    Math.cos(1.5 * Math.PI * progress)
  );
}

describe("vine swing", () => {
  it("snaps in the move direction while overlapping, including airborne", () => {
    const grounded = step(initial([vine]), 0.016, overlappingRight);
    expect(grounded[0]?.lean).toBe(1);

    const airborne = step(initial([vine]), 0.016, playerAt(17, 0, 40, false));
    expect(airborne[0]?.lean).toBe(1);
  });

  it("recovers while the player stays overlapping without horizontal speed", () => {
    let states = step(initial([vine]), 0.016, overlappingRight);
    states = step(states, VINE_LEAN_RECOVER_SECONDS / 3, overlappingStill);
    expect(states[0]?.lean).toBeCloseTo(0, 5);
    expect(states[0]?.recoverElapsed).not.toBeNull();
  });

  it("bends again when the player resumes movement through the vine", () => {
    let states = step(initial([vine]), 0.016, overlappingRight);
    states = step(states, VINE_LEAN_RECOVER_SECONDS, overlappingStill);
    expect(states[0]?.lean).toBe(0);

    states = step(states, 0.016, overlappingRight);
    expect(states[0]?.lean).toBe(1);
  });

  it("swings past rest then settles over 0.4s with a small overshoot", () => {
    let states = step(initial([vine]), 0.016, overlappingRight);

    states = step(states, VINE_LEAN_RECOVER_SECONDS / 3, away);
    expect(states[0]?.lean).toBeCloseTo(0, 5);
    expect(states[0]?.recoverElapsed).not.toBeNull();

    states = step(states, VINE_LEAN_RECOVER_SECONDS / 3, away);
    expect(states[0]?.lean).toBeCloseTo(vineSwingRemaining(2 / 3), 5);
    expect(states[0]?.lean).toBeLessThan(0);
    expect(Math.abs(states[0]?.lean ?? 0)).toBeLessThan(0.4);

    states = step(states, VINE_LEAN_RECOVER_SECONDS / 3, away);
    expect(states[0]?.lean).toBe(0);
    expect(states[0]?.recoverElapsed).toBeNull();
  });
});

describe("reconcileGrassLeanStates", () => {
  it("keeps lean for tufts that remain and rests newly added ones", () => {
    let states = step(initial([grass, neighbor]), 0.016, overlappingRight);
    expect(states[0]?.lean).toBe(1);

    states = reconcileGrassLeanStates(states, [neighbor, grass]);
    expect(states).toHaveLength(2);
    expect(states[0]?.tuft).toBe(neighbor);
    expect(states[0]?.lean).toBe(0);
    expect(states[1]?.tuft).toBe(grass);
    expect(states[1]?.lean).toBe(1);

    states = reconcileGrassLeanStates(states, [neighbor]);
    expect(states).toEqual([expect.objectContaining({ tuft: neighbor, lean: 0 })]);
  });
});

function sliceCenterX(verts: readonly number[], index: number): number {
  const offset = index * 4;
  return ((verts[offset] ?? 0) + (verts[offset + 2] ?? 0)) / 2;
}

describe("grassLeanStripVertices", () => {
  const size = 16;
  const last = GRASS_LEAN_SLICE_COUNT - 1;

  it("keeps the rooted end still and moves the top with the lean", () => {
    const rest = grassLeanStripVertices(size, size, 0);
    const right = grassLeanStripVertices(size, size, 1);
    const left = grassLeanStripVertices(size, size, -1);

    expect(rest).toHaveLength(GRASS_LEAN_SLICE_COUNT * 4);
    expect(sliceCenterX(right, last)).toBeCloseTo(0, 5);
    expect(sliceCenterX(left, last)).toBeCloseTo(0, 5);
    expect(sliceCenterX(right, 0)).toBeCloseTo(GRASS_LEAN_MAX_OFFSET, 5);
    expect(sliceCenterX(left, 0)).toBeCloseTo(-GRASS_LEAN_MAX_OFFSET, 5);

    const bottom = last * 4;
    expect(right[bottom + 1]).toBeCloseTo(right[bottom + 3] ?? 0, 5);
    expect(right[1] ?? 0).toBeGreaterThan(right[3] ?? 0);
  });

  it("bends more near the top than a straight shear", () => {
    const verts = grassLeanStripVertices(size, size, 1);
    const mid = Math.floor(last / 2);
    const t = 1 - mid / last;
    expect(sliceCenterX(verts, mid)).toBeLessThan(GRASS_LEAN_MAX_OFFSET * t);
  });

  it("keeps a hanging vine rooted at the top and moves the bottom with the lean", () => {
    const kind: FoliageKind = "vine";
    const right = grassLeanStripVertices(size, size, 1, kind);
    const left = grassLeanStripVertices(size, size, -1, kind);

    expect(sliceCenterX(right, 0)).toBeCloseTo(0, 5);
    expect(sliceCenterX(left, 0)).toBeCloseTo(0, 5);
    expect(sliceCenterX(right, last)).toBeCloseTo(GRASS_LEAN_MAX_OFFSET, 5);
    expect(sliceCenterX(left, last)).toBeCloseTo(-GRASS_LEAN_MAX_OFFSET, 5);

    expect(right[1] ?? 0).toBeCloseTo(right[3] ?? 0, 5);
    const bottom = last * 4;
    expect(right[bottom + 1] ?? 0).toBeGreaterThan(right[bottom + 3] ?? 0);
  });
});
