export {
  allSfxAssets,
  allSfxDefinitions,
  SFX_CATALOG,
  sfxDefinition,
  type SfxAsset,
  type SfxDefinition,
} from "./catalog";
export {
  allMusicAssets,
  allMusicDefinitions,
  MUSIC_CATALOG,
  musicDefinition,
  type MusicAsset,
  type MusicDefinition,
} from "./musicCatalog";
export {
  AIR_WIND_FADE_IN_SECONDS,
  ICE_GLIDE_VOLUME_SPEEDS,
  WALL_SLIDE_VOLUME_SPEEDS,
  airWindFadeVolume,
  catalogVolumeAtIntensity,
  iceGlideVolume,
  intensityFromSpeed,
  wallSlideVolume,
} from "./loopVolume";
export {
  applySoundCue,
  sfxIdForPlayerEvent,
  soundCueForPlayerEvent,
  type SoundCue,
} from "./mapPlayerEvents";
export {
  createPhaserSoundPlayer,
  createRecordingSoundPlayer,
  createSilentSoundPlayer,
  preloadSfx,
  type PhaserAudioLoader,
  type PhaserSoundInstance,
  type PhaserSoundManager,
  type RecordingSoundPlayer,
} from "./phaserSoundPlayer";
export {
  createPhaserMusicPlayer,
  createRecordingMusicPlayer,
  createSilentMusicPlayer,
  preloadMusic,
  type PhaserMusicManager,
  type RecordingMusicPlayer,
} from "./phaserMusicPlayer";
export { preloadAudio } from "./preloadAudio";
export {
  createSpeedLoopSyncState,
  syncSpeedLoopVolumes,
  type SpeedLoopMotion,
  type SpeedLoopSyncState,
  type SyncSpeedLoopOptions,
} from "./syncSpeedLoops";
export {
  MUSIC_IDS,
  SFX_IDS,
  type MusicId,
  type MusicPlayer,
  type SfxId,
  type SoundPlayer,
} from "./types";
