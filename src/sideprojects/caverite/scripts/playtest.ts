import { strict as assert } from "node:assert";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { Planner } from "@/agent/planner";
import { BUTTONS, decode, record, type Recording } from "@/agent/recording";
import { HZ, initialWorld, step } from "@/agent/world";
import { CHAPTER_ONE_TITLES } from "@/game/chapterOne";
import { LEVEL_IDS, LEVELS } from "@/game/levels";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import type { LevelData } from "@/levels";
import { rectsOverlap } from "@/physics";
import type { PlayerInput } from "@/player";

function replay(level: LevelData, log: Recording) {
  const inputs = decode(log);
  let world = initialWorld(level);
  const checkpoints = new Set<number>();
  const events: Record<string, number> = {};
  const actions: { frame: number; events: string[] }[] = [];
  for (const [frame, input] of inputs.entries()) {
    const tick = step(level, world, input);
    if (tick.dead) throw new Error(`Death at frame ${frame}`);
    const effects: string[] = tick.events.filter((e) =>
      [
        "jump",
        "wallJump",
        "climbJump",
        "dash",
        "climbGrab",
        "wallBoost",
      ].includes(e),
    );
    for (const bounce of tick.bounces)
      effects.push(bounce.super ? "superSpring" : "spring");
    tick.world.doors.forEach((door, i) => {
      if (door.phase !== world.doors[i]!.phase && door.phase === "following")
        effects.push("key");
    });
    world = tick.world;
    level.checkpoints.forEach((cp, i) => {
      if (!checkpoints.has(i) && rectsOverlap(world.player.bounds, cp)) {
        checkpoints.add(i);
        effects.push("checkpoint");
      }
    });
    if (effects.length) actions.push({ frame, events: effects });
    for (const event of effects) events[event] = (events[event] ?? 0) + 1;
    if (
      rectsOverlap(world.player.bounds, level.goal) !==
      (frame === inputs.length - 1)
    ) {
      throw new Error(`Unexpected goal state at frame ${frame}`);
    }
  }
  if (!inputs.length) throw new Error("Empty recording");
  return { events, actions };
}

// Remove redundant holds/taps only when the complete suffix still wins.
// Inputs that change direction or aim are never shifted in time.
function simplify(level: LevelData, original: PlayerInput[]) {
  const inputs = [...original];
  const states = [initialWorld(level)];
  for (const input of inputs)
    states.push(step(level, states.at(-1)!, input).world);
  for (let i = inputs.length - 1; i >= 0; i--) {
    const input = inputs[i]!;
    if (!input.jumpPressed && !input.dashPressed && !input.climbHeld) continue;
    if (i && input.climbHeld && inputs[i - 1]!.climbHeld) continue;
    let end = i + 1;
    while (input.climbHeld && inputs[end]?.climbHeld) end++;
    let world = states[i]!;
    let valid = true;
    for (let j = i; j < inputs.length; j++) {
      const current = inputs[j]!;
      const tick = step(
        level,
        world,
        j < end
          ? {
              ...current,
              jumpPressed: false,
              dashPressed: false,
              climbHeld: false,
            }
          : current,
      );
      world = tick.world;
      const b = world.player.bounds;
      if (
        tick.dead ||
        b.x < 0 ||
        b.y < 0 ||
        b.x + b.width > level.width ||
        b.y + b.height > level.height ||
        rectsOverlap(b, level.goal) !== (j === inputs.length - 1)
      ) {
        valid = false;
        break;
      }
    }
    if (valid)
      for (let j = i; j < end; j++)
        inputs[j] = {
          ...inputs[j]!,
          jumpPressed: false,
          dashPressed: false,
          climbHeld: false,
        };
  }
  return inputs;
}

