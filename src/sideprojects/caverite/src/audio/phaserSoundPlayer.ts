import {
  allSfxAssets,
  sfxDefinition,
} from "@/audio/catalog";
import type { SoundPlayer, SfxId } from "@/audio/types";

export interface PhaserAudioLoader {
  audio(key: string, url: string): unknown;
}

/**
 * Minimal surface of a Phaser sound instance used for looping SFX that need
 * start / stop / volume updates across frames.
 */
export interface PhaserSoundInstance {
  play(config?: { volume?: number; loop?: boolean }): boolean;
  stop(): void;
  setVolume(volume: number): unknown;
}

/**
 * Phaser's SoundManager.play(key) always adds a fresh instance (and looping
 * sounds never COMPLETE-destroy), so loops must use {@link PhaserSoundManager.add}
 * and keep a stable reference for volume updates.
 */
export interface PhaserSoundManager {
  play(key: string, config?: { volume?: number; loop?: boolean }): boolean;
  add(key: string, config?: { volume?: number; loop?: boolean }): unknown;
  stopByKey(key: string): void;
}

/**
 * Loads every catalogued SFX into Phaser's cache. Call from BootScene.preload.
 */
export function preloadSfx(loader: PhaserAudioLoader): void {
  for (const asset of allSfxAssets()) {
    loader.audio(asset.key, asset.url);
  }
}

/**
 * Phaser adapter for {@link SoundPlayer}. Safe to call before unlock;
 * Phaser queues/no-ops until the browser audio context is ready.
 * Multi-asset SFX (e.g. run steps) round-robin through their variants.
 * Looping SFX use {@link SoundPlayer.start}/{@link SoundPlayer.stop}.
 */
export function createPhaserSoundPlayer(
  sound: PhaserSoundManager,
): SoundPlayer {
  const nextVariantIndex = new Map<SfxId, number>();
  /** Stable Phaser instances for loops — reused across start/stop cycles. */
  const loopInstances = new Map<SfxId, PhaserSoundInstance>();
  const activeLoops = new Set<SfxId>();

  return {
    play(id: SfxId): void {
      const definition = sfxDefinition(id);
      const { assets, volume } = definition;
      const index = (nextVariantIndex.get(id) ?? 0) % assets.length;
      nextVariantIndex.set(id, index + 1);
      const asset = assets[index]!;
      sound.play(asset.key, { volume });
    },
    start(id: SfxId, volume?: number): void {
      if (activeLoops.has(id)) {
        return;
      }
      const definition = sfxDefinition(id);
      const asset = definition.assets[0]!;
      const initialVolume = volume ?? definition.volume;
      const instance = ensureLoopInstance(sound, loopInstances, id, asset.key);
      if (instance === null) {
        return;
      }
      instance.play({
        volume: initialVolume,
        loop: true,
      });
      activeLoops.add(id);
    },
    stop(id: SfxId): void {
      if (!activeLoops.has(id)) {
        return;
      }
      const instance = loopInstances.get(id);
      instance?.stop();
      activeLoops.delete(id);
    },
    setVolume(id: SfxId, volume: number): void {
      if (!activeLoops.has(id)) {
        return;
      }
      const instance = loopInstances.get(id);
      instance?.setVolume(Math.min(1, Math.max(0, volume)));
    },
  };
}

function ensureLoopInstance(
  sound: PhaserSoundManager,
  loopInstances: Map<SfxId, PhaserSoundInstance>,
  id: SfxId,
  key: string,
): PhaserSoundInstance | null {
  const existing = loopInstances.get(id);
  if (existing !== undefined) {
    return existing;
  }
  const added = sound.add(key);
  if (!isSoundInstance(added)) {
    return null;
  }
  loopInstances.set(id, added);
  return added;
}

function isSoundInstance(value: unknown): value is PhaserSoundInstance {
  return (
    typeof value === "object" &&
    value !== null &&
    typeof (value as PhaserSoundInstance).play === "function" &&
    typeof (value as PhaserSoundInstance).stop === "function" &&
    typeof (value as PhaserSoundInstance).setVolume === "function"
  );
}

/** No-op adapter for tests and muted mode. */
export function createSilentSoundPlayer(): SoundPlayer {
  return {
    play(): void {
      // Intentionally empty.
    },
    start(): void {
      // Intentionally empty.
    },
    stop(): void {
      // Intentionally empty.
    },
    setVolume(): void {
      // Intentionally empty.
    },
  };
}

export interface RecordingSoundPlayer extends SoundPlayer {
  readonly played: readonly SfxId[];
  readonly started: readonly SfxId[];
  readonly stopped: readonly SfxId[];
  readonly volumes: Readonly<Partial<Record<SfxId, number>>>;
  clear(): void;
}

/** Test double that records play / start / stop / setVolume calls. */
export function createRecordingSoundPlayer(): RecordingSoundPlayer {
  const played: SfxId[] = [];
  const started: SfxId[] = [];
  const stopped: SfxId[] = [];
  const volumes: Partial<Record<SfxId, number>> = {};
  return {
    get played() {
      return played;
    },
    get started() {
      return started;
    },
    get stopped() {
      return stopped;
    },
    get volumes() {
      return volumes;
    },
    play(id: SfxId): void {
      played.push(id);
    },
    start(id: SfxId): void {
      started.push(id);
    },
    stop(id: SfxId): void {
      stopped.push(id);
      delete volumes[id];
    },
    setVolume(id: SfxId, volume: number): void {
      volumes[id] = volume;
    },
    clear(): void {
      played.length = 0;
      started.length = 0;
      stopped.length = 0;
      for (const key of Object.keys(volumes) as SfxId[]) {
        delete volumes[key];
      }
    },
  };
}
