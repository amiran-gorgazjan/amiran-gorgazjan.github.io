import { describe, expect, it } from "vitest";

import {
  extraOverrideFileNames,
  isTilesetSourceFileName,
} from "./tilesetOverrideFiles.ts";

describe("extraOverrideFileNames", () => {
  it("returns numbered override sheets in numeric order", () => {
    expect(
      extraOverrideFileNames([
        "poc-ground.svg",
        "poc-ground.overrides.2.png",
        "poc-ground.overrides.png",
        "poc-ground.overrides.1.png",
        "poc-ground.png",
      ]),
    ).toEqual([
      "poc-ground.overrides.1.png",
      "poc-ground.overrides.2.png",
    ]);
  });

  it("rejects overrides.0.png", () => {
    expect(() => extraOverrideFileNames(["poc-ground.overrides.0.png"])).toThrow(
      "poc-ground.overrides.png",
    );
  });

  it("rejects two files that encode the same index", () => {
    expect(() =>
      extraOverrideFileNames([
        "poc-ground.overrides.1.png",
        "poc-ground.overrides.01.png",
      ]),
    ).toThrow("Duplicate override index 1");
  });
});

describe("isTilesetSourceFileName", () => {
  it("watches the SVG, default override sheet, and numbered extras", () => {
    expect(isTilesetSourceFileName("poc-ground.svg")).toBe(true);
    expect(isTilesetSourceFileName("poc-ground.overrides.png")).toBe(true);
    expect(isTilesetSourceFileName("poc-ground.overrides.1.png")).toBe(true);
    expect(isTilesetSourceFileName("poc-ground.overrides.0.png")).toBe(true);
    expect(isTilesetSourceFileName("poc-ground.png")).toBe(false);
    expect(isTilesetSourceFileName("crumble-block.svg")).toBe(false);
  });
});
