import Phaser from "phaser";

import { PLAYER_SPRITE_KEY } from "@/game/levels";
import type { TailState } from "@/player/tail";
import {
  PLAYER_COMPOSITE_ANCHOR_X,
  PLAYER_COMPOSITE_ANCHOR_Y,
  PLAYER_COMPOSITE_GEOMETRY,
  PLAYER_COMPOSITE_HEIGHT,
  PLAYER_COMPOSITE_PAD_LEFT,
  PLAYER_COMPOSITE_PAD_TOP,
  PLAYER_COMPOSITE_WIDTH,
  renderTailInto,
  TAIL_PALETTE,
} from "@/player/tailRender";
import {
  PLAYER_SPRITE_FRAME_HEIGHT,
  PLAYER_SPRITE_FRAME_WIDTH,
} from "@/player/playerSprites.generated";

/**
 * Single-player texture key. Multiplayer will need one canvas per remote
 * player; the view already isolates its frame buffer for that.
 */
export const PLAYER_COMPOSITE_TEXTURE_KEY = "player-composite";

/**
 * Sprite origin on the padded canvas: the same hitbox-floor anchor the raw
 * sprite uses, shifted by the padding so the feet stay planted.
 */
export const PLAYER_COMPOSITE_ORIGIN_X =
  PLAYER_COMPOSITE_ANCHOR_X / PLAYER_COMPOSITE_WIDTH;
export const PLAYER_COMPOSITE_ORIGIN_Y =
  PLAYER_COMPOSITE_ANCHOR_Y / PLAYER_COMPOSITE_HEIGHT;

/**
 * The rig's outline colour (`PALETTE.outline`). It appears nowhere else in a
 * baked frame — boots are a nearby but distinct tone — so stripping it yields
 * the exact outline-less body to composite under a single outline pass.
 */
const OUTLINE_R = 0x12;
const OUTLINE_G = 0x0d;
const OUTLINE_B = 0x1a;

interface SheetCache {
  readonly data: Uint8ClampedArray;
  readonly width: number;
  readonly height: number;
  readonly columns: number;
}

export interface PlayerCompositeView {
  readonly sprite: Phaser.GameObjects.Sprite;
  readonly textureKey: string;
  readonly frame: ImageData;
  sheetCache: SheetCache | null;
}

export function createPlayerCompositeView(scene: Phaser.Scene): PlayerCompositeView {
  const textureKey = PLAYER_COMPOSITE_TEXTURE_KEY;
  const existing = scene.textures.exists(textureKey)
    ? (scene.textures.get(textureKey) as Phaser.Textures.CanvasTexture)
    : null;
  // A stale canvas from an older padding size would silently reintroduce the
  // cutoff, so drop it instead of reusing it.
  if (
    existing !== null &&
    (existing.width !== PLAYER_COMPOSITE_WIDTH ||
      existing.height !== PLAYER_COMPOSITE_HEIGHT)
  ) {
    scene.textures.remove(textureKey);
  }
  const texture =
    (scene.textures.exists(textureKey)
      ? (scene.textures.get(textureKey) as Phaser.Textures.CanvasTexture)
      : null) ??
    scene.textures.createCanvas(
      textureKey,
      PLAYER_COMPOSITE_WIDTH,
      PLAYER_COMPOSITE_HEIGHT,
    );
  if (texture === null) {
    throw new Error(`Player composite canvas "${textureKey}" could not be created`);
  }
  texture.setFilter(Phaser.Textures.FilterMode.NEAREST);
  const frame = texture.getContext().createImageData(
    PLAYER_COMPOSITE_WIDTH,
    PLAYER_COMPOSITE_HEIGHT,
  );
  const sprite = scene.add
    .sprite(0, 0, textureKey)
    .setOrigin(PLAYER_COMPOSITE_ORIGIN_X, PLAYER_COMPOSITE_ORIGIN_Y);
  return { sprite, textureKey, frame, sheetCache: null };
}

export function destroyPlayerCompositeView(
  scene: Phaser.Scene,
  view: PlayerCompositeView,
): void {
  view.sprite.destroy();
  scene.textures.remove(view.textureKey);
}

export interface PlayerCompositeSync {
  readonly flipX: boolean;
  readonly flipY: boolean;
  /** False while rolling: the ball tucks everything in. */
  readonly tailVisible: boolean;
}

function readSheetPixels(scene: Phaser.Scene): SheetCache {
  const texture = scene.textures.get(PLAYER_SPRITE_KEY);
  const source = texture.getSourceImage() as CanvasImageSource & {
    readonly width: number;
    readonly height: number;
  };
  const canvas = document.createElement("canvas");
  canvas.width = source.width;
  canvas.height = source.height;
  const context = canvas.getContext("2d");
  if (context === null) {
    throw new Error("Player composite 2d context is unavailable");
  }
  context.drawImage(source, 0, 0);
  const image = context.getImageData(0, 0, canvas.width, canvas.height);
  return {
    data: image.data,
    width: canvas.width,
    height: canvas.height,
    columns: Math.max(1, Math.floor(canvas.width / PLAYER_SPRITE_FRAME_WIDTH)),
  };
}

