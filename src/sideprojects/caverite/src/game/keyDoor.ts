import type { KeyDoorData, Rect, Vec2 } from "@/levels";
import { rectsOverlap } from "@/physics";

export const KEY_PICKUP_SIZE = 16;
export const KEY_FLIGHT_SECONDS = 0.45;
export const DOOR_OPEN_SECONDS = 0.5;

const KEY_FOLLOW_HEIGHT = 15;
const KEY_FOLLOW_DISTANCE = 13;
const KEY_FOLLOW_SPRING = 70;
const KEY_FOLLOW_DAMPING = 11;
const DOOR_ACTIVATION_RANGE = 24;
const DOOR_SOLID_RELEASE_PROGRESS = 0.7;

export type KeyDoorPhase =
  | "idle"
  | "following"
  | "unlocking"
  | "opening"
  | "open";

export type KeyDoorEvent = "keyCollected" | "keyInserted" | "doorOpened";

export interface KeyDoorState {
  readonly phase: KeyDoorPhase;
  readonly phaseElapsed: number;
  readonly age: number;
  readonly keyPosition: Vec2;
  readonly keyVelocity: Vec2;
  readonly previousPlayerCenter: Vec2 | null;
  readonly trailDirection: -1 | 1;
  readonly flightStart: Vec2;
  readonly doorOpenProgress: number;
}

export interface KeyDoorUpdate {
  readonly state: KeyDoorState;
  readonly events: readonly KeyDoorEvent[];
}

function center(rect: Rect): Vec2 {
  return {
    x: rect.x + rect.width / 2,
    y: rect.y + rect.height / 2,
  };
}

function pickupBounds(position: Vec2): Rect {
  return {
    x: position.x - KEY_PICKUP_SIZE / 2,
    y: position.y - KEY_PICKUP_SIZE / 2,
    width: KEY_PICKUP_SIZE,
    height: KEY_PICKUP_SIZE,
  };
}

function expanded(rect: Rect, amount: number): Rect {
  return {
    x: rect.x - amount,
    y: rect.y - amount,
    width: rect.width + amount * 2,
    height: rect.height + amount * 2,
  };
}

function mix(from: number, to: number, progress: number): number {
  return from + (to - from) * progress;
}

function easeInOutCubic(progress: number): number {
  return progress < 0.5
    ? 4 * progress * progress * progress
    : 1 - Math.pow(-2 * progress + 2, 3) / 2;
}

export function createKeyDoorState(definition: KeyDoorData): KeyDoorState {
  return {
    phase: "idle",
    phaseElapsed: 0,
    age: 0,
    keyPosition: { ...definition.key },
    keyVelocity: { x: 0, y: 0 },
    previousPlayerCenter: null,
    trailDirection: 1,
    flightStart: { ...definition.key },
    doorOpenProgress: 0,
  };
}

