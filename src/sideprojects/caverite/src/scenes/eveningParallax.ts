import type Phaser from "phaser";

import { EVENING_PARALLAX_DEPTH } from "@/levels/tileLayers";

export const EVENING_PARALLAX_TEXTURE_KEY = "evening-parallax";
export const EVENING_PARALLAX_DISPLAY_KEY = "evening-parallax-display";
export const EVENING_PARALLAX_TEXTURE_URL =
  "/assets/backgrounds/evening-parallax.png";
export const EVENING_PARALLAX_SCROLL_FACTOR = 0;

export interface CoverSourceRect {
  readonly sx: number;
  readonly sy: number;
  readonly sw: number;
  readonly sh: number;
}

export interface EveningParallaxPlacement {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly origin: 0.5;
  readonly scrollFactor: typeof EVENING_PARALLAX_SCROLL_FACTOR;
  readonly depth: typeof EVENING_PARALLAX_DEPTH;
}

/** World-pixel size that exactly fills the player camera at `zoom`. */
export function eveningParallaxCoverSize(
  viewWidth: number,
  viewHeight: number,
  zoom: number,
): { readonly width: number; readonly height: number } {
  return { width: viewWidth / zoom, height: viewHeight / zoom };
}

export function eveningParallaxPlacement(
  viewWidth: number,
  viewHeight: number,
  zoom: number,
): EveningParallaxPlacement {
  const cover = eveningParallaxCoverSize(viewWidth, viewHeight, zoom);
  return {
    x: viewWidth / 2,
    y: viewHeight / 2,
    width: cover.width,
    height: cover.height,
    origin: 0.5,
    scrollFactor: EVENING_PARALLAX_SCROLL_FACTOR,
    depth: EVENING_PARALLAX_DEPTH,
  };
}

/** Source crop that fills dest without stretching (center cover). */
export function coverSourceRect(
  sourceWidth: number,
  sourceHeight: number,
  destWidth: number,
  destHeight: number,
): CoverSourceRect {
  const sourceAspect = sourceWidth / sourceHeight;
  const destAspect = destWidth / destHeight;
  if (sourceAspect > destAspect) {
    const sw = sourceHeight * destAspect;
    return { sx: (sourceWidth - sw) / 2, sy: 0, sw, sh: sourceHeight };
  }
  if (sourceAspect < destAspect) {
    const sh = sourceWidth / destAspect;
    return { sx: 0, sy: (sourceHeight - sh) / 2, sw: sourceWidth, sh };
  }
  return { sx: 0, sy: 0, sw: sourceWidth, sh: sourceHeight };
}

export function addEveningParallax(
  scene: Phaser.Scene,
  zoom: number,
): Phaser.GameObjects.Image {
  const viewWidth = scene.scale.width;
  const viewHeight = scene.scale.height;
  const textureKey = ensureEveningParallaxDisplay(scene, viewWidth, viewHeight);
  const placement = eveningParallaxPlacement(viewWidth, viewHeight, zoom);
  return scene.add
    .image(placement.x, placement.y, textureKey)
    .setOrigin(placement.origin)
    .setScrollFactor(placement.scrollFactor)
    .setDepth(placement.depth)
    .setDisplaySize(placement.width, placement.height);
}

function ensureEveningParallaxDisplay(
  scene: Phaser.Scene,
  destWidth: number,
  destHeight: number,
): string {
  if (scene.textures.exists(EVENING_PARALLAX_DISPLAY_KEY)) {
    return EVENING_PARALLAX_DISPLAY_KEY;
  }
  if (!scene.textures.exists(EVENING_PARALLAX_TEXTURE_KEY)) {
    throw new Error(
      `Texture "${EVENING_PARALLAX_TEXTURE_KEY}" is not loaded`,
    );
  }

  const source = scene.textures
    .get(EVENING_PARALLAX_TEXTURE_KEY)
    .getSourceImage() as HTMLImageElement;
  const canvasTexture = scene.textures.createCanvas(
    EVENING_PARALLAX_DISPLAY_KEY,
    destWidth,
    destHeight,
  );
  if (canvasTexture === null) {
    throw new Error("Evening parallax canvas could not be created");
  }

  const ctx = canvasTexture.getContext();
  const cover = coverSourceRect(
    source.width,
    source.height,
    destWidth,
    destHeight,
  );
  ctx.drawImage(
    source,
    cover.sx,
    cover.sy,
    cover.sw,
    cover.sh,
    0,
    0,
    destWidth,
    destHeight,
  );
  canvasTexture.refresh();
  return EVENING_PARALLAX_DISPLAY_KEY;
}
