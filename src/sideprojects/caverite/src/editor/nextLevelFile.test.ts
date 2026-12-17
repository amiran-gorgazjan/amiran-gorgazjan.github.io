import { describe, expect, it } from "vitest";

import { nextLevelFileRef, nextLevelMapUrl } from "@/editor";

describe("nextLevelFileRef", () => {
  it("starts at chapter 0 level 1 when no maps exist", () => {
    expect(nextLevelFileRef([])).toEqual({ chapterNumber: 0, levelNumber: 1 });
    expect(nextLevelMapUrl([])).toBe("/assets/maps/chapter-0/level1.json");
  });

  it("appends to the latest chapter regardless of input order", () => {
    expect(
      nextLevelFileRef([
        { chapterNumber: 1, levelNumber: 5 },
        { chapterNumber: 0, levelNumber: 9 },
        { chapterNumber: 1, levelNumber: 2 },
      ]),
    ).toEqual({ chapterNumber: 1, levelNumber: 6 });
  });
});
