import { sfxDefinition } from "@/audio/catalog";
import type { SfxId } from "@/audio/types";

/**
 * Reference speeds (px/s) for mapping motion onto loop volume.
 * Tuned against {@link DEFAULT_PLAYER_CONFIG} so quiet motion stays soft and
 * dashes / fast falls reach catalog max.
 */
export const WALL_SLIDE_VOLUME_SPEEDS = {
  min: 40,
  max: 160,
} as const;

export const ICE_GLIDE_VOLUME_SPEEDS = {
  min: 15,
  max: 135,
} as const;

/** Seconds for air-wind to ramp from silence to catalog volume after start. */
export const AIR_WIND_FADE_IN_SECONDS = 0.5;

/** Linear 0–1 intensity between soft and loud speed thresholds. */
export function intensityFromSpeed(
  speed: number,
  minSpeed: number,
  maxSpeed: number,
): number {
  if (speed <= minSpeed) {
    return 0;
  }
  if (speed >= maxSpeed || maxSpeed <= minSpeed) {
    return 1;
  }
  return (speed - minSpeed) / (maxSpeed - minSpeed);
}

/** Catalog max volume scaled by a 0–1 intensity. */
export function catalogVolumeAtIntensity(
  id: SfxId,
  intensity: number,
): number {
  const clamped = Math.min(1, Math.max(0, intensity));
  return sfxDefinition(id).volume * clamped;
}

/** Wall-slide loop volume from downward slide speed. */
export function wallSlideVolume(slideSpeed: number): number {
  return catalogVolumeAtIntensity(
    "wallSlide",
    intensityFromSpeed(
      slideSpeed,
      WALL_SLIDE_VOLUME_SPEEDS.min,
      WALL_SLIDE_VOLUME_SPEEDS.max,
    ),
  );
}

/** Ice-glide loop volume from horizontal momentum. */
export function iceGlideVolume(glideSpeed: number): number {
  return catalogVolumeAtIntensity(
    "iceGlide",
    intensityFromSpeed(
      glideSpeed,
      ICE_GLIDE_VOLUME_SPEEDS.min,
      ICE_GLIDE_VOLUME_SPEEDS.max,
    ),
  );
}

/** Air-wind loop volume from fade-in elapsed time (0 → catalog over fade). */
export function airWindFadeVolume(elapsedSeconds: number): number {
  return catalogVolumeAtIntensity(
    "airWind",
    elapsedSeconds / AIR_WIND_FADE_IN_SECONDS,
  );
}
