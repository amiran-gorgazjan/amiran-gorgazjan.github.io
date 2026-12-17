import type { MusicId } from "@/audio";

export const DEFAULT_LEVEL_MUSIC_ID: MusicId = "mystery1";

export interface LevelDefinition<Id extends number = number> {
  readonly id: Id;
  readonly title: string;
  readonly mapKey: string;
  readonly mapUrl: string;
  /** Background track from the music catalog. */
  readonly musicId: MusicId;
}

export function level<Id extends number>(
  id: Id,
  title: string,
  mapUrl: string,
  musicId: MusicId = DEFAULT_LEVEL_MUSIC_ID,
): LevelDefinition<Id> {
  return { id, title, mapKey: mapUrl, mapUrl, musicId };
}
