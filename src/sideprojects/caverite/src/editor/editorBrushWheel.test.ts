import { describe, expect, it } from "vitest";

import {
  accumulateEditorBrushWheelStep,
  EDITOR_BRUSH_WHEEL_PIXELS_PER_STEP,
  INITIAL_EDITOR_BRUSH_WHEEL_STATE,
} from "@/editor/editorBrushWheel";

describe("accumulateEditorBrushWheelStep", () => {
  it("ignores empty input", () => {
    expect(
      accumulateEditorBrushWheelStep(INITIAL_EDITOR_BRUSH_WHEEL_STATE, 0, 1000)
        .step,
    ).toBe(0);
    expect(
      accumulateEditorBrushWheelStep(
        INITIAL_EDITOR_BRUSH_WHEEL_STATE,
        Number.NaN,
        1000,
      ).step,
    ).toBe(0);
  });

  it("steps once for a classic notched-wheel tick", () => {
    // A notched wheel reports ~100 normalized pixels in a single event.
    const { state, step } = accumulateEditorBrushWheelStep(
      INITIAL_EDITOR_BRUSH_WHEEL_STATE,
      100,
      1000,
    );
    expect(step).toBe(-1);
    expect(state.accumulatedY).toBe(0);
  });

  it("scroll up grows the brush", () => {
    const { step } = accumulateEditorBrushWheelStep(
      INITIAL_EDITOR_BRUSH_WHEEL_STATE,
      -100,
      1000,
    );
    expect(step).toBe(1);
  });

  it("accumulates tiny Magic Mouse deltas until the threshold", () => {
    const tiny = EDITOR_BRUSH_WHEEL_PIXELS_PER_STEP / 6;
    let state = INITIAL_EDITOR_BRUSH_WHEEL_STATE;
    for (let index = 0; index < 5; index += 1) {
      const result = accumulateEditorBrushWheelStep(state, tiny, 1000);
      expect(result.step).toBe(0);
      state = result.state;
    }
    const crossed = accumulateEditorBrushWheelStep(state, tiny, 1000);
    expect(crossed.step).toBe(-1);
    expect(crossed.state.accumulatedY).toBe(0);
  });

  it("throttles bursts so a flick cannot jump the whole 1-6 range", () => {
    const first = accumulateEditorBrushWheelStep(
      INITIAL_EDITOR_BRUSH_WHEEL_STATE,
      120,
      1000,
    );
    expect(first.step).toBe(-1);
    const second = accumulateEditorBrushWheelStep(first.state, 120, 1010);
    expect(second.step).toBe(0);
    const third = accumulateEditorBrushWheelStep(
      second.state,
      0.1,
      1000 + 200,
    );
    expect(third.step).toBe(-1);
  });

  it("drops stale pixels after a pause", () => {
    const almost = accumulateEditorBrushWheelStep(
      INITIAL_EDITOR_BRUSH_WHEEL_STATE,
      EDITOR_BRUSH_WHEEL_PIXELS_PER_STEP - 1,
      1000,
    );
    expect(almost.step).toBe(0);
    const afterPause = accumulateEditorBrushWheelStep(
      almost.state,
      EDITOR_BRUSH_WHEEL_PIXELS_PER_STEP - 1,
      5000,
    );
    expect(afterPause.step).toBe(0);
    expect(afterPause.state.accumulatedY).toBe(
      EDITOR_BRUSH_WHEEL_PIXELS_PER_STEP - 1,
    );
  });
});
