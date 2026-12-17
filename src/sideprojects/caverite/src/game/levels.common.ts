import { CHAPTER_ONE_TITLES } from "@/game/chapterOne";
import { parseLevelMapUrl } from "@/editor/mapUrl";
import type { MusicId } from "@/audio";

export const DEFAULT_LEVEL_MUSIC_ID: MusicId = "mystery1";

export interface LevelDefinition<Id extends number = number> {
  readonly id: Id;
  readonly chapter: number;
  readonly label: string;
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
  const ref = parseLevelMapUrl(mapUrl);
  if (!ref) throw new Error(`Invalid level path: ${mapUrl}`);
  const { chapterNumber: chapter, levelNumber: number } = ref;
  const name = chapter === 1 ? CHAPTER_ONE_TITLES[number - 1] : undefined;
  const label = name ? `${String(number).padStart(2, "0")}   ${name}` : `Level ${number}`;
  return {
    id, chapter, label, title: name ? `Chapter ${chapter}  /  ${label}` : title,
    mapKey: mapUrl, mapUrl, musicId,
  };
}
