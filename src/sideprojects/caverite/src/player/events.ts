export const PLAYER_EVENTS = [
  "jump",
  "wallJump",
  "climbJump",
  "dash",
  "land",
  "climbGrab",
  "wallBoost",
  "staminaDepleted",
  "run",
  "climb",
  "iceGlideStart",
  "iceGlideStop",
  "wallSlideStart",
  "wallSlideStop",
  "airWindStart",
  "airWindStop",
] as const;

export type PlayerEvent = (typeof PLAYER_EVENTS)[number];
