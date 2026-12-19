import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import type { PlayerInput } from "@/player";
import { idle, initialWorld, Movement, Planner, record } from "../index";
import { audit } from "./audit";
import { progression } from "./progression";
import { radius, timing } from "./timing";
import { replayRun, trace } from "./trace";

const level = createLevelFromTiled(
  JSON.parse(readFileSync("public/assets/maps/chapter-1/level1.json", "utf8")),
);
const start = initialWorld(level);
const right = { ...idle, moveX: 1 };
const down = { ...right, moveY: 1 };
const hold = (input: PlayerInput, frames: number) =>
  Array<PlayerInput>(frames).fill(input);

function land(movement: Movement) {
  const floor = { ...start, player: { ...start.player, grounded: true } };
  for (let i = 0; i < 6; i++) movement.tick(floor, floor, []);
}

describe("movement variety", () => {
  it("counts skills and linked pairs only once across repeated crossings", () => {
    const m = new Movement();
    expect(m.score).toBe(0);
    for (let i = 0; i < 10; i++) {
      m.tick(start, start, ["jump"]);
      land(m);
    }
    expect(m.summary()).toEqual({
      score: 2,
      techniques: ["jump"],
      chain: 1,
      links: [],
    });
    for (let i = 0; i < 10; i++) {
      m.tick(start, start, ["jump"]);
      m.tick(start, start, ["dash", "upDash", "diagonalDash"]);
      land(m);
    }
    expect(m.summary()).toEqual({
      score: 5,
      techniques: ["jump", "dash"],
      chain: 2,
      links: ["jump → dash"],
    });
  });

  it("caps the bonus at three links and separates chains after landing", () => {
    const m = new Movement();
    for (const skill of [
      "jump",
      "dash",
      "wallJump",
      "climbJump",
      "cover",
    ] as const)
      m.tick(start, start, [skill]);
    expect(m.score).toBe(13);
    land(m);
    m.tick(start, start, ["duct"]);
    expect(m.summary()).toMatchObject({ score: 15, chain: 5 });
    expect(m.summary().links).not.toContain("cover → duct");
  });

  it("keeps equal-cost search histories distinct and branches independently", () => {
    const a = new Movement();
    const b = a.fork();
    a.tick(start, start, ["jump", "dash"]);
    b.tick(start, start, ["dash", "jump"]);
    land(a);
    land(b);
    expect(a.score).toBe(b.score);
    expect(a.key()).not.toBe(b.key());

    const child = a.fork();
    child.tick(start, start, ["dash", "jump"]);
    expect(child.score).toBe(6);
    expect(a.summary().links).toEqual(["jump → dash"]);
  });

  it("does not score a held roll again after a quick launch", () => {
    const run = trace(level, start, [
      ...hold(right, 5),
      down,
      { ...down, jumpPressed: true },
      ...hold(down, 6),
    ]);
    expect(run.counts).toMatchObject({ rollJump: 1, roll: 1 });
    expect(run.complexity).toMatchObject({
      score: 5,
      chain: 2,
      links: ["roll → jump"],
    });
  });

  it("recognizes a rolling launch and an airborne dash from real controls", () => {
    const run = trace(level, start, [
      ...hold(right, 5),
      ...hold(down, 4),
      { ...down, jumpPressed: true },
      ...hold(down, 4),
      { ...right, moveY: -1, dashPressed: true },
    ]);
    expect(run.counts).toMatchObject({ rollJump: 1, jump: 1, diagonalDash: 1 });
    expect(run.complexity).toMatchObject({
      score: 8,
      chain: 3,
      links: ["roll → jump", "jump → dash"],
    });
  });

  it("distinguishes a brief wall touch from a controlled slide into a kick", () => {
    const wall = {
      ...level,
      spawn: { x: 146, y: 130 },
      solids: [{ x: 160, y: 0, width: 16, height: 256 }],
    };
    const kick = (frames: number) =>
      trace(wall, initialWorld(wall), [
        ...hold(right, frames),
        { ...idle, moveX: -1, jumpPressed: true },
      ]);
    const brush = kick(5);
    expect(brush.counts.wallSlide).toBe(1);
    expect(brush.complexity.techniques).toEqual(["wallJump"]);
    expect(kick(6).complexity).toMatchObject({
      score: 5,
      chain: 2,
      links: ["wallSlide → wallJump"],
    });
  });
});

describe("simplicity searches", () => {
  it("rejects fractional caps and invalid weights", () => {
    for (const complexity of [
      { maxScore: -1 },
      { maxChain: 0.1 },
      { maxTechniques: Infinity },
      { weight: NaN },
    ])
      expect(
        () => new Planner(level, start, level.goal, { complexity }),
      ).toThrow(RangeError);
  });

  it("finds a roll jump without prescribing its timing", () => {
    const p = new Planner(level, start, level.goal, {
      min: { rollJump: 1 },
      max: { dash: 0 },
    });
    p.advance(300);
    expect(p.solved).toBe(true);
    expect(trace(level, start, p.inputs()).complexity.links).toContain(
      "roll → jump",
    );
  });

  it.each([{ maxScore: 1 }, { maxTechniques: 0 }, { maxChain: 0 }])(
    "enforces %o throughout the search",
    (complexity) => {
      const p = new Planner(level, start, level.goal, { complexity });
      p.advance(300);
      expect(p.solved).toBe(false);
    },
  );

  it("independently challenges each floor and preserves replayable bypasses", () => {
    const p = new Planner(level, start);
    p.advance(100);
    expect(p.solved).toBe(true);
    const design = {
      whole: { title: "Any route" },
      sections: [
        { title: "Overstated", minScore: 3, minTechniques: 2, minChain: 2 },
      ],
    };
    const runs = audit(level, design, record(p.inputs()));
    const report = { id: 1, sha256: "", design, runs };
    for (const [field, cap] of [
      ["maxScore", 2],
      ["maxTechniques", 1],
      ["maxChain", 1],
    ] as const) {
      const found = runs.find(
        (r) => r.section === 0 && r.policy.complexity?.[field] === cap,
      );
      expect(found?.policy.complexity).toEqual({ [field]: cap });
      expect(found?.policy.min).toBeUndefined();
      expect(found?.result).toBe("violation");
      const replay = replayRun(level, report, found!);
      expect(replay.complexity).toEqual(found?.complexity);
      expect(replay.complexity).toMatchObject({ score: 2, chain: 1 });
    }
    expect(progression(report)[0]).toMatchObject({
      failed: true,
      best: { score: 2, techniques: 1, chain: 1 },
    });
  });

  it("perturbs the start of a held direction once, without requiring a button tap", () => {
    const inputs = [...hold(idle, 7), ...hold(right, 12)];
    const target = { x: 113, y: 202, width: 3, height: 20 };
    const measured = timing(level, target, inputs, trace(level, start, inputs));
    expect(measured).toMatchObject({
      button: "horizontal",
      frame: 7,
      trials: radius * 2,
      corrections: 2,
    });
    expect(measured!.wins).toBeLessThan(measured!.trials);
    expect(measured!.wins).toBeGreaterThan(0);
  });
});
