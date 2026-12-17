/**
 * Accumulates normalized wheel pixels into discrete brush-size steps.
 *
 * `normalize-wheel` fixes cross-browser `deltaMode` differences (pixels vs.
 * lines vs. pages), but high-resolution devices (Magic Mouse, trackpads)
 * still emit many tiny events plus momentum after the finger lifts. Stepping
 * the 1x1-6x6 brush once per raw event therefore jumps wildly, so wheel
 * input is accumulated in pixels and converted to at most one step per
 * gesture chunk.
 */
export const EDITOR_BRUSH_WHEEL_PIXELS_PER_STEP = 60;
export const EDITOR_BRUSH_WHEEL_MIN_STEP_INTERVAL_MS = 80;
export const EDITOR_BRUSH_WHEEL_GESTURE_TIMEOUT_MS = 200;

export interface EditorBrushWheelState {
  readonly accumulatedY: number;
  readonly lastEventTime: number;
  readonly lastStepTime: number;
}

export const INITIAL_EDITOR_BRUSH_WHEEL_STATE: EditorBrushWheelState = {
  accumulatedY: 0,
  lastEventTime: 0,
  lastStepTime: 0,
};

export function accumulateEditorBrushWheelStep(
  state: EditorBrushWheelState,
  pixelY: number,
  now: number,
): { state: EditorBrushWheelState; step: -1 | 0 | 1 } {
  if (!Number.isFinite(pixelY) || !Number.isFinite(now) || pixelY === 0) {
    return { state, step: 0 };
  }
  // A pause ends the gesture: stale pixels (e.g. from an old momentum tail)
  // must not combine with a fresh scroll.
  const accumulated =
    now - state.lastEventTime > EDITOR_BRUSH_WHEEL_GESTURE_TIMEOUT_MS
      ? pixelY
      : state.accumulatedY + pixelY;
  if (Math.abs(accumulated) < EDITOR_BRUSH_WHEEL_PIXELS_PER_STEP) {
    return {
      state: { ...state, accumulatedY: accumulated, lastEventTime: now },
      step: 0,
    };
  }
  // Throttle frantic devices (Magic Mouse bursts, momentum tails) to one
  // step per interval while keeping the pixels for the next window.
  if (now - state.lastStepTime < EDITOR_BRUSH_WHEEL_MIN_STEP_INTERVAL_MS) {
    return {
      state: { ...state, accumulatedY: accumulated, lastEventTime: now },
      step: 0,
    };
  }
  // Scroll up (negative pixels) grows the brush, scroll down shrinks it.
  const step: -1 | 1 = accumulated < 0 ? 1 : -1;
  return {
    state: { accumulatedY: 0, lastEventTime: now, lastStepTime: now },
    step,
  };
}
