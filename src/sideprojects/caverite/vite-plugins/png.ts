import { readFile, rename, writeFile } from "node:fs/promises";

import { PNG } from "pngjs";

export interface RgbaImage {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
}

export function encodePng(image: RgbaImage): Buffer {
  const png = new PNG({
    width: image.width,
    height: image.height,
    colorType: 6,
    inputHasAlpha: true,
  });
  Buffer.from(image.data).copy(png.data);
  return PNG.sync.write(png, {
    colorType: 6,
    inputHasAlpha: true,
    bitDepth: 8,
    deflateLevel: 9,
    filterType: 0,
  });
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { readonly code: unknown }).code === "ENOENT"
  );
}

/**
 * Writes through a temporary file so watchers never observe a partial asset.
 * Returns false when the contents already match, letting callers skip reloads.
 */
export async function writeFileIfChanged(
  path: string,
  contents: Buffer | string,
): Promise<boolean> {
  try {
    if (typeof contents === "string") {
      if ((await readFile(path, "utf8")) === contents) {
        return false;
      }
    } else if ((await readFile(path)).equals(contents)) {
      return false;
    }
  } catch (error: unknown) {
    if (!isEnoent(error)) {
      throw error;
    }
  }

  const temporaryPath = `${path}.tmp`;
  await writeFile(temporaryPath, contents);
  await rename(temporaryPath, path);
  return true;
}
