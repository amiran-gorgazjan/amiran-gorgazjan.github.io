export const TILESET_DIRECTORY = "public/assets/tilesets";
export const TILESET_SVG_NAME = "poc-ground.svg";
export const TILESET_OVERRIDES_NAME = "poc-ground.overrides.png";
export const TILESET_OUTPUT_NAME = "poc-ground.png";
export const TILESET_VARIANTS_MODULE = "src/levels/tilesetVariants.generated.ts";

const EXTRA_OVERRIDE_PATTERN = /^poc-ground\.overrides\.(\d+)\.png$/;

export function extraOverrideFileNames(
  fileNames: readonly string[],
): readonly string[] {
  const found = new Map<number, string>();
  for (const fileName of fileNames) {
    const match = EXTRA_OVERRIDE_PATTERN.exec(fileName);
    if (match === null) {
      continue;
    }

    const rawIndex = match[1];
    if (rawIndex === undefined) {
      continue;
    }
    const n = Number(rawIndex);
    if (!Number.isInteger(n) || n < 0) {
      continue;
    }
    if (n === 0) {
      throw new Error(
        "poc-ground.overrides.0.png is not used; paint variant 0 in poc-ground.overrides.png",
      );
    }

    const existing = found.get(n);
    if (existing !== undefined) {
      throw new Error(
        `Duplicate override index ${n}: "${existing}" and "${fileName}"`,
      );
    }
    found.set(n, fileName);
  }

  return [...found.entries()]
    .sort((left, right) => left[0] - right[0])
    .map(([, fileName]) => fileName);
}

export function isTilesetSourceFileName(fileName: string): boolean {
  if (fileName === TILESET_SVG_NAME || fileName === TILESET_OVERRIDES_NAME) {
    return true;
  }
  return EXTRA_OVERRIDE_PATTERN.test(fileName);
}
