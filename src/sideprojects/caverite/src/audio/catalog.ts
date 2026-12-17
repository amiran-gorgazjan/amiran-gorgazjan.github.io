import { SFX_IDS, type SfxId } from "@/audio/types";

export interface SfxAsset {
  /** Phaser cache key — stable even if the file is swapped. */
  readonly key: string;
  readonly url: string;
}

export interface SfxDefinition {
  readonly id: SfxId;
  readonly volume: number;
  /**
   * One or more interchangeable samples. When length > 1, the SoundPlayer
   * round-robins through them on each play.
   */
  readonly assets: readonly [SfxAsset, ...SfxAsset[]];
  /** When true, intended for {@link SoundPlayer.start}/{@link SoundPlayer.stop}. */
  readonly loop?: boolean;
}

function single(
  id: SfxId,
  key: string,
  url: string,
  volume: number,
  loop = false,
): SfxDefinition {
  return loop
    ? { id, volume, assets: [{ key, url }], loop: true }
    : { id, volume, assets: [{ key, url }] };
}

/**
 * Single registry of playable SFX. To replace a placeholder sample, swap the
 * file at `url` (or change `url` here) without touching call sites.
 */
export const SFX_CATALOG: Readonly<Record<SfxId, SfxDefinition>> = {
  jump: single("jump", "sfx-jump", "/assets/sfx/jump.wav", 0.45),
  wallJump: single(
    "wallJump",
    "sfx-wall-jump",
    "/assets/sfx/wall-jump.wav",
    0.45,
  ),
  climbJump: single(
    "climbJump",
    "sfx-climb-jump",
    "/assets/sfx/climb-jump.wav",
    0.45,
  ),
  dash: single("dash", "sfx-dash", "/assets/sfx/dash.wav", 0.4),
  land: single("land", "sfx-land", "/assets/sfx/land.wav", 0.35),
  climbGrab: single(
    "climbGrab",
    "sfx-climb-grab",
    "/assets/sfx/climb-grab.wav",
    0.35,
  ),
  wallBoost: single(
    "wallBoost",
    "sfx-wall-boost",
    "/assets/sfx/wall-boost.wav",
    0.4,
  ),
  staminaDepleted: single(
    "staminaDepleted",
    "sfx-stamina-depleted",
    "/assets/sfx/stamina-depleted.wav",
    0.4,
  ),
  death: single("death", "sfx-death", "/assets/sfx/death.wav", 0.5),
  checkpoint: single(
    "checkpoint",
    "sfx-checkpoint",
    "/assets/sfx/checkpoint.wav",
    0.45,
  ),
  levelComplete: single(
    "levelComplete",
    "sfx-level-complete",
    "/assets/sfx/level-complete.wav",
    0.5,
  ),
  win: single("win", "sfx-win", "/assets/sfx/win.wav", 0.55),
  menuNavigate: single(
    "menuNavigate",
    "sfx-menu-navigate",
    "/assets/sfx/menu-navigate.wav",
    0.3,
  ),
  menuConfirm: single(
    "menuConfirm",
    "sfx-menu-confirm",
    "/assets/sfx/menu-confirm.wav",
    0.35,
  ),
  run: {
    id: "run",
    volume: 0.28,
    assets: [
      { key: "sfx-run-1", url: "/assets/sfx/run/step-1.wav" },
      { key: "sfx-run-2", url: "/assets/sfx/run/step-2.wav" },
      { key: "sfx-run-3", url: "/assets/sfx/run/step-3.wav" },
      { key: "sfx-run-4", url: "/assets/sfx/run/step-4.wav" },
      { key: "sfx-run-5", url: "/assets/sfx/run/step-5.wav" },
    ],
  },
  climb: {
    id: "climb",
    volume: 0.26,
    assets: [
      { key: "sfx-climb-step-1", url: "/assets/sfx/climb/step-1.wav" },
      { key: "sfx-climb-step-2", url: "/assets/sfx/climb/step-2.wav" },
      { key: "sfx-climb-step-3", url: "/assets/sfx/climb/step-3.wav" },
      { key: "sfx-climb-step-4", url: "/assets/sfx/climb/step-4.wav" },
      { key: "sfx-climb-step-5", url: "/assets/sfx/climb/step-5.wav" },
    ],
  },
  iceGlide: single(
    "iceGlide",
    "sfx-ice-glide",
    "/assets/sfx/ice-glide.wav",
    0.26,
    true,
  ),
  wallSlide: single(
    "wallSlide",
    "sfx-wall-slide",
    "/assets/sfx/wall-slide.wav",
    0.28,
    true,
  ),
  airWind: single(
    "airWind",
    "sfx-air-wind",
    "/assets/sfx/air-wind.wav",
    0.45,
    true,
  ),
  crumble: single(
    "crumble",
    "sfx-crumble",
    "/assets/sfx/crumble.wav",
    0.42,
  ),
  crumbleRumble: single(
    "crumbleRumble",
    "sfx-crumble-rumble",
    "/assets/sfx/crumble-rumble.wav",
    0.3,
    true,
  ),
  crumbleReturn: single(
    "crumbleReturn",
    "sfx-crumble-return",
    "/assets/sfx/crumble-return.wav",
    0.34,
  ),
  keyCollect: single(
    "keyCollect",
    "sfx-key-collect",
    "/assets/sfx/key-collect.wav",
    0.42,
  ),
  keyUnlock: single(
    "keyUnlock",
    "sfx-key-unlock",
    "/assets/sfx/key-unlock.wav",
    0.48,
  ),
  doorOpen: single(
    "doorOpen",
    "sfx-door-open",
    "/assets/sfx/door-open.wav",
    0.44,
  ),
  // Placeholder samples reuse nearby SFX until spring recordings land.
  spring: single("spring", "sfx-spring", "/assets/sfx/jump.wav", 0.5),
  superSpring: single(
    "superSpring",
    "sfx-super-spring",
    "/assets/sfx/wall-boost.wav",
    0.55,
  ),
};

export function sfxDefinition(id: SfxId): SfxDefinition {
  return SFX_CATALOG[id];
}

export function allSfxDefinitions(): readonly SfxDefinition[] {
  return SFX_IDS.map((id) => SFX_CATALOG[id]);
}

/** Flat list of every asset that must be preloaded. */
export function allSfxAssets(): readonly SfxAsset[] {
  return allSfxDefinitions().flatMap((definition) => definition.assets);
}
