import { LEVEL_IDS, LEVELS } from "@/game/levels.generated";

export { LEVEL_IDS, LEVELS } from "@/game/levels.generated";
export { DEFAULT_LEVEL_MUSIC_ID } from "@/game/levels.common";
export type { LevelDefinition } from "@/game/levels.common";

export type LevelId = (typeof LEVEL_IDS)[number];

export const TILESET_KEY = "poc-ground";
export const TILESET_URL = "/assets/tilesets/poc-ground.png";
export const EDITOR_TILES_KEY = "poc-ground-editor";
export const GOLDEN_KEY_TEXTURE_KEY = "golden-key";
export const GOLDEN_KEY_TEXTURE_URL = "/assets/objects/golden-key.svg";
export const LOCKED_DOOR_TEXTURE_KEY = "locked-door";
export const LOCKED_DOOR_TEXTURE_URL = "/assets/objects/locked-door.svg";
export const PLAYER_SPRITE_KEY = "player";
export const PLAYER_SPRITE_URL = "/assets/characters/player.png";

export function isLevelId(value: unknown): value is LevelId {
  return (
    typeof value === "number" &&
    (LEVEL_IDS as readonly number[]).includes(value)
  );
}

export function levelIdForMapUrl(mapUrl: string): LevelId | undefined {
  for (const id of LEVEL_IDS) {
    if (LEVELS[id].mapUrl === mapUrl) {
      return id;
    }
  }
  return undefined;
}

export function nextLevelId(levelId: LevelId): LevelId | undefined {
  const index = LEVEL_IDS.indexOf(levelId);
  const next = LEVEL_IDS[index + 1];
  return index >= 0 && next !== undefined && LEVELS[next].chapter === LEVELS[levelId].chapter
    ? next
    : undefined;
}
