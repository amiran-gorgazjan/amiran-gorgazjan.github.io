import { describe, expect, it } from "vitest";

import {
  createKeyDoorState,
  keyDoorSolid,
  respawnKeyDoor,
  updateKeyDoor,
  type KeyDoorState,
} from "@/game/keyDoor";
import type { KeyDoorData, Rect } from "@/levels";

const DEFINITION: KeyDoorData = {
  key: { x: 24, y: 24 },
  door: { x: 96, y: 0, width: 16, height: 48 },
};
const PLAYER_AT_KEY: Rect = { x: 18, y: 16, width: 16, height: 22 };
const PLAYER_AT_DOOR: Rect = { x: 82, y: 16, width: 16, height: 22 };

function advance(
  state: KeyDoorState,
  seconds: number,
  player: Rect,
): KeyDoorState {
  let next = state;
  for (let elapsed = 0; elapsed < seconds; elapsed += 0.05) {
    next = updateKeyDoor(next, DEFINITION, 0.05, player).state;
  }
  return next;
}

describe("key door", () => {
  it("collects the key, which trails the moving player", () => {
    const collected = updateKeyDoor(
      createKeyDoorState(DEFINITION),
      DEFINITION,
      0.016,
      PLAYER_AT_KEY,
    );

    expect(collected.events).toEqual(["keyCollected"]);
    expect(collected.state.phase).toBe("following");

    const moved = advance(
      collected.state,
      0.5,
      { x: 50, y: 24, width: 16, height: 22 },
    );
    expect(moved.keyPosition.x).toBeLessThan(56);
    expect(moved.keyPosition.y).toBeLessThan(32);
  });

  it("flies into a nearby lock, opens it, and removes its collision", () => {
    const following = updateKeyDoor(
      createKeyDoorState(DEFINITION),
      DEFINITION,
      0.016,
      PLAYER_AT_KEY,
    ).state;
    const unlocking = updateKeyDoor(
      following,
      DEFINITION,
      0.016,
      PLAYER_AT_DOOR,
    ).state;
    expect(unlocking.phase).toBe("unlocking");
    expect(keyDoorSolid(unlocking, DEFINITION)).toEqual(DEFINITION.door);

    const opening = advance(unlocking, 0.5, PLAYER_AT_DOOR);
    expect(opening.phase).toBe("opening");
    expect(opening.keyPosition).toEqual({ x: 104, y: 24 });

    const open = advance(opening, 0.55, PLAYER_AT_DOOR);
    expect(open.phase).toBe("open");
    expect(open.doorOpenProgress).toBe(1);
    expect(keyDoorSolid(open, DEFINITION)).toBeUndefined();
  });

  it("returns a collected key to its original position after death", () => {
    const following = updateKeyDoor(
      createKeyDoorState(DEFINITION),
      DEFINITION,
      0.016,
      PLAYER_AT_KEY,
    ).state;
    const respawned = respawnKeyDoor(following, DEFINITION);

    expect(respawned.phase).toBe("idle");
    expect(respawned.keyPosition).toEqual(DEFINITION.key);
    expect(respawned.keyVelocity).toEqual({ x: 0, y: 0 });
  });

  it("returns a key flying toward the lock after death", () => {
    const following = updateKeyDoor(
      createKeyDoorState(DEFINITION),
      DEFINITION,
      0.016,
      PLAYER_AT_KEY,
    ).state;
    const unlocking = updateKeyDoor(
      following,
      DEFINITION,
      0.016,
      PLAYER_AT_DOOR,
    ).state;

    expect(respawnKeyDoor(unlocking, DEFINITION)).toEqual(
      createKeyDoorState(DEFINITION),
    );
  });
});
