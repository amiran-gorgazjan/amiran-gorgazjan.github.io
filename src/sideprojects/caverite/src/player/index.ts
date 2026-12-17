export {
  createPlayerInput,
  type PlayerControlState,
} from "./input";
export {
  createTailState,
  DEFAULT_TAIL_CONFIG,
  isTailHookedOnBody,
  resetTailState,
  TAIL_COLLISION_RADIUS,
  TAIL_CROUCH_ANCHOR,
  TAIL_CROUCH_BODY,
  TAIL_MAX_SPEED,
  TAIL_STANDING_ANCHOR,
  TAIL_STANDING_BODY,
  tailAnchorForStance,
  tailAnchorSolids,
  tailBodyCollidersForStance,
  updateTailState,
  type TailAabb,
  type TailAnchor,
  type TailCircle,
  type TailConfig,
  type TailInput,
  type TailPoint,
  type TailState,
} from "./tail";
export {
  PLAYER_EVENTS,
  type PlayerEvent,
} from "./events";
export {
  advancePlayerAnimationState,
  createPlayerAnimationState,
  PLAYER_HURT_DURATION,
  selectPlayerAnimation,
  triggerPlayerHurt,
  type PlayerAnimationSelection,
  type PlayerAnimationState,
} from "./playerAnimation";
export {
  PLAYER_ANIMATION_FRAMES,
  PLAYER_ANIMATION_KEYS,
  type PlayerAnimationKey,
} from "./playerSprites.generated";
export {
  checkStamina,
  createPlayerState,
  DEFAULT_PLAYER_CONFIG,
  isFreeFalling,
  isTerminalFalling,
  isTired,
  probeGround,
  probeWall,
  snapBoundsToWall,
  updatePlayer,
  updatePlayerFly,
  type FacingDirection,
  type HorizontalDirection,
  type PlayerConfig,
  type PlayerInput,
  type PlayerState,
  type PlayerUpdateResult,
} from "./player";
