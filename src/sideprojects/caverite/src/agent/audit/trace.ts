import type { LevelData, Rect } from "@/levels";
import { rectsOverlap } from "@/physics";
import type { PlayerInput } from "@/player";
import { Movement, type Complexity } from "../complexity";
import { actions, type Counts, type Policy } from "../policy";
import { decode, type Recording } from "../recording";
import { initialWorld, restart, step, type World } from "../world";

export interface Lesson {
  title: string;
  /** Floors apply to every successful route, regardless of technique choice. */
  minScore?: number;
  minTechniques?: number;
  minChain?: number;
  required?: Counts;
  encouraged?: Counts;
  /** A route must exist within these limits. */
  allowed?: Counts;
}

export interface Design {
  whole: Lesson;
  sections: Lesson[];
}

export interface Timing {
  /** Minimum contiguous successful window around a recorded edge, in frames. */
  window: number;
  button: "jump" | "dash" | "horizontal" | "vertical" | "climb";
  frame: number;
  trials: number;
  wins: number;
  corrections: number;
  recovered: number;
}

export interface Run {
  label: string;
  section: number; // -1 is the entire level
  start: "spawn" | "arrival" | "restart";
  result: "clear" | "violation" | "shortcut" | "screened" | "inconclusive";
  policy: Policy;
  expanded: number;
  stop?: "budget" | "exhausted";
  log?: Recording;
  counts?: Counts;
  complexity?: Complexity;
  contacts?: number[];
  timing?: Timing;
  lock?: number;
}

export interface Report {
  id: number;
  sha256: string;
  design: Design;
  runs: Run[];
}

export function targetFor(level: LevelData, section: number): Rect {
  return level.checkpoints[section] ?? level.goal;
}

export function trace(
  level: LevelData,
  start: World,
  inputs: readonly PlayerInput[],
) {
  const states: World[] = [start];
  const counts: Counts = {};
  const contacts = new Set<number>();
  const timeline = [];
  const movement = new Movement();
  let world = start;
  for (const [frame, input] of inputs.entries()) {
    const tick = step(level, world, input);
    if (tick.dead) throw Error("Death on tick " + frame);
    const events = actions(level, world, input, tick);
    for (const action of events) counts[action] = (counts[action] ?? 0) + 1;
    movement.tick(world, tick.world, events);
    timeline.push(events);
    world = tick.world;
    states.push(world);
    for (const [i, cp] of level.checkpoints.entries()) {
      if (rectsOverlap(world.player.bounds, cp)) contacts.add(i);
    }
    if (
      frame < inputs.length - 1 &&
      rectsOverlap(world.player.bounds, level.goal)
    )
      throw Error("Route continues past the exit");
  }
  return {
    states,
    counts,
    complexity: movement.summary(),
    contacts: [...contacts],
    timeline,
    world,
  };
}

export function replayRun(level: LevelData, report: Report, run: Run) {
  let world = initialWorld(level);
  if (run.start !== "spawn") {
    for (let i = 0; i < run.section; i++) {
      const leg = report.runs.find(
        (r) => r.label === "Explorer" && r.section === i,
      );
      if (!leg?.log) throw Error("Missing checkpoint approach");
      world = trace(level, world, decode(leg.log)).world;
    }
    if (run.start === "restart")
      world = restart(level, world, run.section - 1).world;
  }
  if (!run.log) throw Error("Missing route");
  const inputs = decode(run.log);
  const journey = trace(level, world, inputs);
  if (!rectsOverlap(journey.world.player.bounds, targetFor(level, run.section)))
    throw Error("Missed " + run.label + " target");
  return { inputs, ...journey };
}
