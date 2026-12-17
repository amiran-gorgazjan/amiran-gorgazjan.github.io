import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import { rectsOverlap } from "@/physics";
import {
  Controller,
  decode,
  initialWorld,
  near,
  Planner,
  record,
  step,
} from "./index";

function map(id: number) {
  return createLevelFromTiled(
    JSON.parse(
      readFileSync(`public/assets/maps/chapter-1/level${id}.json`, "utf8"),
    ),
  );
}

describe("autonomous controller", () => {
  it("plans incrementally to a point, including when the start is already inside", () => {
    const level = map(1);
    const start = initialWorld(level);
    const target = near({ x: 215, y: 200 });
    const p = new Planner(level, start, target);
    p.advance(1);
    expect(p.expanded).toBe(1);
    p.advance(500);
    expect(p.solved).toBe(true);
    const inputs = p.inputs();
    expect(decode(record(inputs))).toEqual(inputs);
    let world = start;
    for (const input of inputs) world = step(level, world, input).world;
    expect(rectsOverlap(world.player.bounds, target)).toBe(true);
    expect(new Planner(level, world, target).solved).toBe(true);
    expect(start.player.bounds.x).toBe(level.spawn.x);
  });

  it("abandons a moving target's previous route and returns to the start", () => {
    const level = map(1);
    const bot = new Controller(level);
    let world = initialWorld(level);
    const start = world.player.bounds;
    for (let i = 0; i < 42; i++) {
      const target = near({ x: 430 - i, y: 162 });
      world = step(level, world, bot.next(world, target)).world;
    }
    expect(world.player.bounds.x).toBeGreaterThan(start.x + 48);
    for (let i = 0; i < 180 && !rectsOverlap(world.player.bounds, start); i++) {
      world = step(level, world, bot.next(world, start)).world;
    }
    expect(rectsOverlap(world.player.bounds, start)).toBe(true);
  });

  it("collects keys and clears each lock without suggested waypoints", () => {
    const level = map(13);
    let world = initialWorld(level);
    const planner = new Planner(level, world);
    planner.advance(1000);
    expect(planner.solved).toBe(true);
    const bot = new Controller(level);
    const inputs = planner.inputs();
    bot.follow(level.goal, inputs);
    for (let i = 0; i < inputs.length; i++) {
      const tick = step(level, world, bot.next(world, level.goal));
      if (tick.dead) throw Error(`Died on frame ${i}`);
      world = tick.world;
    }
    expect(rectsOverlap(world.player.bounds, level.goal)).toBe(true);
    expect(world.doors.every((d) => d.phase === "open")).toBe(true);
  });

  it("keeps a failed search distinct from a win", () => {
    const level = map(1);
    const planner = new Planner(
      level,
      initialWorld(level),
      near({ x: 8, y: 8 }),
    );
    planner.advance(30);
    expect(planner.solved).toBe(false);
    expect(planner.expanded).toBeLessThanOrEqual(30);
  });
});

describe("recordings", () => {
  it("distinguishes pressed edges from holds and emits the final release", () => {
    const first = {
      moveX: -1,
      moveY: -1,
      jumpPressed: true,
      climbHeld: true,
      dashPressed: false,
    };
    const log = record([first, { ...first, jumpPressed: false }]);
    expect(log.changes).toEqual([
      { frame: 0, ms: 0, down: ["ArrowLeft", "ArrowUp", "Z", "C"], up: [] },
      { frame: 1, ms: 17, down: [], up: ["C"] },
      { frame: 2, ms: 33, down: [], up: ["ArrowLeft", "ArrowUp", "Z"] },
    ]);
    expect(() =>
      decode({ ...log, changes: log.changes.slice(0, 2) }),
    ).toThrow();
  });
});
