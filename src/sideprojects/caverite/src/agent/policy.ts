import { isVerticalDash } from "@/game/manholeCovers";
import type { ComplexityPolicy } from "./complexity";
import type { LevelData } from "@/levels";
import { rectsOverlap } from "@/physics";
import type { PlayerInput } from "@/player";
import type { step, World } from "./world";

export type Action =
  | "jump"
  | "wallJump"
  | "climbJump"
  | "climbGrab"
  | "wallSlide"
  | "dash"
  | "upDash"
  | "downDash"
  | "horizontalDash"
  | "diagonalDash"
  | "dashJump"
  | "rollJump"
  | "roll"
  | "crouch"
  | "compact"
  | "leaves"
  | "cover"
  | "seen"
  | "spring"
  | "superSpring"
  | "key"
  | "duct"
  | "crumble"
  | "ice";

export type Counts = Partial<Record<Action, number>>;
export interface Policy {
  /** Cost per actual event, plus cost per elapsed second. */
  weights?: Counts & { seconds?: number };
  distanceWeight?: number;
  complexity?: ComplexityPolicy;
  /** Hard caps for this journey. Zero disables a mechanic. */
  max?: Counts;
  /** Optional positive witness search. Never used to rule out bypasses. */
  min?: Counts;
}

export const profiles = {
  speedrunner: {},
  simplicity: { complexity: { weight: 2 } },
  basic: {
    max: {
      wallJump: 0,
      wallSlide: 0,
      climbGrab: 0,
      climbJump: 0,
      roll: 0,
      dashJump: 0,
    },
  },
  beginner: {
    weights: {
      seconds: 1,
      jump: 0.6,
      dash: 5,
      climbGrab: 6,
      wallJump: 5,
      roll: 2,
      seen: 10,
    },
    max: { dashJump: 0, climbJump: 0 },
  },
  minimalist: {
    weights: {
      seconds: 1,
      jump: 2,
      roll: 3,
      dash: 4,
      climbGrab: 5,
      wallJump: 5,
      climbJump: 5,
      dashJump: 8,
      superSpring: 8,
      leaves: 2,
      duct: 3,
      seen: 20,
    },
  },
  ghost: { max: { seen: 0 } },
  reckless: { weights: { seconds: 2, cover: 6, leaves: 4 } },
} satisfies Record<string, Policy>;

// Use transitions, not key presses. Held buttons, failed inputs and seconds
// spent inside a leaf volume must not count as additional actions.
export function actions(
  level: LevelData,
  before: World,
  input: PlayerInput,
  tick: ReturnType<typeof step>,
) {
  const after = tick.world;
  const p = after.player;
  const prev = before.player;
  const result: Action[] = [];
  for (const event of tick.events) {
    switch (event) {
      case "jump":
        if (prev.dashTimeRemaining > 0 || tick.events.includes("dash"))
          result.push("dashJump");
        else if (prev.rolling || p.rolling) result.push("rollJump");
        result.push("jump");
        break;
      case "wallJump":
      case "climbJump":
      case "climbGrab":
        result.push(event);
        break;
      case "dash":
        result.push("dash");
        result.push(
          input.moveY < 0
            ? "upDash"
            : input.moveY > 0
              ? "downDash"
              : "horizontalDash",
        );
        if (input.moveY && input.moveX) result.push("diagonalDash");
        break;
      case "wallSlideStart":
        result.push("wallSlide");
        break;
      case "iceGlideStart":
        result.push("ice");
        break;
    }
  }
  if (p.rolling && !prev.rolling) result.push("roll");
  if (p.crouching && !prev.crouching) result.push("crouch");
  if ((p.rolling || p.crouching) && !(prev.rolling || prev.crouching))
    result.push("compact");
  if (p.inLeaves && !prev.inLeaves) result.push("leaves");
  if (after.seen && !before.seen) result.push("seen");
  if (after.concealed && !before.concealed) result.push("cover");
  // A dash can enter a lid on the tick its timer expires. The player
  // was still dashing during the sweep that produced this overlap.
  if (isVerticalDash(p) || isVerticalDash(prev)) {
    for (const lid of level.manholeCovers) {
      if (
        rectsOverlap(lid, p.bounds) &&
        !(isVerticalDash(prev) && rectsOverlap(lid, prev.bounds))
      )
        result.push("duct");
    }
  }
  for (const bounce of tick.bounces)
    result.push(bounce.super ? "superSpring" : "spring");
  for (let i = 0; i < after.doors.length; i++)
    if (
      after.doors[i]!.phase === "following" &&
      before.doors[i]!.phase === "idle"
    )
      result.push("key");
  for (let i = 0; i < after.crumbles.length; i++)
    if (
      after.crumbles[i]!.phase === "shaking" &&
      before.crumbles[i]!.phase === "idle"
    )
      result.push("crumble");
  return result;
}

export function meets(counts: Counts, min: Counts) {
  return (Object.keys(min) as Action[]).every(
    (k) => (counts[k] ?? 0) >= min[k]!,
  );
}

/** Apply one price list to different recorded routes for a fair comparison. */
export function score(
  counts: Counts,
  seconds: number,
  weights: NonNullable<Policy["weights"]>,
) {
  return (Object.keys(counts) as Action[]).reduce(
    (total, action) => total + (counts[action] ?? 0) * (weights[action] ?? 0),
    seconds * (weights.seconds ?? 0),
  );
}
