import { levelMapUrl } from "./mapUrl.ts";

export interface LevelFileRef {
  readonly chapterNumber: number;
  readonly levelNumber: number;
}

export function nextLevelFileRef(
  existing: readonly LevelFileRef[],
): LevelFileRef {
  if (existing.length === 0) {
    return { chapterNumber: 0, levelNumber: 1 };
  }

  const sorted = [...existing].sort(
    (left, right) =>
      left.chapterNumber - right.chapterNumber ||
      left.levelNumber - right.levelNumber,
  );
  const last = sorted[sorted.length - 1];
  if (last === undefined) {
    return { chapterNumber: 0, levelNumber: 1 };
  }

  return {
    chapterNumber: last.chapterNumber,
    levelNumber: last.levelNumber + 1,
  };
}

export function nextLevelMapUrl(existing: readonly LevelFileRef[]): string {
  const next = nextLevelFileRef(existing);
  return levelMapUrl(next.chapterNumber, next.levelNumber);
}
