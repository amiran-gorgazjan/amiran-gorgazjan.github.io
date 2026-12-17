import type Phaser from "phaser";

import { PLAYER_SPRITE_KEY } from "@/game/levels";
import {
  PLAYER_ANIMATION_FRAMES,
  PLAYER_ANIMATION_KEYS,
  PLAYER_SPRITE_ANCHOR_X,
  PLAYER_SPRITE_ANCHOR_Y,
  PLAYER_SPRITE_FRAME_HEIGHT,
  PLAYER_SPRITE_FRAME_WIDTH,
  type PlayerAnimationKey,
} from "@/player/playerSprites.generated";
import type { PlayerAnimationSelection } from "@/player/playerAnimation";

const ANIMATION_KEY_PREFIX = "player-";

/**
 * The sprite origin is the frame pixel that lines up with the bottom-centre of
 * the hitbox, so poses can spill outside the collision box in every direction
 * while the feet stay planted.
 */
export const PLAYER_SPRITE_ORIGIN_X = PLAYER_SPRITE_ANCHOR_X / PLAYER_SPRITE_FRAME_WIDTH;
export const PLAYER_SPRITE_ORIGIN_Y =
  PLAYER_SPRITE_ANCHOR_Y / PLAYER_SPRITE_FRAME_HEIGHT;

function phaserAnimationKey(key: PlayerAnimationKey): string {
  return `${ANIMATION_KEY_PREFIX}${key}`;
}

export function registerPlayerAnimations(
  anims: Phaser.Animations.AnimationManager,
): void {
  for (const key of PLAYER_ANIMATION_KEYS) {
    const phaserKey = phaserAnimationKey(key);
    if (anims.exists(phaserKey)) {
      continue;
    }
    const frames = PLAYER_ANIMATION_FRAMES[key];
    anims.create({
      key: phaserKey,
      frames: anims.generateFrameNumbers(PLAYER_SPRITE_KEY, {
        start: frames.firstFrame,
        end: frames.firstFrame + frames.frameCount - 1,
      }),
      frameRate: frames.frameRate,
      repeat: frames.repeat,
    });
  }
}

export interface PlayerSpriteView {
  readonly sprite: Phaser.GameObjects.Sprite;
  /**
   * Animation currently running, or null while a single frame is pinned.
   * Tracked here because pinning a frame leaves Phaser's `currentAnim` stale.
   */
  playing: PlayerAnimationKey | null;
  /** Sheet frame currently pinned, or null while an animation is running. */
  pinnedFrame: number | null;
}

export function createPlayerSpriteView(scene: Phaser.Scene): PlayerSpriteView {
  registerPlayerAnimations(scene.anims);
  return {
    sprite: scene.add
      .sprite(0, 0, PLAYER_SPRITE_KEY, 0)
      .setOrigin(PLAYER_SPRITE_ORIGIN_X, PLAYER_SPRITE_ORIGIN_Y),
    playing: null,
    pinnedFrame: null,
  };
}

/**
 * Applies a selection to the sprite. Held frames stop the animation and pin a
 * single frame, which is how airborne and clinging poses track velocity
 * instead of a timer. Animations that only play once are left holding their
 * final frame rather than restarting.
 *
 * The sprite origin is the hitbox floor, so feet stay planted while poses
 * spill. Downward dashes flip about the hitbox centre instead, which is the
 * reuse that turns the up / diagonal rows into down / down-diagonal.
 */
export function applyPlayerAnimation(
  view: PlayerSpriteView,
  selection: PlayerAnimationSelection,
  hitboxHeight: number,
): void {
  const { sprite } = view;
  const frames = PLAYER_ANIMATION_FRAMES[selection.key];
  sprite.setFlipX(selection.flipX);
  sprite.setFlipY(selection.flipY);
  if (selection.flipY) {
    sprite.setOrigin(
      PLAYER_SPRITE_ORIGIN_X,
      (PLAYER_SPRITE_ANCHOR_Y - hitboxHeight / 2) / PLAYER_SPRITE_FRAME_HEIGHT,
    );
    sprite.setPosition(0, 0);
  } else {
    sprite.setOrigin(PLAYER_SPRITE_ORIGIN_X, PLAYER_SPRITE_ORIGIN_Y);
    sprite.setPosition(0, hitboxHeight / 2);
  }

  if (selection.heldFrame !== null) {
    if (view.playing !== null) {
      sprite.anims.stop();
      view.playing = null;
    }
    const frameIndex =
      frames.firstFrame +
      Math.min(Math.max(0, selection.heldFrame), frames.frameCount - 1);
    if (view.pinnedFrame !== frameIndex) {
      view.pinnedFrame = frameIndex;
      sprite.setTexture(PLAYER_SPRITE_KEY, frameIndex);
    }
    return;
  }

  view.pinnedFrame = null;
  sprite.anims.timeScale = selection.timeScale;
  const restart = view.playing !== selection.key;
  if (restart || (frames.repeat === -1 && !sprite.anims.isPlaying)) {
    sprite.play(phaserAnimationKey(selection.key), !restart);
    view.playing = selection.key;
  }
}
