import { describe, expect, it } from "vitest";

import { isLevelSaveHotkey } from "@/editor";

describe("isLevelSaveHotkey", () => {
  it("matches Cmd+S on macOS and Ctrl+S on Windows", () => {
    expect(
      isLevelSaveHotkey({ key: "s", metaKey: true, ctrlKey: false }),
    ).toBe(true);
    expect(
      isLevelSaveHotkey({ key: "S", metaKey: false, ctrlKey: true }),
    ).toBe(true);
  });

  it("ignores unmodified S and other chords", () => {
    expect(
      isLevelSaveHotkey({ key: "s", metaKey: false, ctrlKey: false }),
    ).toBe(false);
    expect(
      isLevelSaveHotkey({ key: "s", metaKey: true, ctrlKey: false, altKey: true }),
    ).toBe(false);
    expect(
      isLevelSaveHotkey({ key: "p", metaKey: true, ctrlKey: false }),
    ).toBe(false);
  });
});