// Disturb one edge at a time. Leave all later controls untouched, allowing
// a quarter second of coasting at the exit. This measures replay sensitivity,
// not the size of the timing window a human can recover from.
function sensitivity(level: LevelData, log: Recording) {
  const inputs = decode(log);
  const states = [initialWorld(level)];
  for (const input of inputs)
    states.push(step(level, states.at(-1)!, input).world);
  const idle = {
    moveX: 0,
    moveY: 0,
    jumpPressed: false,
    dashPressed: false,
    climbHeld: false,
  };
  const trials = [];
  for (const [i, input] of inputs.entries()) {
    if (!input.jumpPressed && !input.dashPressed) continue;
    const field = input.jumpPressed ? "jumpPressed" : "dashPressed";
    for (const offset of [-1, 1]) {
      const shifted = i + offset;
      if (shifted < 0 || shifted >= inputs.length) continue;
      let world = states[Math.min(i, shifted)]!;
      let won = false;
      for (let j = Math.min(i, shifted); j < inputs.length + HZ / 4; j++) {
        const original = inputs[j] ?? idle;
        const tick = step(
          level,
          world,
          j === i || j === shifted
            ? { ...original, [field]: j === shifted }
            : original,
        );
        world = tick.world;
        if (tick.dead) break;
        if (rectsOverlap(world.player.bounds, level.goal)) {
          won = true;
          break;
        }
      }
      trials.push({
        frame: i,
        button: input.jumpPressed ? "C" : "X",
        offset,
        won,
      });
    }
  }
  return trials;
}

function stats(log: Recording) {
  const presses = log.changes.flatMap((c) => c.down.map(() => c.frame));
  const counts = Object.fromEntries(
    BUTTONS.map((key) => [
      key,
      log.changes.filter((c) => c.down.includes(key)).length,
    ]),
  );
  const peak = Math.max(
    0,
    ...presses.map((f) => presses.filter((t) => t >= f && t < f + HZ).length),
  );
  return {
    seconds: +(log.frames / HZ).toFixed(3),
    presses: presses.length,
    pressesPerSecond: +((presses.length * HZ) / log.frames).toFixed(2),
    peakPerSecond: peak,
    chordFrames: log.changes.filter((c) => c.down.length > 1).length,
    ...counts,
  };
}

const dir = "playtests/chapter-1";
mkdirSync(dir, { recursive: true });
const rows = [];
const timeline = ["level,frame,ms,button,edge"];
const verify = process.argv.includes("--verify");
for (const id of LEVEL_IDS.filter((id) => LEVELS[id].chapter === 1)) {
  const definition = LEVELS[id];
  const raw = readFileSync("public" + definition.mapUrl, "utf8");
  const sha256 = createHash("sha256").update(raw).digest("hex");
  const level = createLevelFromTiled(JSON.parse(raw));
  const file = `${dir}/level${id}.json`;
  let log: Recording;
  let expanded: number;
  if (verify) {
    const saved = JSON.parse(readFileSync(file, "utf8"));
    if (saved.sha256 !== sha256) throw new Error(`Stale level ${id}`);
    log = saved.log;
    expanded = saved.summary.expanded;
  } else {
    const planner = new Planner(level, initialWorld(level));
    planner.advance(12000);
    if (!planner.solved) {
      console.error("Search incomplete", id, planner.expanded, planner.closest);
      process.exitCode = 1;
      continue;
    }
    expanded = planner.expanded;
    log = record(simplify(level, planner.inputs()));
  }
  const { events, actions } = replay(level, log);
  const trials = sensitivity(level, log);
  const name = CHAPTER_ONE_TITLES[id - 1] ?? definition.label;
  const summary = {
    level: id,
    name,
    ...stats(log),
    expanded,
    timingTrials: trials.length,
    timingFailures: trials.filter((t) => !t.won).length,
  };
  rows.push(summary);
  for (const change of log.changes) {
    for (const edge of ["up", "down"] as const) {
      for (const button of change[edge])
        timeline.push([id, change.frame, change.ms, button, edge].join(","));
    }
  }
  const report = { summary, sha256, log, events, actions, trials };
  if (verify)
    assert.deepEqual(JSON.parse(readFileSync(file, "utf8")), report, file);
  else writeFileSync(file, JSON.stringify(report, null, 2) + "\n");
  console.log(id, name, log.frames, "frames", summary.presses, "presses");
}
if (!process.exitCode) {
  const csv = [
    Object.keys(rows[0]!).join(","),
    ...rows.map((row) => Object.values(row).join(",")),
  ];
  for (const [name, lines] of [
    ["summary", csv],
    ["timeline", timeline],
  ] as const) {
    const file = dir + "/" + name + ".csv";
    const content = lines.join("\n") + "\n";
    if (verify) assert.equal(readFileSync(file, "utf8"), content, file);
    else writeFileSync(file, content);
  }
}
