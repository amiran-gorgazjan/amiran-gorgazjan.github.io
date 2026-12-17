/** Public URL of a Tiled map under `public/assets/maps`. */
export const LEVEL_MAP_URL_PATTERN =
  /^\/assets\/maps\/(chapter-(\d+)\/level(\d+)\.json)$/;

export interface LevelMapUrlParts {
  readonly relativePath: string;
  readonly chapterNumber: number;
  readonly levelNumber: number;
}

export function parseLevelMapUrl(mapUrl: string): LevelMapUrlParts | null {
  const match = LEVEL_MAP_URL_PATTERN.exec(mapUrl);
  if (match === null) {
    return null;
  }
  return {
    relativePath: match[1] ?? "",
    chapterNumber: Number(match[2]),
    levelNumber: Number(match[3]),
  };
}

export function isLevelMapUrl(mapUrl: string): boolean {
  return parseLevelMapUrl(mapUrl) !== null;
}

export function levelMapRelativePath(mapUrl: string): string | null {
  return parseLevelMapUrl(mapUrl)?.relativePath ?? null;
}

export function levelMapUrl(chapterNumber: number, levelNumber: number): string {
  return `/assets/maps/chapter-${chapterNumber}/level${levelNumber}.json`;
}
