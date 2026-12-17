import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve, sep } from "node:path";

import { describe, expect, it } from "vitest";

import { createLevelFromTiled } from "@/levels/createLevelFromTiled";

import {
  resolveLevelMapFilePath,
  writeNextEmptyLevelMap,
} from "../../vite-plugins/levelEditorSave.ts";

describe("resolveLevelMapFilePath", () => {
  const root = resolve("/tmp/celeste-like");

  it("maps a public level URL onto the Tiled JSON file", () => {
    expect(resolveLevelMapFilePath(root, "/assets/maps/chapter-1/level5.json")).toBe(
      resolve(root, "public/assets/maps/chapter-1/level5.json"),
    );
  });

  it("rejects paths that are not chapter/level JSON maps", () => {
    expect(resolveLevelMapFilePath(root, "/assets/maps/README.md")).toBeNull();
    expect(
      resolveLevelMapFilePath(root, "/assets/tilesets/poc-ground.png"),
    ).toBeNull();
    expect(resolveLevelMapFilePath(root, "chapter-1/level5.json")).toBeNull();
    expect(resolveLevelMapFilePath(root, "/assets/maps/chapter-1/level5.txt")).toBeNull();
  });

  it("rejects traversal and absolute payloads", () => {
    expect(
      resolveLevelMapFilePath(root, "/assets/maps/chapter-1/../../level5.json"),
    ).toBeNull();
    expect(
      resolveLevelMapFilePath(
        root,
        `/assets/maps/chapter-1/${"..".concat(sep)}level5.json`,
      ),
    ).toBeNull();
  });
});

describe("writeNextEmptyLevelMap", () => {
  it("creates the next Tiled JSON in the latest chapter", async () => {
    const root = await mkdtemp(join(tmpdir(), "caverite-create-level-"));
    const chapterDir = join(root, "public/assets/maps/chapter-1");
    await mkdir(chapterDir, { recursive: true });
    await writeFile(join(chapterDir, "level5.json"), "{}\n");

    const created = await writeNextEmptyLevelMap(root);

    expect(created.mapUrl).toBe("/assets/maps/chapter-1/level6.json");
    expect(created.filePath).toBe(join(chapterDir, "level6.json"));
    const document: unknown = JSON.parse(await readFile(created.filePath, "utf8"));
    expect(() => createLevelFromTiled(document)).not.toThrow();
  });

  it("does not overwrite an existing map", async () => {
    const root = await mkdtemp(join(tmpdir(), "caverite-create-level-"));
    const chapterDir = join(root, "public/assets/maps/chapter-0");
    await mkdir(chapterDir, { recursive: true });
    await writeFile(join(chapterDir, "level1.json"), "{\"keep\":true}\n");

    const created = await writeNextEmptyLevelMap(root);

    expect(created.mapUrl).toBe("/assets/maps/chapter-0/level2.json");
    expect(JSON.parse(await readFile(join(chapterDir, "level1.json"), "utf8"))).toEqual({
      keep: true,
    });
  });
});