export function updateKeyDoor(
  state: KeyDoorState,
  definition: KeyDoorData,
  dt: number,
  playerBounds: Rect,
): KeyDoorUpdate {
  const step = Math.max(0, Math.min(dt, 0.05));
  const age = state.age + step;
  const playerCenter = center(playerBounds);

  if (state.phase === "idle") {
    if (!rectsOverlap(playerBounds, pickupBounds(definition.key))) {
      return {
        state: { ...state, age, previousPlayerCenter: playerCenter },
        events: [],
      };
    }

    return {
      state: {
        ...state,
        phase: "following",
        phaseElapsed: 0,
        age,
        previousPlayerCenter: playerCenter,
        keyVelocity: { x: 0, y: 0 },
      },
      events: ["keyCollected"],
    };
  }

  if (state.phase === "following") {
    if (rectsOverlap(playerBounds, expanded(definition.door, DOOR_ACTIVATION_RANGE))) {
      return {
        state: {
          ...state,
          phase: "unlocking",
          phaseElapsed: 0,
          age,
          previousPlayerCenter: playerCenter,
          flightStart: { ...state.keyPosition },
          keyVelocity: { x: 0, y: 0 },
        },
        events: [],
      };
    }

    const movementX =
      state.previousPlayerCenter === null
        ? 0
        : playerCenter.x - state.previousPlayerCenter.x;
    const trailDirection: -1 | 1 =
      Math.abs(movementX) > 0.05
        ? movementX > 0
          ? -1
          : 1
        : state.trailDirection;
    const target = {
      x: playerCenter.x + trailDirection * KEY_FOLLOW_DISTANCE,
      y: playerCenter.y - KEY_FOLLOW_HEIGHT + Math.sin(age * 5) * 1.5,
    };
    const damping = Math.exp(-KEY_FOLLOW_DAMPING * step);
    const velocity = {
      x:
        (state.keyVelocity.x +
          (target.x - state.keyPosition.x) * KEY_FOLLOW_SPRING * step) *
        damping,
      y:
        (state.keyVelocity.y +
          (target.y - state.keyPosition.y) * KEY_FOLLOW_SPRING * step) *
        damping,
    };

    return {
      state: {
        ...state,
        phaseElapsed: state.phaseElapsed + step,
        age,
        keyPosition: {
          x: state.keyPosition.x + velocity.x * step,
          y: state.keyPosition.y + velocity.y * step,
        },
        keyVelocity: velocity,
        previousPlayerCenter: playerCenter,
        trailDirection,
      },
      events: [],
    };
  }

  if (state.phase === "unlocking") {
    const phaseElapsed = state.phaseElapsed + step;
    const progress = Math.min(phaseElapsed / KEY_FLIGHT_SECONDS, 1);
    const eased = easeInOutCubic(progress);
    const lockCenter = center(definition.door);
    const keyPosition = {
      x: mix(state.flightStart.x, lockCenter.x, eased),
      y:
        mix(state.flightStart.y, lockCenter.y, eased) -
        Math.sin(progress * Math.PI) * 12,
    };
    if (progress < 1) {
      return {
        state: {
          ...state,
          phaseElapsed,
          age,
          keyPosition,
          previousPlayerCenter: playerCenter,
        },
        events: [],
      };
    }

    return {
      state: {
        ...state,
        phase: "opening",
        phaseElapsed: 0,
        age,
        keyPosition: lockCenter,
        previousPlayerCenter: playerCenter,
      },
      events: ["keyInserted"],
    };
  }

  if (state.phase === "opening") {
    const phaseElapsed = state.phaseElapsed + step;
    const doorOpenProgress = Math.min(phaseElapsed / DOOR_OPEN_SECONDS, 1);
    if (doorOpenProgress < 1) {
      return {
        state: {
          ...state,
          phaseElapsed,
          age,
          doorOpenProgress,
          previousPlayerCenter: playerCenter,
        },
        events: [],
      };
    }

    return {
      state: {
        ...state,
        phase: "open",
        phaseElapsed: DOOR_OPEN_SECONDS,
        age,
        doorOpenProgress: 1,
        previousPlayerCenter: playerCenter,
      },
      events: ["doorOpened"],
    };
  }

  return {
    state: { ...state, age, previousPlayerCenter: playerCenter },
    events: [],
  };
}

export function keyDoorSolid(
  state: KeyDoorState,
  definition: KeyDoorData,
): Rect | undefined {
  if (
    state.phase === "open" ||
    (state.phase === "opening" &&
      state.doorOpenProgress >= DOOR_SOLID_RELEASE_PROGRESS)
  ) {
    return undefined;
  }
  return definition.door;
}

export function respawnKeyDoor(
  state: KeyDoorState,
  definition: KeyDoorData,
): KeyDoorState {
  if (state.phase !== "following" && state.phase !== "unlocking") {
    return state;
  }

  return createKeyDoorState(definition);
}
