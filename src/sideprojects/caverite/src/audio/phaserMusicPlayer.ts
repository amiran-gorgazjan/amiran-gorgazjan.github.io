import {
  allMusicAssets,
  allMusicDefinitions,
  musicDefinition,
} from "@/audio/musicCatalog";
import type { MusicId, MusicPlayer } from "@/audio/types";
import type { PhaserAudioLoader } from "@/audio/phaserSoundPlayer";

export interface PhaserMusicManager {
  play(key: string, config?: { volume?: number; loop?: boolean }): unknown;
  stopByKey(key: string): void;
  isPlaying(key: string): boolean;
}

/**
 * Loads every catalogued music track into Phaser's cache.
 * Call from BootScene.preload (or via {@link preloadAudio}).
 */
export function preloadMusic(loader: PhaserAudioLoader): void {
  for (const asset of allMusicAssets()) {
    loader.audio(asset.key, asset.url);
  }
}

/**
 * Phaser adapter for {@link MusicPlayer}. Uses the game-level sound manager so
 * tracks survive scene restarts (e.g. level-to-level with the same theme).
 */
export function createPhaserMusicPlayer(
  sound: PhaserMusicManager,
): MusicPlayer {
  let current: MusicId | null = findPlayingMusicId(sound);

  return {
    get current() {
      return current;
    },
    play(id: MusicId): void {
      if (current === id && isPlaying(sound, id)) {
        return;
      }
      if (current !== null) {
        sound.stopByKey(musicDefinition(current).asset.key);
      }
      const definition = musicDefinition(id);
      sound.play(definition.asset.key, {
        volume: definition.volume,
        loop: true,
      });
      current = id;
    },
    stop(): void {
      if (current === null) {
        return;
      }
      sound.stopByKey(musicDefinition(current).asset.key);
      current = null;
    },
  };
}

/** No-op adapter for tests and muted mode. */
export function createSilentMusicPlayer(): MusicPlayer {
  return {
    get current() {
      return null;
    },
    play(): void {
      // Intentionally empty.
    },
    stop(): void {
      // Intentionally empty.
    },
  };
}

export interface RecordingMusicPlayer extends MusicPlayer {
  readonly played: readonly MusicId[];
  readonly stopCount: number;
  clear(): void;
}

/** Test double that records play / stop calls. */
export function createRecordingMusicPlayer(): RecordingMusicPlayer {
  const played: MusicId[] = [];
  let current: MusicId | null = null;
  let stopCount = 0;

  return {
    get current() {
      return current;
    },
    get played() {
      return played;
    },
    get stopCount() {
      return stopCount;
    },
    play(id: MusicId): void {
      if (current === id) {
        return;
      }
      played.push(id);
      current = id;
    },
    stop(): void {
      if (current === null) {
        return;
      }
      stopCount += 1;
      current = null;
    },
    clear(): void {
      played.length = 0;
      stopCount = 0;
      current = null;
    },
  };
}

function isPlaying(sound: PhaserMusicManager, id: MusicId): boolean {
  return sound.isPlaying(musicDefinition(id).asset.key);
}

function findPlayingMusicId(sound: PhaserMusicManager): MusicId | null {
  for (const definition of allMusicDefinitions()) {
    if (isPlaying(sound, definition.id)) {
      return definition.id;
    }
  }
  return null;
}
