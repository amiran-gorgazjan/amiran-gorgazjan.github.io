import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PNG } from "pngjs";
import { describe, expect, it } from "vitest";

import { generateTilesetAtlas } from "./generateTilesetAtlas.ts";
import { TILESET_CLAIM_ALPHA } from "./mergeTilesetAtlas.ts";

const TWO_TILE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="32" height="16" viewBox="0 0 32 16" shape-rendering="crispEdges">
  <rect width="16" height="16" fill="#ff0000"/>
  <rect x="16" width="16" height="16" fill="#00ff00"/>
</svg>
`;

function pixelAt(
  png: PNG,
  x: number,
  y: number,
): readonly [number, number, number, number] {
  const index = (y * png.width + x) * 4;
  return [
    png.data[index] ?? 0,
    png.data[index + 1] ?? 0,
    png.data[index + 2] ?? 0,
    png.data[index + 3] ?? 0,
  ];
}

function writeRgbaPng(
  width: number,
  height: number,
  paint: (png: PNG) => void,
): Buffer {
  const png = new PNG({
    width,
    height,
    colorType: 6,
    inputHasAlpha: true,
    fill: true,
  });
  paint(png);
  return PNG.sync.write(png, {
    colorType: 6,
    inputHasAlpha: true,
    bitDepth: 8,
    deflateLevel: 9,
    filterType: 0,
  });
}

describe("generateTilesetAtlas", () => {
  it("rasterizes the SVG when no override file exists", async () => {
    const directory = await mkdtemp(join(tmpdir(), "tileset-"));
    const svgPath = join(directory, "sheet.svg");
    const overridesPath = join(directory, "sheet.overrides.png");
    const outputPath = join(directory, "sheet.png");
    await writeFile(svgPath, TWO_TILE_SVG);

    const first = await generateTilesetAtlas({
      svgPath,
      overridesPath,
      extraOverridePaths: [],
      outputPath,
      tileSize: 16,
      claimAlpha: TILESET_CLAIM_ALPHA,
    });
    const second = await generateTilesetAtlas({
      svgPath,
      overridesPath,
      extraOverridePaths: [],
      outputPath,
      tileSize: 16,
      claimAlpha: TILESET_CLAIM_ALPHA,
    });

    const png = PNG.sync.read(await readFile(outputPath));
    expect(first.wrote).toBe(true);
    expect(second.wrote).toBe(false);
    expect(first.baseTileCount).toBe(2);
    expect(first.extraBanksByLocalId).toEqual({});
    expect(png.width).toBe(32);
    expect(png.height).toBe(16);
    expect(pixelAt(png, 0, 0)).toEqual([255, 0, 0, 255]);
    expect(pixelAt(png, 16, 0)).toEqual([0, 255, 0, 255]);
  });

  it("stamps a claimed override cell including its transparent pixels", async () => {
    const directory = await mkdtemp(join(tmpdir(), "tileset-"));
    const svgPath = join(directory, "sheet.svg");
    const overridesPath = join(directory, "sheet.overrides.png");
    const outputPath = join(directory, "sheet.png");
    await writeFile(svgPath, TWO_TILE_SVG);
    await writeFile(
      overridesPath,
      writeRgbaPng(32, 16, (png) => {
        const index = (3 * 32 + 2) * 4;
        png.data[index] = 255;
        png.data[index + 1] = 255;
        png.data[index + 2] = 255;
        png.data[index + 3] = 255;
      }),
    );

    await generateTilesetAtlas({
      svgPath,
      overridesPath,
      extraOverridePaths: [],
      outputPath,
      tileSize: 16,
      claimAlpha: TILESET_CLAIM_ALPHA,
    });

    const png = PNG.sync.read(await readFile(outputPath));
    expect(pixelAt(png, 2, 3)).toEqual([255, 255, 255, 255]);
    expect(pixelAt(png, 0, 0)).toEqual([0, 0, 0, 0]);
    expect(pixelAt(png, 16, 0)).toEqual([0, 255, 0, 255]);
  });

  it("packs a numbered extra override sheet under the base atlas", async () => {
    const directory = await mkdtemp(join(tmpdir(), "tileset-"));
    const svgPath = join(directory, "sheet.svg");
    const overridesPath = join(directory, "sheet.overrides.png");
    const extraPath = join(directory, "sheet.overrides.1.png");
    const outputPath = join(directory, "sheet.png");
    await writeFile(svgPath, TWO_TILE_SVG);
    await writeFile(
      extraPath,
      writeRgbaPng(32, 16, (png) => {
        const index = (0 * 32 + 16) * 4;
        png.data[index] = 0;
        png.data[index + 1] = 0;
        png.data[index + 2] = 255;
        png.data[index + 3] = 255;
      }),
    );

    const result = await generateTilesetAtlas({
      svgPath,
      overridesPath,
      extraOverridePaths: [extraPath],
      outputPath,
      tileSize: 16,
      claimAlpha: TILESET_CLAIM_ALPHA,
    });

    const png = PNG.sync.read(await readFile(outputPath));
    expect(result.baseTileCount).toBe(2);
    expect(result.extraBanksByLocalId).toEqual({ 1: [1] });
    expect(png.height).toBe(32);
    expect(pixelAt(png, 16, 0)).toEqual([0, 255, 0, 255]);
    expect(pixelAt(png, 16, 16)).toEqual([0, 0, 255, 255]);
  });
});
