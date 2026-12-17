import Phaser from "phaser";

import { preloadAudio } from "@/audio";
import {
  resolvePendingEditorLevelId,
  takePendingEditorLevel,
} from "@/editor";
import {
  EDITOR_TILES_KEY,
  GOLDEN_KEY_TEXTURE_KEY,
  GOLDEN_KEY_TEXTURE_URL,
  LEVEL_IDS,
  LEVELS,
  LOCKED_DOOR_TEXTURE_KEY,
  LOCKED_DOOR_TEXTURE_URL,
  PLAYER_SPRITE_KEY,
  PLAYER_SPRITE_URL,
  TILESET_KEY,
  TILESET_URL,
  levelIdForMapUrl,
} from "@/game/levels";
import {
  PLAYER_SPRITE_FRAME_HEIGHT,
  PLAYER_SPRITE_FRAME_WIDTH,
} from "@/player/playerSprites.generated";
import { GameScene } from "@/scenes/GameScene";
import { MenuScene } from "@/scenes/MenuScene";
import {
  EVENING_PARALLAX_TEXTURE_KEY,
  EVENING_PARALLAX_TEXTURE_URL,
} from "@/scenes/eveningParallax";

export class BootScene extends Phaser.Scene {
  public static readonly KEY = "BootScene";

  public constructor() {
    super(BootScene.KEY);
  }

  public preload(): void {
    // Map and audio catalogs already include a leading slash.
    this.load.baseURL = import.meta.env.BASE_URL.replace(/\/$/, "");
    for (const levelId of LEVEL_IDS) {
      const level = LEVELS[levelId];
      this.load.tilemapTiledJSON(level.mapKey, level.mapUrl);
    }
    this.load.image(TILESET_KEY, TILESET_URL);
    this.load.spritesheet(EDITOR_TILES_KEY, TILESET_URL, {
      frameWidth: 16,
      frameHeight: 16,
    });
    this.load.image(GOLDEN_KEY_TEXTURE_KEY, GOLDEN_KEY_TEXTURE_URL);
    this.load.image(LOCKED_DOOR_TEXTURE_KEY, LOCKED_DOOR_TEXTURE_URL);
    this.load.image(EVENING_PARALLAX_TEXTURE_KEY, EVENING_PARALLAX_TEXTURE_URL);
    this.load.spritesheet(PLAYER_SPRITE_KEY, PLAYER_SPRITE_URL, {
      frameWidth: PLAYER_SPRITE_FRAME_WIDTH,
      frameHeight: PLAYER_SPRITE_FRAME_HEIGHT,
    });
    preloadAudio(this.load);
  }

  public create(): void {
    const pendingLevelId = resolvePendingEditorLevelId(takePendingEditorLevel(), {
      newestId: LEVEL_IDS[LEVEL_IDS.length - 1],
      idForMapUrl: levelIdForMapUrl,
    });
    if (pendingLevelId !== undefined) {
      this.scene.start(GameScene.KEY, {
        levelId: pendingLevelId,
        startInEditor: true,
      });
      return;
    }
    this.scene.start(MenuScene.KEY);
  }
}
