import type { LevelData, Rect } from "@/levels";
import { rectsOverlap } from "@/physics";
import type { PlayerInput } from "@/player";
import { Planner } from "../planner";
import { idle, step } from "../world";
import type { Timing, trace } from "./trace";

export const radius = 6;
const reaction = 12;

// Sensitivity of an exact route vs. recovery after a 200 ms reaction delay.
// No stochastic polling or system clock: each run tests the same variations.
export function timing(
  level: LevelData,
  target: Rect,
  inputs: readonly PlayerInput[],
  journey: ReturnType<typeof trace>,
): Timing | undefined {
  let tightest: Timing | undefined;
  let trials = 0,
    wins = 0,
    corrections = 0,
    recovered = 0;
  for (const [frame, input] of inputs.entries()) {
    const previous = inputs[frame - 1] ?? idle;
    for (const [field, button] of [
      ["jumpPressed", "jump"],
      ["dashPressed", "dash"],
      ["moveX", "horizontal"],
      ["moveY", "vertical"],
      ["climbHeld", "climb"],
    ] as const) {
      const tap = field === "jumpPressed" || field === "dashPressed";
      if (tap ? !input[field] : input[field] === previous[field]) continue;
      let window = 1;
      for (const sign of [-1, 1]) {
        let contiguous = true;
        for (let n = 1; n <= radius; n++) {
          const shifted = frame + n * sign;
          if (shifted < 0 || shifted >= inputs.length) break;
          // Shift a held edge by extending one side and shortening the other.
          // Never erase a shorter hold or cross another change on the same axis.
          if (
            !tap &&
            (sign > 0
              ? inputs[shifted]![field] !== input[field]
              : (inputs[shifted - 1] ?? idle)[field] !== previous[field])
          )
            break;
          // Don't merge two presses into an impossible double tap.
          if (
            tap &&
            [shifted - 1, shifted, shifted + 1].some(
              (i) => i !== frame && inputs[i]?.[field],
            )
          )
            break;
          const begin = Math.min(frame, shifted);
          let world = journey.states[begin]!;
          let recovery: typeof world | undefined;
          let won = false;
          for (let i = begin; i < inputs.length + 15; i++) {
            const original = inputs[i] ?? idle;
            let altered = original;
            if (tap && (i === shifted || i === frame))
              altered = { ...original, [field]: i === shifted };
            else if (!tap && i < Math.max(frame, shifted))
              altered = {
                ...original,
                [field]: sign > 0 ? previous[field] : input[field],
              };
            const tick = step(level, world, altered);
            if (tick.dead) break;
            world = tick.world;
            if (rectsOverlap(world.player.bounds, target)) {
              won = true;
              break;
            }
            if (rectsOverlap(world.player.bounds, level.goal)) break;
            if (
              i === begin + reaction &&
              !original.jumpPressed &&
              !original.dashPressed
            )
              recovery = world;
          }
          trials++;
          if (won) {
            wins++;
            if (contiguous) window++;
          } else contiguous = false;
          // Probe the two largest disturbances per button, limiting CPU time.
          if (n === radius) {
            corrections++;
            if (won) recovered++;
            else if (recovery) {
              const search = new Planner(level, recovery, target);
              search.advance(100);
              if (search.solved) recovered++;
            }
          }
        }
      }
      if (!tightest || window < tightest.window)
        tightest = {
          window,
          button,
          frame,
          trials,
          wins,
          corrections,
          recovered,
        };
    }
  }
  return tightest && { ...tightest, trials, wins, corrections, recovered };
}