/**
 * Blits one sheet frame into the padded composite buffer at the padding
 * offset, skipping fully transparent pixels and the baked outline so the
 * composite's own outline pass owns the whole silhouette.
 */
function blitStrippedFrame(
  target: Uint8ClampedArray,
  sheet: SheetCache,
  frameIndex: number,
): void {
  const frameWidth = PLAYER_SPRITE_FRAME_WIDTH;
  const frameHeight = PLAYER_SPRITE_FRAME_HEIGHT;
  const column = frameIndex % sheet.columns;
  const row = Math.floor(frameIndex / sheet.columns);
  const sourceX = column * frameWidth;
  const sourceY = row * frameHeight;
  for (let y = 0; y < frameHeight; y += 1) {
    const sheetY = sourceY + y;
    if (sheetY < 0 || sheetY >= sheet.height) {
      continue;
    }
    for (let x = 0; x < frameWidth; x += 1) {
      const sheetX = sourceX + x;
      if (sheetX < 0 || sheetX >= sheet.width) {
        continue;
      }
      const sourceOffset = (sheetY * sheet.width + sheetX) * 4;
      const alpha = sheet.data[sourceOffset + 3] ?? 0;
      if (alpha === 0) {
        continue;
      }
      if (
        (sheet.data[sourceOffset] ?? 0) === OUTLINE_R &&
        (sheet.data[sourceOffset + 1] ?? 0) === OUTLINE_G &&
        (sheet.data[sourceOffset + 2] ?? 0) === OUTLINE_B
      ) {
        continue;
      }
      const targetX = x + PLAYER_COMPOSITE_PAD_LEFT;
      const targetY = y + PLAYER_COMPOSITE_PAD_TOP;
      const targetOffset =
        (targetY * PLAYER_COMPOSITE_WIDTH + targetX) * 4;
      target[targetOffset] = sheet.data[sourceOffset] ?? 0;
      target[targetOffset + 1] = sheet.data[sourceOffset + 1] ?? 0;
      target[targetOffset + 2] = sheet.data[sourceOffset + 2] ?? 0;
      target[targetOffset + 3] = alpha;
    }
  }
}

function addOutline(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  color: readonly [number, number, number, number],
): void {
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      mask[y * width + x] = (data[(y * width + x) * 4 + 3] ?? 0) > 0 ? 1 : 0;
    }
  }
  const filled = (x: number, y: number): boolean =>
    x >= 0 &&
    y >= 0 &&
    x < width &&
    y < height &&
    mask[y * width + x] === 1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (filled(x, y)) {
        continue;
      }
      if (
        filled(x - 1, y) ||
        filled(x + 1, y) ||
        filled(x, y - 1) ||
        filled(x, y + 1)
      ) {
        const offset = (y * width + x) * 4;
        data[offset] = color[0];
        data[offset + 1] = color[1];
        data[offset + 2] = color[2];
        data[offset + 3] = color[3];
      }
    }
  }
}

/**
 * Mirrors `applyPlayerAnimation`'s flip/origin handling so the composite stays
 * glued to the hitbox while poses spill around it. `playerSprite` is the
 * hidden timing source: its current sheet frame selects the body pixels while
 * Phaser anims keep driving its `frame` even though it is never shown.
 */
export function syncPlayerCompositeView(
  scene: Phaser.Scene,
  view: PlayerCompositeView,
  playerSprite: Phaser.GameObjects.Sprite,
  tailState: TailState,
  sync: PlayerCompositeSync,
  hitboxHeight: number,
): void {
  const { sprite } = view;
  sprite.setFlipX(sync.flipX);
  sprite.setFlipY(sync.flipY);
  if (sync.flipY) {
    sprite.setOrigin(
      PLAYER_COMPOSITE_ORIGIN_X,
      (PLAYER_COMPOSITE_ANCHOR_Y - hitboxHeight / 2) /
        PLAYER_COMPOSITE_HEIGHT,
    );
    sprite.setPosition(0, 0);
  } else {
    sprite.setOrigin(PLAYER_COMPOSITE_ORIGIN_X, PLAYER_COMPOSITE_ORIGIN_Y);
    sprite.setPosition(0, hitboxHeight / 2);
  }

  if (view.sheetCache === null) {
    view.sheetCache = readSheetPixels(scene);
  }
  const frameIndex = Number(playerSprite.frame.name);
  const safeFrame = Number.isFinite(frameIndex) ? Math.max(0, Math.floor(frameIndex)) : 0;

  const buffer = view.frame.data;
  buffer.fill(0);
  if (sync.tailVisible) {
    renderTailInto(buffer, tailState, PLAYER_COMPOSITE_GEOMETRY);
  }
  blitStrippedFrame(buffer, view.sheetCache, safeFrame);
  addOutline(buffer, PLAYER_COMPOSITE_WIDTH, PLAYER_COMPOSITE_HEIGHT, TAIL_PALETTE.outline);

  const texture = scene.textures.get(view.textureKey);
  const canvasTexture = texture as Phaser.Textures.CanvasTexture;
  canvasTexture.getContext().putImageData(view.frame, 0, 0);
  canvasTexture.refresh();
}
