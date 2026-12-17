import { MUSIC_IDS, type MusicId } from "@/audio/types";

export interface MusicAsset {
  /** Phaser cache key — stable even if the file is swapped. */
  readonly key: string;
  readonly url: string;
}

export interface MusicDefinition {
  readonly id: MusicId;
  readonly volume: number;
  readonly asset: MusicAsset;
}

/**
 * Single registry of background tracks. Swap the file at `url` (or change
 * `url` here) without touching call sites or level definitions.
 */
export const MUSIC_CATALOG: Readonly<Record<MusicId, MusicDefinition>> = {
  mystery1: {
    id: "mystery1",
    volume: 0.35,
    asset: {
      key: "music-mystery1",
      // Filename keeps the existing asset spelling.
      url: "/assets/music/mysery1.wav",
    },
  },
};

export function musicDefinition(id: MusicId): MusicDefinition {
  return MUSIC_CATALOG[id];
}

export function allMusicDefinitions(): readonly MusicDefinition[] {
  return MUSIC_IDS.map((id) => MUSIC_CATALOG[id]);
}

/** Flat list of every music asset that must be preloaded. */
export function allMusicAssets(): readonly MusicAsset[] {
  return allMusicDefinitions().map((definition) => definition.asset);
}
