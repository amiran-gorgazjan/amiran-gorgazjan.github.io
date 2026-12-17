import { readFile } from "node:fs/promises";

import { PNG } from "pngjs";
import { Resvg } from "@resvg/resvg-js";

import { encodePng, writeFileIfChanged } from "./png.ts";
import {
  mergeTilesetAtlas,
  packTilesetVariantBanks,
  type AtlasRgba,
} from "./mergeTilesetAtlas.ts";

export interface GenerateTilesetAtlasOptions {
  readonly svgPath: string;
  readonly overridesPath: string;
  readonly extraOverridePaths: readonly string[];
  readonly outputPath: string;
  readonly tileSize: number;
  readonly claimAlpha: number;
}

export interface GenerateTilesetAtlasResult {
  readonly wrote: boolean;
  readonly baseTileCount: number;
  readonly extraBanksByLocalId: Readonly<Record<number, readonly number[]>>;
}

function isEnoent(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { readonly code: unknown }).code === "ENOENT"
  );
}

function rasterizeSvg(svg: string): AtlasRgba {
  const rendered = new Resvg(svg, {
    fitTo: { mode: "original" },
    font: { loadSystemFonts: false },
    shapeRendering: 1,
  }).render();
  return {
    width: rendered.width,
    height: rendered.height,
    data: new Uint8Array(rendered.pixels),
  };
}

function decodePng(bytes: Buffer, label: string): AtlasRgba {
  try {
    const png = PNG.sync.read(bytes);
    return {
      width: png.width,
      height: png.height,
      data: new Uint8Array(png.data),
    };
  } catch (error: unknown) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(`Could not decode ${label}: ${detail}`, { cause: error });
  }
}

async function readOverrides(path: string): Promise<AtlasRgba | null> {
  try {
    return decodePng(await readFile(path), `override PNG ${path}`);
  } catch (error: unknown) {
    if (isEnoent(error)) {
      return null;
    }
    throw error;
  }
}

async function readSvg(path: string): Promise<string> {
  try {
    return await readFile(path, "utf8");
  } catch (error: unknown) {
    if (isEnoent(error)) {
      throw new Error(`Missing tileset SVG at ${path}`, { cause: error });
    }
    throw error;
  }
}

export async function generateTilesetAtlas(
  options: GenerateTilesetAtlasOptions,
): Promise<GenerateTilesetAtlasResult> {
  const svg = rasterizeSvg(await readSvg(options.svgPath));
  const overrides = await readOverrides(options.overridesPath);
  const extraSheets: AtlasRgba[] = [];
  for (const extraPath of options.extraOverridePaths) {
    const sheet = await readOverrides(extraPath);
    if (sheet === null) {
      throw new Error(`Missing tileset override sheet at ${extraPath}`);
    }
    extraSheets.push(sheet);
  }

  const merged = mergeTilesetAtlas({
    svg,
    overrides,
    tileSize: options.tileSize,
    claimAlpha: options.claimAlpha,
  });
  const packed = packTilesetVariantBanks({
    base: merged,
    extraSheets,
    tileSize: options.tileSize,
    claimAlpha: options.claimAlpha,
  });
  const wrote = await writeFileIfChanged(
    options.outputPath,
    encodePng(packed.atlas),
  );
  return {
    wrote,
    baseTileCount: packed.baseTileCount,
    extraBanksByLocalId: packed.extraBanksByLocalId,
  };
}
