export const LEVEL_BOUNDS_OUTLINE_WIDTH = 1;
export const LEVEL_BOUNDS_OUTLINE_COLOR = 0xffffff;
export const LEVEL_BOUNDS_OUTLINE_ALPHA = 0.5;
/** Above overlay tiles (9) and foliage particles (+1). */
export const LEVEL_BOUNDS_OUTLINE_DEPTH = 11;

export interface LevelBounds {
  readonly width: number;
  readonly height: number;
}

export interface LevelBoundsOutlineTarget {
  clear(): void;
  setVisible(visible: boolean): void;
  lineStyle(width: number, color: number, alpha: number): void;
  strokeRect(x: number, y: number, width: number, height: number): void;
}

/**
 * A 1px stroke whose centerline sits half a pixel outside the playable map so
 * the line is a single pixel in the void, not a double edge on the tiles.
 */
export function levelBoundsOutlineRect(level: LevelBounds): {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
} {
  const half = LEVEL_BOUNDS_OUTLINE_WIDTH / 2;
  return {
    x: -half,
    y: -half,
    width: level.width + LEVEL_BOUNDS_OUTLINE_WIDTH,
    height: level.height + LEVEL_BOUNDS_OUTLINE_WIDTH,
  };
}

export function syncLevelBoundsOutline(
  target: LevelBoundsOutlineTarget,
  level: LevelBounds,
  visible: boolean,
): void {
  target.clear();
  target.setVisible(visible);
  if (!visible) {
    return;
  }
  const rect = levelBoundsOutlineRect(level);
  target.lineStyle(
    LEVEL_BOUNDS_OUTLINE_WIDTH,
    LEVEL_BOUNDS_OUTLINE_COLOR,
    LEVEL_BOUNDS_OUTLINE_ALPHA,
  );
  target.strokeRect(rect.x, rect.y, rect.width, rect.height);
}
