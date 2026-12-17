import type { PlayerEvent } from "@/player/events";
import type { SoundPlayer, SfxId } from "@/audio/types";

type OneShotPlayerEvent = Exclude<
  PlayerEvent,
  | "iceGlideStart"
  | "iceGlideStop"
  | "wallSlideStart"
  | "wallSlideStop"
  | "airWindStart"
  | "airWindStop"
>;

const PLAYER_EVENT_TO_SFX: Readonly<Record<OneShotPlayerEvent, SfxId>> = {
  jump: "jump",
  wallJump: "wallJump",
  climbJump: "climbJump",
  dash: "dash",
  land: "land",
  climbGrab: "climbGrab",
  wallBoost: "wallBoost",
  staminaDepleted: "staminaDepleted",
  run: "run",
  climb: "climb",
};

export type SoundCue =
  | { readonly action: "play"; readonly id: SfxId }
  | { readonly action: "start"; readonly id: SfxId }
  | { readonly action: "stop"; readonly id: SfxId };

/** Maps domain player events onto play / start / stop cues. */
export function soundCueForPlayerEvent(event: PlayerEvent): SoundCue {
  if (event === "iceGlideStart") {
    return { action: "start", id: "iceGlide" };
  }
  if (event === "iceGlideStop") {
    return { action: "stop", id: "iceGlide" };
  }
  if (event === "wallSlideStart") {
    return { action: "start", id: "wallSlide" };
  }
  if (event === "wallSlideStop") {
    return { action: "stop", id: "wallSlide" };
  }
  if (event === "airWindStart") {
    return { action: "start", id: "airWind" };
  }
  if (event === "airWindStop") {
    return { action: "stop", id: "airWind" };
  }
  return { action: "play", id: PLAYER_EVENT_TO_SFX[event] };
}

/** Applies a cue to any {@link SoundPlayer} adapter. */
export function applySoundCue(player: SoundPlayer, cue: SoundCue): void {
  switch (cue.action) {
    case "play":
      player.play(cue.id);
      return;
    case "start":
      // Speed-scaled loops begin silent; GameScene sets volume each frame.
      player.start(cue.id, 0);
      return;
    case "stop":
      player.stop(cue.id);
  }
}

/** Convenience for callers that only need the catalogued SFX id. */
export function sfxIdForPlayerEvent(event: PlayerEvent): SfxId {
  return soundCueForPlayerEvent(event).id;
}
