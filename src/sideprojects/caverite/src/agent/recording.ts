import { createPlayerInput, type PlayerInput } from "@/player";
import { HZ } from "./world";

export const BUTTONS = [
  "ArrowLeft",
  "ArrowRight",
  "ArrowUp",
  "ArrowDown",
  "Z",
  "C",
  "X",
] as const;
export type Button = (typeof BUTTONS)[number];
export interface Change {
  frame: number;
  ms: number;
  down: Button[];
  up: Button[];
}
export interface Recording {
  hz: number;
  frames: number;
  changes: Change[];
}

function pressed(input: PlayerInput) {
  const values = [
    input.moveX < 0,
    input.moveX > 0,
    input.moveY < 0,
    input.moveY > 0,
    input.climbHeld,
    input.jumpPressed,
    input.dashPressed,
  ];
  return BUTTONS.filter((_, i) => values[i]);
}

// Frame zero precedes the first tick. The last event releases held controls
// after the final tick, without advancing simulation time.
export function record(inputs: readonly PlayerInput[]): Recording {
  const changes: Change[] = [];
  let previous: Button[] = [];
  for (let frame = 0; frame <= inputs.length; frame++) {
    const current = frame === inputs.length ? [] : pressed(inputs[frame]!);
    const down = current.filter((k) => !previous.includes(k));
    const up = previous.filter((k) => !current.includes(k));
    if (down.length || up.length)
      changes.push({ frame, ms: Math.round((frame * 1000) / HZ), down, up });
    previous = current;
  }
  return { hz: HZ, frames: inputs.length, changes };
}

export function decode(log: Recording): PlayerInput[] {
  if (log.hz !== HZ) throw new Error("Incompatible tick rate");
  const held = new Set<Button>();
  const frames: PlayerInput[] = [];
  let index = 0;
  for (let frame = 0; frame <= log.frames; frame++) {
    const change = log.changes[index];
    const active = change?.frame === frame ? change : undefined;
    if (active) {
      index++;
      for (const key of active.up)
        if (!held.delete(key))
          throw new Error(`Unexpected release at ${frame}`);
      for (const key of active.down) {
        if (held.has(key)) throw new Error(`Duplicate press at ${frame}`);
        held.add(key);
      }
    }
    if (frame === log.frames) break;
    frames.push(
      createPlayerInput({
        moveLeftHeld: held.has("ArrowLeft"),
        moveRightHeld: held.has("ArrowRight"),
        moveUpHeld: held.has("ArrowUp"),
        moveDownHeld: held.has("ArrowDown"),
        climbHeld: held.has("Z"),
        jumpPressed: active?.down.includes("C") ?? false,
        dashPressed: active?.down.includes("X") ?? false,
      }),
    );
  }
  if (held.size || index !== log.changes.length)
    throw new Error("Unbalanced recording");
  return frames;
}
