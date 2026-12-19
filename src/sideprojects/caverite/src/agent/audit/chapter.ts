import type { Counts } from "../policy";
import type { Design, Lesson } from "./trace";

// Each row runs from spawn through the blue markers in Tiled order to the
// exit. "required" launches an independent search *below* each threshold.
// "encouraged" asks for a positive example and records alternate solutions.
const dash = { dash: 1 };
const noDash = { dash: 0 };
const jump = { jump: 1 };
const leaves = { leaves: 1 };
const key = { key: 1 };
const wall = { wallJump: 1 };
const duct = { duct: 1 };
const spring = { spring: 1 };
const crumble = { crumble: 1 };
const cover = { cover: 1 };
const up = { upDash: 1 };
function lesson(
  title: string,
  required: Counts = {},
  encouraged: Counts = {},
  allowed: Counts = {},
): Lesson {
  return { title, required, encouraged, allowed };
}
function practice(title: string, encouraged: Counts) {
  return lesson(title, {}, encouraged);
}
// Each pair gives a minimum score and (optionally) the number of distinct
// skills in one uninterrupted chain. The whole-level repertoire also applies
// to runs which skip checkpoints. A zero leaves room for a rest or tutorial.
type Target = number | [score: number, chain: number];
function course(
  minTechniques: number,
  targets: Target[],
  whole: Lesson,
  ...sections: Lesson[]
): Design {
  if (targets.length !== sections.length)
    throw Error("Missing difficulty target for " + whole.title);
  return {
    whole: { ...whole, minTechniques },
    sections: sections.map((lesson, i) => {
      const t = targets[i]!;
      const [minScore, minChain] = typeof t === "number" ? [t, 0] : t;
      return { ...lesson, minScore, minChain };
    }),
  };
}

