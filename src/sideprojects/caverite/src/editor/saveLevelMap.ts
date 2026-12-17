import { parseLevelEditorSaveBody } from "@/editor/saveRequest";
import { LEVEL_EDITOR_SAVE_PATH } from "@/editor/savePath";

export { LEVEL_EDITOR_SAVE_PATH };

export interface SaveLevelMapRequest {
  readonly mapUrl: string;
  readonly json: unknown;
}

export type SaveLevelMapResult =
  | { readonly ok: true }
  | { readonly ok: false; readonly message: string };

async function messageFromResponse(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body["message"] === "string"
    ) {
      return body["message"];
    }
  } catch {
    // Non-JSON error pages still count as a failed save.
  }
  return `Save failed (${response.status})`;
}

export async function saveLevelMap(
  request: SaveLevelMapRequest,
  fetchImpl: typeof fetch = fetch,
): Promise<SaveLevelMapResult> {
  try {
    const response = await fetchImpl(LEVEL_EDITOR_SAVE_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
    if (!response.ok) {
      return { ok: false, message: await messageFromResponse(response) };
    }
    return { ok: true };
  } catch (error: unknown) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Save failed",
    };
  }
}

export { parseLevelEditorSaveBody };
