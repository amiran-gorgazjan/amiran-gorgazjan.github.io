import { describe, expect, it } from "vitest";

import { parseLevelEditorSaveBody } from "@/editor";

describe("parseLevelEditorSaveBody", () => {
  const mapUrl = "/assets/maps/chapter-0/level1.json";
  const json = {
    layers: [{ type: "tilelayer", data: [1, 0, 7, 8, 9, 10, 11, 12, 24, 97, 104] }],
  };

  it("accepts a Tiled map that still uses editor GIDs", () => {
    expect(parseLevelEditorSaveBody({ mapUrl, json })).toEqual({
      ok: true,
      request: { mapUrl, json },
    });
  });

  it("rejects missing maps, bad URLs, and autotile GIDs", () => {
    expect(parseLevelEditorSaveBody(null).ok).toBe(false);
    expect(parseLevelEditorSaveBody({ mapUrl: "/etc/passwd", json }).ok).toBe(
      false,
    );
    expect(
      parseLevelEditorSaveBody({
        mapUrl,
        json: { layers: [{ type: "tilelayer", data: [1, 17] }] },
      }).ok,
    ).toBe(false);
    expect(
      parseLevelEditorSaveBody({
        mapUrl,
        json: { layers: [{ type: "tilelayer", data: [1, 25] }] },
      }).ok,
    ).toBe(false);
    expect(
      parseLevelEditorSaveBody({
        mapUrl,
        json: { layers: [{ type: "tilelayer", data: [1.5] }] },
      }).ok,
    ).toBe(false);
    expect(
      parseLevelEditorSaveBody({
        mapUrl,
        json: { layers: [{ type: "tilelayer", data: [-1] }] },
      }).ok,
    ).toBe(false);
  });
});
