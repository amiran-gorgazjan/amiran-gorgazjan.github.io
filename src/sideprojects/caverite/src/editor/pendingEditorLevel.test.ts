import { describe, expect, it } from "vitest";

import {
  clearPendingEditorLevel,
  PENDING_EDITOR_LEVEL_KEY,
  PENDING_EDITOR_LEVEL_NEWEST,
  rememberPendingEditorLevel,
  resolvePendingEditorLevelId,
  takePendingEditorLevel,
} from "@/editor";

describe("pending editor level", () => {
  it("stores, validates, and consumes the pending map URL", () => {
    const storage = window.sessionStorage;
    storage.clear();
    rememberPendingEditorLevel("/assets/maps/chapter-1/level6.json", storage);
    expect(storage.getItem(PENDING_EDITOR_LEVEL_KEY)).toBe(
      "/assets/maps/chapter-1/level6.json",
    );
    expect(takePendingEditorLevel(storage)).toBe(
      "/assets/maps/chapter-1/level6.json",
    );
    expect(takePendingEditorLevel(storage)).toBeNull();
  });

  it("ignores junk values and can target the newest catalog entry", () => {
    const storage = window.sessionStorage;
    storage.clear();
    rememberPendingEditorLevel("/etc/passwd", storage);
    expect(takePendingEditorLevel(storage)).toBeNull();

    rememberPendingEditorLevel(PENDING_EDITOR_LEVEL_NEWEST, storage);
    expect(takePendingEditorLevel(storage)).toBe(PENDING_EDITOR_LEVEL_NEWEST);
    clearPendingEditorLevel(storage);
    expect(takePendingEditorLevel(storage)).toBeNull();
  });

  it("resolves a pending value onto a catalog id", () => {
    const idForMapUrl = (mapUrl: string): number | undefined =>
      mapUrl === "/assets/maps/chapter-1/level6.json" ? 15 : undefined;

    expect(
      resolvePendingEditorLevelId(PENDING_EDITOR_LEVEL_NEWEST, {
        newestId: 14,
        idForMapUrl,
      }),
    ).toBe(14);
    expect(
      resolvePendingEditorLevelId("/assets/maps/chapter-1/level6.json", {
        newestId: 14,
        idForMapUrl,
      }),
    ).toBe(15);
    expect(
      resolvePendingEditorLevelId(null, { newestId: 14, idForMapUrl }),
    ).toBeUndefined();
  });
});
