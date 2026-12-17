export const SFX_IDS = [
  "jump",
  "wallJump",
  "climbJump",
  "dash",
  "land",
  "climbGrab",
  "wallBoost",
  "staminaDepleted",
  "death",
  "checkpoint",
  "levelComplete",
  "win",
  "menuNavigate",
  "menuConfirm",
  "run",
  "climb",
  "iceGlide",
  "wallSlide",
  "airWind",
  "crumble",
  "crumbleRumble",
  "crumbleReturn",
  "keyCollect",
  "keyUnlock",
  "doorOpen",
  "spring",
  "superSpring",
] as const;

export type SfxId = (typeof SFX_IDS)[number];

export const MUSIC_IDS = ["mystery1"] as const;

export type MusicId = (typeof MUSIC_IDS)[number];

/**
 * Deep seam for one-shot / looping SFX. Callers only know named SFX ids;
 * asset paths, volume, and Phaser stay behind the adapter.
 */
export interface SoundPlayer {
  /** Fire a one-shot (or round-robin) SFX. */
  play(id: SfxId): void;
  /**
   * Begin a looping SFX if it is not already playing.
   * Optional `volume` overrides the catalog default for the initial play.
   */
  start(id: SfxId, volume?: number): void;
  /** Stop a looping SFX started via {@link start}. */
  stop(id: SfxId): void;
  /**
   * Update volume of an active loop (0–1). No-op if that id is not playing.
   * Used for speed-scaled loops such as wall-slide and air-wind.
   */
  setVolume(id: SfxId, volume: number): void;
}

/**
 * Deep seam for background music. Distinct from {@link SoundPlayer}: music is
 * long-form, typically one track at a time, and play is idempotent so level
 * transitions can re-request the same theme without restarting it.
 */
export interface MusicPlayer {
  /**
   * Start looping the given track. No-ops if it is already playing.
   * Stops the previous track when switching to a different id.
   */
  play(id: MusicId): void;
  /** Stop the current track, if any. */
  stop(): void;
  /** Currently playing track, or null when silent. */
  readonly current: MusicId | null;
}
