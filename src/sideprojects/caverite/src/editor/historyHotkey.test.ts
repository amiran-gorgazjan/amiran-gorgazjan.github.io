import { describe, expect, it } from "vitest";

import { isLevelRedoHotkey, isLevelUndoHotkey } from "@/editor/historyHotkey";

describe("isLevelUndoHotkey", () => {
  it("matches Cmd+Z on macOS and Ctrl+Z on Windows", () => {
    expect(
      isLevelUndoHotkey({ key: "z", metaKey: true, ctrlKey: false }),
    ).toBe(true);
    expect(
      isLevelUndoHotkey({ key: "Z", metaKey: false, ctrlKey: true }),
    ).toBe(true);
  });

  it("ignores unmodified Z, Shift, and Alt chords", () => {
    expect(
      isLevelUndoHotkey({ key: "z", metaKey: false, ctrlKey: false }),
    ).toBe(false);
    expect(
      isLevelUndoHotkey({
        key: "z",
        metaKey: true,
        ctrlKey: false,
        shiftKey: true,
      }),
    ).toBe(false);
    expect(
      isLevelUndoHotkey({
        key: "z",
        metaKey: true,
        ctrlKey: false,
        altKey: true,
      }),
    ).toBe(false);
  });
});

describe("isLevelRedoHotkey", () => {
  it("matches Cmd+Shift+Z and Ctrl+Shift+Z", () => {
    expect(
      isLevelRedoHotkey({
        key: "z",
        metaKey: true,
        ctrlKey: false,
        shiftKey: true,
      }),
    ).toBe(true);
    expect(
      isLevelRedoHotkey({
        key: "Z",
        metaKey: false,
        ctrlKey: true,
        shiftKey: true,
      }),
    ).toBe(true);
  });

  it("ignores undo, unmodified Shift+Z, and Alt chords", () => {
    expect(
      isLevelRedoHotkey({ key: "z", metaKey: true, ctrlKey: false }),
    ).toBe(false);
    expect(
      isLevelRedoHotkey({
        key: "z",
        metaKey: false,
        ctrlKey: false,
        shiftKey: true,
      }),
    ).toBe(false);
    expect(
      isLevelRedoHotkey({
        key: "z",
        metaKey: true,
        ctrlKey: false,
        shiftKey: true,
        altKey: true,
      }),
    ).toBe(false);
  });
});
