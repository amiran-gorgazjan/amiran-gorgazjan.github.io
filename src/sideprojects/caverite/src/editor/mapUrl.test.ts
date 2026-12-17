import { describe, expect, it } from "vitest";

import {
  isLevelMapUrl,
  levelMapRelativePath,
  levelMapUrl,
  parseLevelMapUrl,
} from "@/editor";

describe("parseLevelMapUrl", () => {
  it("reads chapter and level numbers from a public map URL", () => {
    expect(parseLevelMapUrl("/assets/maps/chapter-1/level5.json")).toEqual({
      relativePath: "chapter-1/level5.json",
      chapterNumber: 1,
      levelNumber: 5,
    });
    expect(levelMapRelativePath("/assets/maps/chapter-0/level9.json")).toBe(
      "chapter-0/level9.json",
    );
    expect(levelMapUrl(1, 6)).toBe("/assets/maps/chapter-1/level6.json");
    expect(isLevelMapUrl("/assets/maps/README.md")).toBe(false);
  });
});
