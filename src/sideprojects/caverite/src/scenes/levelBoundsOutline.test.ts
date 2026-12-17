import { describe, expect, it } from "vitest";

import {
  LEVEL_BOUNDS_OUTLINE_ALPHA,
  LEVEL_BOUNDS_OUTLINE_COLOR,
  LEVEL_BOUNDS_OUTLINE_DEPTH,
  LEVEL_BOUNDS_OUTLINE_WIDTH,
  levelBoundsOutlineRect,
  syncLevelBoundsOutline,
  type LevelBoundsOutlineTarget,
} from "@/scenes/levelBoundsOutline";

interface StrokeCall {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

interface LineStyleCall {
  readonly width: number;
  readonly color: number;
  readonly alpha: number;
}

function recordingTarget(): LevelBoundsOutlineTarget & {
  readonly clears: number;
  readonly visible: boolean | undefined;
  readonly lineStyles: readonly LineStyleCall[];
  readonly strokes: readonly StrokeCall[];
} {
  let clears = 0;
  let visible: boolean | undefined;
  const lineStyles: LineStyleCall[] = [];
  const strokes: StrokeCall[] = [];
  return {
    get clears() {
      return clears;
    },
    get visible() {
      return visible;
    },
    get lineStyles() {
      return lineStyles;
    },
    get strokes() {
      return strokes;
    },
    clear() {
      clears += 1;
    },
    setVisible(next) {
      visible = next;
    },
    lineStyle(width, color, alpha) {
      lineStyles.push({ width, color, alpha });
    },
    strokeRect(x, y, width, height) {
      strokes.push({ x, y, width, height });
    },
  };
}

describe("levelBoundsOutlineRect", () => {
  it("is a 1px frame just outside a 30×20 tile empty level", () => {
    expect(LEVEL_BOUNDS_OUTLINE_WIDTH).toBe(1);
    expect(levelBoundsOutlineRect({ width: 480, height: 320 })).toEqual({
      x: -0.5,
      y: -0.5,
      width: 481,
      height: 321,
    });
  });
});

describe("syncLevelBoundsOutline", () => {
  it("draws one 50% opaque white stroke while editing", () => {
    const target = recordingTarget();
    syncLevelBoundsOutline(target, { width: 480, height: 320 }, true);
    expect(target.clears).toBe(1);
    expect(target.visible).toBe(true);
    expect(target.lineStyles).toEqual([
      {
        width: LEVEL_BOUNDS_OUTLINE_WIDTH,
        color: LEVEL_BOUNDS_OUTLINE_COLOR,
        alpha: LEVEL_BOUNDS_OUTLINE_ALPHA,
      },
    ]);
    expect(LEVEL_BOUNDS_OUTLINE_COLOR).toBe(0xffffff);
    expect(LEVEL_BOUNDS_OUTLINE_ALPHA).toBe(0.5);
    expect(target.strokes).toEqual([levelBoundsOutlineRect({ width: 480, height: 320 })]);
  });

  it("hides the stroke when the editor is off", () => {
    const target = recordingTarget();
    syncLevelBoundsOutline(target, { width: 480, height: 320 }, false);
    expect(target.clears).toBe(1);
    expect(target.visible).toBe(false);
    expect(target.lineStyles).toEqual([]);
    expect(target.strokes).toEqual([]);
  });
});

describe("level bounds outline depth", () => {
  it("sits above overlay tiles and foliage particles", () => {
    expect(LEVEL_BOUNDS_OUTLINE_DEPTH).toBe(11);
  });
});
