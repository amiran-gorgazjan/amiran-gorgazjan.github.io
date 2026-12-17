import {
  airWindFadeVolume,
  iceGlideVolume,
  wallSlideVolume,
} from "@/audio/loopVolume";
import { isTerminalFalling } from "@/player/player";
import type { SoundPlayer } from "@/audio/types";

export interface SpeedLoopMotion {
  readonly grounded: boolean;
  readonly iceGliding: boolean;
  readonly climbDirection: number;
  readonly wallSlideDirection: number;
  readonly dashTimeRemaining: number;
  readonly velocity: { readonly x: number; readonly y: number };
}

/** Mutable fade timers for speed-dependent loops. Owned by the scene. */
export interface SpeedLoopSyncState {
  airWindFadeElapsed: number;
}

export function createSpeedLoopSyncState(): SpeedLoopSyncState {
  return { airWindFadeElapsed: 0 };
}

export interface SyncSpeedLoopOptions {
  readonly dt: number;
  readonly maximumFallSpeed: number;
  readonly fade: SpeedLoopSyncState;
}

/**
 * Keeps speed-dependent loops in sync with motion. Call after applying start /
 * stop cues so newly started loops get the correct volume the same frame.
 *
 * Air-wind fades in over {@link airWindFadeVolume}'s duration while at
 * terminal free-fall; leaving terminal resets the fade so a later re-entry
 * starts from silence again. Stop cues cut the loop immediately.
 */
export function syncSpeedLoopVolumes(
  player: SoundPlayer,
  motion: SpeedLoopMotion,
  options: SyncSpeedLoopOptions,
): void {
  if (motion.iceGliding) {
    player.setVolume("iceGlide", iceGlideVolume(Math.abs(motion.velocity.x)));
  }

  if (motion.wallSlideDirection !== 0) {
    player.setVolume("wallSlide", wallSlideVolume(Math.abs(motion.velocity.y)));
  }

  if (isTerminalFalling(motion, options.maximumFallSpeed)) {
    options.fade.airWindFadeElapsed += options.dt;
    player.setVolume(
      "airWind",
      airWindFadeVolume(options.fade.airWindFadeElapsed),
    );
  } else {
    options.fade.airWindFadeElapsed = 0;
  }
}
