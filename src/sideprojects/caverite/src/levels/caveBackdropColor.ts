import { clamp } from "@/utils/math";

/**
 * How much of the source tile color remains. The rest mixes toward the camera
 * void so the mountain reads darker and less saturated without becoming
 * translucent.
 */
export const CAVE_BACKDROP_KEEP = 0.25;

/** Matches the camera clear `#10131a`. */
export const CAVE_BACKDROP_VOID = { r: 16, g: 19, b: 26 } as const;

/**
 * Darkens opaque texels in place by mixing toward the void. Alpha is unchanged,
 * so solid rock stays solid.
 */
export function darkenCaveBackdropPixels(pixels: Uint8ClampedArray): void {
  const keep = CAVE_BACKDROP_KEEP;
  const fade = 1 - keep;
  for (let index = 0; index < pixels.length; index += 4) {
    if ((pixels[index + 3] ?? 0) === 0) {
      continue;
    }
    pixels[index] = clamp(
      Math.round((pixels[index] ?? 0) * keep + CAVE_BACKDROP_VOID.r * fade),
      0,
      255,
    );
    pixels[index + 1] = clamp(
      Math.round((pixels[index + 1] ?? 0) * keep + CAVE_BACKDROP_VOID.g * fade),
      0,
      255,
    );
    pixels[index + 2] = clamp(
      Math.round((pixels[index + 2] ?? 0) * keep + CAVE_BACKDROP_VOID.b * fade),
      0,
      255,
    );
  }
}
