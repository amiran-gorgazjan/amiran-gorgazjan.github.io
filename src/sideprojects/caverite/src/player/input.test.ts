import { describe, expect, it } from "vitest";

import { createPlayerInput, type PlayerControlState } from "@/player";

function controlState(
  overrides: Partial<PlayerControlState> = {},
): PlayerControlState {
  return {
    moveLeftHeld: false,
    moveRightHeld: false,
    moveUpHeld: false,
    moveDownHeld: false,
    climbHeld: false,
    dashPressed: false,
    jumpPressed: false,
    ...overrides,
  };
}

describe("gameplay controls", () => {
  it("creates two-axis movement input", () => {
    expect(
      createPlayerInput(
        controlState({
          moveLeftHeld: true,
          moveUpHeld: true,
        }),
      ),
    ).toMatchObject({ moveX: -1, moveY: -1 });

    expect(
      createPlayerInput(
        controlState({
          moveRightHeld: true,
          moveDownHeld: true,
        }),
      ),
    ).toMatchObject({ moveX: 1, moveY: 1 });
  });

  it("passes climb, dash, and jump actions through", () => {
    expect(
      createPlayerInput(
        controlState({
          climbHeld: true,
          dashPressed: true,
          jumpPressed: true,
        }),
      ),
    ).toMatchObject({
      climbHeld: true,
      dashPressed: true,
      jumpPressed: true,
    });
  });

  it("cancels opposing movement inputs", () => {
    expect(
      createPlayerInput(
        controlState({
          moveLeftHeld: true,
          moveRightHeld: true,
          moveUpHeld: true,
          moveDownHeld: true,
        }),
      ),
    ).toMatchObject({ moveX: 0, moveY: 0 });
  });
});
