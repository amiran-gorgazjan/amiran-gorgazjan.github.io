import { preloadMusic } from "@/audio/phaserMusicPlayer";
import {
  preloadSfx,
  type PhaserAudioLoader,
} from "@/audio/phaserSoundPlayer";

/** Preloads SFX and music in one BootScene call. */
export function preloadAudio(loader: PhaserAudioLoader): void {
  preloadSfx(loader);
  preloadMusic(loader);
}
