import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import {
  actions,
  decode,
  idle,
  initialWorld,
  Planner,
  profiles,
  record,
  restart,
  score,
  step,
} from "../index";
import { audit } from "./audit";
import { chapter } from "./chapter";
import { progression } from "./progression";
import { replayRun, trace, type Design, type Report } from "./trace";

function levelFor(id: number) {
  return createLevelFromTiled(
    JSON.parse(
      readFileSync("public/assets/maps/chapter-1/level" + id + ".json", "utf8"),
    ),
  );
}

function reportFor(id: number): Report {
  return JSON.parse(
    readFileSync("playtests/audit/level" + id + ".json", "utf8"),
  );
}

describe("design checks", () => {
  it("can disprove a plausible dash requirement with a replayable route", () => {
    const level = levelFor(1);
    const start = initialWorld(level);
    const fast = new Planner(level, start);
    fast.advance(100);
    expect(fast.solved).toBe(true);
    expect(trace(level, start, fast.inputs()).counts.dash).toBeGreaterThan(0);
    const spec = { title: "Impossible claim", required: { dash: 1 } };
    const design: Design = { whole: spec, sections: [spec] };
    const runs = audit(level, design, record(fast.inputs()));
    const found = runs.find((r) => r.section === 0 && r.result === "violation");
    expect(found?.log).toBeDefined();
    const result = replayRun(
      level,
      { id: 1, sha256: "", design, runs },
      found!,
    );
    expect(result.counts.dash ?? 0).toBe(0);
    expect(result.inputs.some((input) => input.dashPressed)).toBe(false);
  });

  it("supports positive examples, hard caps and configurable prices", () => {
    const level = levelFor(1);
    const start = initialWorld(level);
    const p = new Planner(level, start, level.goal, {
      min: { dash: 1 },
      max: { dash: 1 },
    });
    p.advance(600);
    expect(p.solved).toBe(true);
    expect(trace(level, start, p.inputs()).counts.dash).toBe(1);
    const cheap = new Planner(level, start, level.goal, profiles.beginner);
    cheap.advance(300);
    expect(cheap.solved).toBe(true);
    expect(trace(level, start, cheap.inputs()).counts.dash ?? 0).toBe(0);
    expect(
      score({ dash: 1, jump: 2 }, 3, { seconds: 1, jump: 2, dash: 4 }),
    ).toBe(11);
    expect(
      () => new Planner(level, start, level.goal, { max: { dash: -1 } }),
    ).toThrow();
    expect(
      () => new Planner(level, start, level.goal, { weights: { jump: NaN } }),
    ).toThrow();
  });

  it("does not charge a second dash for an ignored X tap", () => {
    const level = levelFor(1);
    const start = initialWorld(level);
    const input = { ...idle, dashPressed: true, moveY: -1 };
    const first = step(level, start, input);
    expect(actions(level, start, input, first)).toContain("upDash");
    const release = step(level, first.world, idle).world;
    const second = step(level, release, input);
    expect(actions(level, release, input, second)).not.toContain("dash");
  });

  it("requires physical contact to restart and advances through the control lock", () => {
    const level = levelFor(4);
    const start = initialWorld(level);
    expect(() => restart(level, start, 0)).toThrow();
    const p = new Planner(level, start, level.checkpoints[0]);
    p.advance(200);
    const contact = trace(level, start, p.inputs()).world;
    const reset = restart(level, contact, 0);
    expect(reset.frames).toBe(36);
    expect(reset.world.player.bounds.x).toBe(level.checkpoints[0]!.respawn.x);
    expect(reset.world.player.velocity.x).toBe(0);
    expect(reset.world.player.dashAvailable).toBe(true);
  });

  it("keeps all authored lessons aligned with the actual checkpoint counts", () => {
    for (const [id, d] of Object.entries(chapter)) {
      expect(d.sections).toHaveLength(
        levelFor(Number(id)).checkpoints.length + 1,
      );
    }
  });

  it("increases both movement variety and complexity across chapter stages", () => {
    // Let individual lessons ease off. Weight each crossing equally, even
    // when it has many alternative recordings or a longer traversal time.
    let first = 1;
    let previousScore = 0;
    let previousSkills = 0;
    for (const last of [3, 7, 12, 16, 19, 20]) {
      const legs = [];
      for (let id = first; id <= last; id++) {
        const report = reportFor(id);
        expect(report.design).toEqual(chapter[id]);
        legs.push(...progression(report));
      }
      const stage = `Levels ${first}–${last}`;
      expect(
        legs.every((leg) => leg.best && !leg.failed),
        stage,
      ).toBe(true);
      const meanScore =
        legs.reduce((sum, leg) => sum + leg.best!.score, 0) / legs.length;
      const meanSkills =
        legs.reduce((sum, leg) => sum + leg.best!.techniques, 0) / legs.length;
      expect(meanScore, stage).toBeGreaterThan(previousScore);
      expect(meanSkills, stage).toBeGreaterThan(previousSkills);
      previousScore = meanScore;
      previousSkills = meanSkills;
      first = last + 1;
    }
  });

  it("keeps the finale varied while allowing a recovery section", () => {
    const report = reportFor(20);
    const legs = progression(report);
    expect(legs).toHaveLength(8);
    expect(legs.every((leg) => leg.best && !leg.failed)).toBe(true);
    for (const [score, count] of [
      [8, 6],
      [10, 4],
      [12, 2],
    ] as const) {
      expect(
        legs.filter((leg) => leg.best!.score >= score).length,
      ).toBeGreaterThanOrEqual(count);
      expect(
        chapter[20]!.sections.filter((leg) => (leg.minScore ?? 0) >= score)
          .length,
      ).toBeGreaterThanOrEqual(count);
    }
    expect(
      legs.filter((leg) => leg.best!.chain >= 4).length,
    ).toBeGreaterThanOrEqual(2);
    expect(legs.some((leg) => leg.best!.score < 8)).toBe(true);
    expect(report.design.whole.minTechniques).toBeGreaterThanOrEqual(6);
    expect(
      report.runs.some(
        (r) =>
          r.section === -1 &&
          r.policy.complexity?.maxTechniques === 5 &&
          r.result === "screened",
      ),
    ).toBe(true);
  });

  it("replays stealth without a single frame of guard detection", () => {
    const level = levelFor(14);
    const report = reportFor(14);
    const ghost = report.runs.find((r) => r.label === "Ghost")!;
    expect(ghost.log).toBeDefined();
    expect(replayRun(level, report, ghost).states.some((w) => w.seen)).toBe(
      false,
    );
    const speed = report.runs.find((r) => r.label === "Speedrunner")!;
    expect(
      trace(level, initialWorld(level), decode(speed.log!)).counts.seen,
    ).toBeGreaterThan(0);
  });
});
