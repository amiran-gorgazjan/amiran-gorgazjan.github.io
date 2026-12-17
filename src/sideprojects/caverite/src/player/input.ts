import type { PlayerInput } from "./player";

export interface PlayerControlState {
  readonly moveLeftHeld: boolean;
  readonly moveRightHeld: boolean;
  readonly moveUpHeld: boolean;
  readonly moveDownHeld: boolean;
  readonly climbHeld: boolean;
  readonly dashPressed: boolean;
  readonly jumpPressed: boolean;
}

export function createPlayerInput(
  controls: Readonly<PlayerControlState>,
): PlayerInput {
  return {
    moveX: Number(controls.moveRightHeld) - Number(controls.moveLeftHeld),
    moveY: Number(controls.moveDownHeld) - Number(controls.moveUpHeld),
    climbHeld: controls.climbHeld,
    dashPressed: controls.dashPressed,
    jumpPressed: controls.jumpPressed,
  };
}
