import { tileDataHasOnlyEditorGids } from "./editorGids.ts";
import { isLevelMapUrl } from "./mapUrl.ts";

export interface ParsedLevelEditorSaveRequest {
  readonly mapUrl: string;
  readonly json: unknown;
}

export type LevelEditorSaveParseResult =
  | { readonly ok: true; readonly request: ParsedLevelEditorSaveRequest }
  | { readonly ok: false; readonly message: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function tileLayerData(json: unknown): readonly number[] | null {
  const map = asRecord(json);
  if (map === null) {
    return null;
  }
  const layers = map["layers"];
  if (!Array.isArray(layers)) {
    return null;
  }
  for (const layer of layers) {
    const record = asRecord(layer);
    if (record === null || record["type"] !== "tilelayer") {
      continue;
    }
    const data = record["data"];
    if (
      !Array.isArray(data) ||
      !data.every((gid) => typeof gid === "number")
    ) {
      return null;
    }
    return data;
  }
  return null;
}

export function parseLevelEditorSaveBody(
  body: unknown,
): LevelEditorSaveParseResult {
  const record = asRecord(body);
  if (record === null) {
    return { ok: false, message: "Save body must be an object" };
  }

  const mapUrl = record["mapUrl"];
  if (typeof mapUrl !== "string" || !isLevelMapUrl(mapUrl)) {
    return { ok: false, message: "mapUrl is not a Tiled level path" };
  }

  const json = record["json"];
  const data = tileLayerData(json);
  if (data === null) {
    return { ok: false, message: "json is not a Tiled map with a tile layer" };
  }
  if (!tileDataHasOnlyEditorGids(data)) {
    return {
      ok: false,
      message: "Tile data must use editor GIDs (0–11), not autotile variants",
    };
  }

  return { ok: true, request: { mapUrl, json } };
}