export const chapter: Record<number, Design> = {
  1: course(
    1,
    [2],
    lesson("Find a comfortable jump rhythm", {}, jump, noDash),
    practice("Run and jump", jump),
  ),
  2: course(
    1,
    [2],
    lesson("Fit under the roots", { compact: 1 }, { roll: 1 }, noDash),
    lesson("Roll or crawl", { compact: 1 }, { roll: 1 }),
  ),
  3: course(
    1,
    [2, 2],
    lesson("Jump the briars", {}, jump, noDash),
    practice("Clear the first thorns", jump),
    practice("Land between hazards", jump),
  ),
  4: course(
    2,
    [2, 2, [5, 2]],
    lesson("Learn the air dash", dash, { horizontalDash: 1 }, { dashJump: 0 }),
    practice("Try a horizontal dash", { horizontalDash: 1 }),
    practice("Rest and recharge", dash),
    lesson("Cross the washout", dash),
  ),
  5: course(
    2,
    [[5, 2], 2, 2],
    lesson(
      "Aim the dash",
      dash,
      { diagonalDash: 1 },
      { wallJump: 0, climbGrab: 0, dashJump: 0 },
    ),
    lesson("Reach the first hook", up),
    practice("Aim across", { diagonalDash: 1 }),
    practice("Kick off the high wall", wall),
  ),
  6: course(
    2,
    [0, [5, 2], [5, 2]],
    lesson("Chain a wall kick and a dash", dash, wall),
    practice("Slide down the flue", { wallSlide: 1 }),
    practice("Kick upward", wall),
    lesson("Escape the shaft", dash, up),
  ),
  7: course(
    2,
    [5, 2, [5, 2], 5, [5, 2]],
    lesson("Land and recharge", { dash: 2 }),
    practice("Climb the trunk", { climbGrab: 1 }),
    practice("Cross the hollow", dash),
    lesson("Reach the crown", dash),
    practice("Rest on the branch", wall),
    lesson("Launch again", dash),
  ),
  8: course(
    2,
    [2, 5, 2, [5, 2]],
    lesson("Move through the canopy", dash, leaves),
    practice("Steer in leaves", leaves),
    lesson("Leave the canopy", dash),
    practice("Recharge in leaves", leaves),
    lesson("Cross open air", dash),
  ),
  9: course(
    2,
    [0, 5, 5, 2, [5, 2]],
    lesson("Keep moving on deadwood", dash, crumble),
    practice("Trigger a loose branch", crumble),
    lesson("Dash to safety", dash),
    practice("Reset in foliage", leaves),
    practice("Cross before collapse", crumble),
    lesson("Leap from the last beam", dash, { rollJump: 1 }),
  ),
  10: course(
    2,
    [4, 5, 2, [5, 2], [5, 2], 5],
    lesson("Kick off ice", dash, wall),
    practice("Test the ice", jump),
    lesson("Climb the ice lip", dash),
    practice("Reverse direction", wall),
    practice("Kick up the shaft", wall),
    lesson("Cross the cold gap", dash),
    practice("Leave the ice", { ice: 1 }),
  ),
  11: course(
    2,
    [0, 6, 2, [6, 2], 5],
    lesson("Convert a dive into height", dash, { superSpring: 1 }),
    practice("Bounce", spring),
    lesson("Dash out", dash),
    practice("Line up the drop", jump),
    practice("Drive a spring down", { superSpring: 1 }),
    lesson("Clear the press", dash),
  ),
  12: course(
    2,
    [5, 5, [5, 2], 5, 5],
    lesson("Break through service lids", { dash: 3, duct: 2 }),
    lesson("Dive into the pipe", duct),
    lesson("Drop through the lid", duct),
    lesson("Burst upward", duct),
    lesson("Escape the press", dash),
    lesson("Drop to the exit", duct),
  ),
  13: course(
    3,
    [5, 5, 5, 5, 4],
    lesson("Carry the keys", { ...dash, ...key }),
    lesson("Find the first key", key),
    lesson("Open the upper lock", dash, key),
    practice("Bounce through the lid", spring),
    practice("Claim the last key", key),
    practice("Slip outside", leaves),
  ),
  14: course(
    3,
    [2, 5, 6, 5, 5],
    lesson("Pass the first watch", dash, cover),
    practice("Find cover", cover),
    lesson("Pass the sentry", dash),
    practice("Duck under the sentry booth", leaves),
    practice("Scale the sentry tower", dash),
    practice("Slip out of sight", cover),
  ),
  15: course(
    4,
    [5, 4, 5, 5, 6, 4],
    lesson("Move between patrols", { dash: 2 }, cover),
    lesson("Exit the canopy", dash),
    practice("Find a blind spot", cover),
    lesson("Drop into the duct", duct),
    lesson("Take off before collapse", dash),
    practice("Lift the key", key),
    lesson("Clear the broken bridge", dash),
  ),
  16: course(
    4,
    [5, 7, [8, 2], [9, 2], [8, 2], [8, 2]],
    lesson("Carry momentum", { dash: 2 }, { dashJump: 1 }),
    practice("Launch from the rail", { dashJump: 1 }),
    lesson("Transfer off the loose beam", dash),
    lesson("Dash the ice corridor", dash),
    practice("Spring through the hatch", spring),
    practice("Break sight", cover),
    lesson("Clear the final rail", dash),
  ),
  17: course(
    4,
    [7, 4, 7, 5, 5, 7, 7],
    lesson("Balance keys and height", { dash: 2 }, key),
    lesson("Leave the falling beam", dash),
    practice("Recover the key", key),
    lesson("Rise past the ice", dash),
    lesson("Reach the catwalk", dash),
    practice("Rest under cover", leaves),
    lesson("Carry across ice", dash),
    practice("Kick to the raised exit", jump),
  ),
  18: course(
    4,
    [6, 8, 5, 8, 8, 8, 8, 4],
    lesson("Change direction on ice", { dash: 3 }, duct),
    lesson("Cross the double chasm", dash),
    lesson("Drop through ice", duct),
    lesson("Transfer from the spring", dash),
    practice("Rebound into the chute", spring),
    practice("Get the key", key),
    lesson("Dive again", duct),
    lesson("Slide under the ice shelf", dash),
    practice("Find shelter", leaves),
  ),
  19: course(
    5,
    [9, 6, 10, [10, 3], 7, 5, 7],
    lesson("Infiltrate the night shift", { dash: 3 }, cover),
    practice("Pass security", cover),
    lesson("Clear the ice", dash),
    lesson("Carry the key", dash, key),
    lesson("Rise through a lid", duct),
    lesson("Land before collapse", dash),
    practice("Wait out the watch", cover),
    lesson("Finish the relay", dash),
  ),
  20: course(
    6,
    [7, [10, 4], 8, [12, 4], 12, 4, 10, 8],
    lesson("Escape from the vault", { dash: 3, key: 2 }, cover),
    lesson("Race the collapsing vent", dash),
    practice("Launch to the first key", key),
    lesson("Fire through the canopy shaft", dash, duct),
    lesson("Roll off the ice chute", dash),
    practice("Lift the vault key", key),
    practice("Kick from spring to spring", wall),
    lesson("Cross the shattered timber", dash),
    practice("Break through the treetop hatch", duct),
  ),
};
