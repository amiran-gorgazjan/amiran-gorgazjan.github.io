import { describe, expect, it } from "vitest";

import {
  createTailState,
  DEFAULT_TAIL_CONFIG,
  isTailHookedOnBody,
  TAIL_CROUCH_ANCHOR,
  TAIL_FLOOR_Y,
  TAIL_STANDING_ANCHOR,
  TAIL_STANDING_BODY,
  tailAnchorSolids,
  updateTailState,
  type TailAabb,
  type TailInput,
} from "@/player/tail";

const CONFIG = DEFAULT_TAIL_CONFIG;

function input(overrides: Partial<TailInput> = {}): TailInput {
  return {
    velocityX: 0,
    velocityY: 0,
    facing: 1,
    anchor: TAIL_STANDING_ANCHOR,
    grounded: true,
    ...overrides,
  };
}

function stepMany(
  count: number,
  dt: number,
  start = createTailState(),
  tailInput = input(),
) {
  let state = start;
  for (let i = 0; i < count; i += 1) {
    state = updateTailState(state, dt, tailInput);
  }
  return state;
}

describe("tail", () => {
  it("curls up and back at rest", () => {
    const state = stepMany(180, 1 / 60);
    const tip = state.points[state.points.length - 1];
    expect(tip).toBeDefined();
    // Lift overcomes gravity: the tip rises above the hip root.
    expect(tip!.y).toBeLessThan(TAIL_STANDING_ANCHOR.y - 2);
    // The drape bias leans the curl out from behind the back.
    expect(tip!.x).toBeLessThan(TAIL_STANDING_ANCHOR.x - 1);
  });

  it("streams behind when running", () => {
    const state = stepMany(120, 1 / 60, createTailState(), input({ velocityX: 135 }));
    const tip = state.points[state.points.length - 1]!;
    // Facing right (+x forward), wind pushes the tail to -x.
    expect(tip.x).toBeLessThan(TAIL_STANDING_ANCHOR.x - 2);
  });

  it("swings forward when stopping suddenly, then curls back up", () => {
    const running = stepMany(120, 1 / 60, createTailState(), input({ velocityX: 135 }));
    const runningTipX = running.points[running.points.length - 1]!.x;
    // Shortly after the stop, inertia carries the tip forward of the streamed
    // pose; the exact peak frame varies with the wag phase, so scan a window.
    let justStopped = running;
    let peakTipX = runningTipX;
    for (let i = 0; i < 20; i += 1) {
      justStopped = stepMany(1, 1 / 60, justStopped, input({ velocityX: 0 }));
      peakTipX = Math.max(peakTipX, justStopped.points[justStopped.points.length - 1]!.x);
    }
    expect(peakTipX).toBeGreaterThan(runningTipX + 1);

    // Given time, lift curls it back up behind the body.
    const settled = stepMany(240, 1 / 60, justStopped, input({ velocityX: 0 }));
    const settledTip = settled.points[settled.points.length - 1]!;
    expect(settledTip.y).toBeLessThan(TAIL_STANDING_ANCHOR.y - 2);
    expect(settledTip.x).toBeLessThan(TAIL_STANDING_ANCHOR.x - 1);
  });

  it("streams upward when falling fast", () => {
    const state = stepMany(
      90,
      1 / 60,
      createTailState(),
      input({ velocityY: 240, grounded: false }),
    );
    const tip = state.points[state.points.length - 1]!;
    expect(tip.y).toBeLessThan(TAIL_STANDING_ANCHOR.y);
  });

  it("rests on the floor instead of clipping through it", () => {
    // Rising fast presses the tail down against the floor via airflow.
    const state = stepMany(
      180,
      1 / 60,
      createTailState(),
      input({ velocityY: -300, grounded: true }),
    );
    for (const point of state.points) {
      expect(point.y).toBeLessThanOrEqual(TAIL_FLOOR_Y + 1e-9);
    }
  });

  it("stays behind the body when the facing flips", () => {
    const running = stepMany(120, 1 / 60, createTailState(), input({ velocityX: 135, facing: 1 }));
    const before = running.points[running.points.length - 1]!;
    // Zero dt isolates the flip from integration drift.
    const flipped = updateTailState(running, 0, input({ velocityX: -135, facing: -1 }));
    const after = flipped.points[flipped.points.length - 1]!;
    // Local space is facing-relative, so the tail keeps its behind-the-back
    // pose and the world appearance flips with the sprite. Mirroring here
    // would stretch the chain across the torso, where the body colliders trap
    // it in front around the head.
    expect(after.x).toBeCloseTo(before.x, 5);
    expect(after.y).toBeCloseTo(before.y, 5);
    expect(flipped.facing).toBe(-1);
    // Root stays pinned to the body anchor in local space.
    expect(flipped.points[0]!.x).toBeCloseTo(TAIL_STANDING_ANCHOR.x, 5);
  });

  it("keeps streaming behind after turning and running the other way", () => {
    const running = stepMany(120, 1 / 60, createTailState(), input({ velocityX: 135, facing: 1 }));
    // Turn on the spot, then run left; the tail must never bunch up in front
    // of the face (positive local x past the head circle).
    let state = updateTailState(running, 1 / 60, input({ velocityX: 0, facing: -1 }));
    for (let i = 0; i < 120; i += 1) {
      state = updateTailState(state, 1 / 60, input({ velocityX: -135, facing: -1 }));
      for (const point of state.points.slice(1)) {
        expect(point.x).toBeLessThan(TAIL_STANDING_ANCHOR.x + 8);
      }
    }
    const tip = state.points[state.points.length - 1]!;
    expect(tip.x).toBeLessThan(TAIL_STANDING_ANCHOR.x - 2);
  });

  it("keeps segment lengths after many steps", () => {
    const state = stepMany(240, 1 / 60, createTailState(), input({ velocityX: 200, velocityY: -100 }));
    for (let i = 0; i + 1 < state.points.length; i += 1) {
      const a = state.points[i]!;
      const b = state.points[i + 1]!;
      expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(CONFIG.segmentLength, 1);
    }
  });

  it("rejects negative dt", () => {
    expect(() => updateTailState(createTailState(), -1, input())).toThrow(RangeError);
  });

  it("keeps the tail out of the body when swinging forward", () => {
    const running = stepMany(120, 1 / 60, createTailState(), input({ velocityX: 135 }));
    // The stop whips the tail forward over the body; every frame of the swing
    // must keep the free points outside the torso and head circles.
    let state = running;
    for (let i = 0; i < 30; i += 1) {
      state = stepMany(1, 1 / 60, state, input({ velocityX: 0 }));
      for (const point of state.points.slice(1)) {
        for (const circle of TAIL_STANDING_BODY) {
          expect(Math.hypot(point.x - circle.x, point.y - circle.y)).toBeGreaterThanOrEqual(
            circle.radius - 1e-6,
          );
        }
      }
    }
  });

  it("rests against solids instead of clipping through them", () => {
    const wall: TailAabb = { minX: -30, minY: -26, maxX: -8, maxY: 2 };
    const state = stepMany(
      180,
      1 / 60,
      createTailState(),
      input({ velocityX: 0, solids: [wall] }),
    );
    const inside = (x: number, y: number): boolean =>
      x > wall.minX && x < wall.maxX && y > wall.minY && y < wall.maxY;
    for (const point of state.points.slice(1)) {
      expect(inside(point.x, point.y)).toBe(false);
    }
    // The rest curl reaches x ≈ -10.4, so the wall face bends the tip onto it.
    const tip = state.points[state.points.length - 1]!;
    expect(tip.x).toBeGreaterThanOrEqual(wall.maxX - 1e-6);
  });

  it("converts world solids to anchor space and drops distant ones", () => {
    const bounds = { x: 100, y: 200, width: 14, height: 22 };
    const solid = { x: 120, y: 200, width: 16, height: 32 };
    // Facing right: offset from the bottom-centre anchor (107, 222).
    expect(tailAnchorSolids(bounds, 1, [solid])).toEqual([
      { minX: 13, minY: -22, maxX: 29, maxY: 10 },
    ]);
    // Facing left mirrors x about the anchor.
    expect(tailAnchorSolids(bounds, -1, [solid])).toEqual([
      { minX: -29, minY: -22, maxX: -13, maxY: 10 },
    ]);
    // Far-away solids never touch the chain, so they are filtered out.
    expect(
      tailAnchorSolids(bounds, 1, [{ x: 500, y: 200, width: 16, height: 16 }]),
    ).toEqual([]);
  });

  it("never hooks through the body when mashing turns against a wall", () => {
    // Regression: rapid left-right near a wall engulfed the streamed tail in
    // the flipped wall solid; the multi-pixel un-engulfing projections baked
    // into Verlet velocity and slung the tip through the torso, where the
    // distance-vs-collision equilibrium held it — the tail read as stuffed
    // inside the character, bunched around the head.
    const wallBehind: TailAabb = { minX: -27.5, minY: -30, maxX: -9.3, maxY: 10 };
    const wallFront: TailAabb = { minX: 7, minY: -30, maxX: 23, maxY: 10 };
    let state = createTailState();
    let facing: 1 | -1 = 1;
    for (let frame = 0; frame < 300; frame += 1) {
      if (frame % 3 === 0) {
        facing = facing === 1 ? -1 : 1;
      }
      state = updateTailState(
        state,
        1 / 60,
        input({
          velocityX: facing * 135,
          facing,
          solids: [facing === 1 ? wallBehind : wallFront],
        }),
      );
      // No hook may form — which also proves the rest-pose repair never
      // fires mid-mash (it triggers exactly on this detector).
      expect(isTailHookedOnBody(state.points, false)).toBe(false);
    }
    // Settles back to the rest curl once the mashing stops.
    for (let i = 0; i < 240; i += 1) {
      state = updateTailState(state, 1 / 60, input({ facing: state.facing }));
    }
    const tip = state.points[state.points.length - 1]!;
    expect(tip.y).toBeLessThan(TAIL_STANDING_ANCHOR.y - 2);
    expect(tip.x).toBeLessThan(TAIL_STANDING_ANCHOR.x - 1);
  });

  it("snaps a hooked chain back to the rest curl", () => {
    // A segment stretched through the torso (endpoints outside on opposite
    // sides) is a stable trap the solver cannot unwrap, so the update
    // repairs it to the rest pose. The hooked tail hides inside the body
    // silhouette (the composite draws the body over it), so the snap is
    // barely visible.
    const hooked = [
      { x: -2.8, y: -5 },
      { x: -3.9, y: -7.6 },
      { x: 4.0, y: -7.2 },
      { x: 3.5, y: -5.8 },
      { x: 3.5, y: -3.6 },
      { x: 2.2, y: -1.7 },
      { x: 0.1, y: -0.9 },
    ].map((point) => ({ ...point, prevX: point.x, prevY: point.y }));
    expect(isTailHookedOnBody(hooked, false)).toBe(true);
    const repaired = updateTailState(
      { ...createTailState(), points: hooked },
      1 / 60,
      input({}),
    );
    expect(repaired.points).toEqual(createTailState().points);
    expect(isTailHookedOnBody(repaired.points, false)).toBe(false);
  });

  it("does not report hooks for healthy chains", () => {
    // The repair trigger must stay silent across the normal envelope: rest,
    // run streams, the stop whip, fast falls and rises, crouching, and
    // resting bent against a wall.
    const wall: TailAabb = { minX: -30, minY: -26, maxX: -8, maxY: 2 };
    const scenarios: { frames: number; tailInput: TailInput }[] = [
      { frames: 120, tailInput: input({}) },
      { frames: 120, tailInput: input({ velocityX: 135 }) },
      { frames: 60, tailInput: input({}) },
      { frames: 60, tailInput: input({ velocityY: 240, grounded: false }) },
      { frames: 60, tailInput: input({ velocityY: -260, grounded: false }) },
      { frames: 60, tailInput: input({ velocityX: 320, grounded: false }) },
      { frames: 60, tailInput: input({}) },
      {
        frames: 60,
        tailInput: input({
          anchor: TAIL_CROUCH_ANCHOR,
          crouched: true,
        }),
      },
      { frames: 60, tailInput: input({ solids: [wall] }) },
    ];
    let state = createTailState();
    for (const { frames, tailInput } of scenarios) {
      for (let i = 0; i < frames; i += 1) {
        state = updateTailState(state, 1 / 60, tailInput);
        expect(
          isTailHookedOnBody(state.points, tailInput.crouched === true),
        ).toBe(false);
      }
    }
  });
});
