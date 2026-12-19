import { DEFAULT_PLAYER_CONFIG, type PlayerConfig } from "@/player";

export const GAME_PLAYER_CONFIG: Readonly<PlayerConfig> = {
  ...DEFAULT_PLAYER_CONFIG,
  jumpSpeed: 200,
};

export const RESPAWN_CONTROL_LOCK_SECONDS = 0.6;
