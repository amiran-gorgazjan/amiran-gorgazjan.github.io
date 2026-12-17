import { isLevelMapUrl } from "@/editor/mapUrl";
import { LEVEL_EDITOR_CREATE_PATH } from "@/editor/savePath";

export { LEVEL_EDITOR_CREATE_PATH };

export type CreateLevelMapResult =
  | { readonly ok: true; readonly mapUrl: string }
  | { readonly ok: false; readonly message: string };

function asRecord(value: unknown): Record<string, unknown> | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return null;
  }
  return value as Record<string, unknown>;
}

function mapUrlFromBody(body: unknown): string | null {
  const record = asRecord(body);
  const mapUrl = record?.["mapUrl"];
  return typeof mapUrl === "string" && isLevelMapUrl(mapUrl) ? mapUrl : null;
}

function messageFromBody(body: unknown, status: number): string {
  const record = asRecord(body);
  const message = record?.["message"];
  if (typeof message === "string" && message.length > 0) {
    return message;
  }
  return `Create failed (${status})`;
}

export async function createLevelMap(
  fetchImpl: typeof fetch = fetch,
): Promise<CreateLevelMapResult> {
  try {
    const response = await fetchImpl(LEVEL_EDITOR_CREATE_PATH, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      body = undefined;
    }
    if (response.ok) {
      const mapUrl = mapUrlFromBody(body);
      if (mapUrl === null) {
        return { ok: false, message: "Create did not return a Tiled level path" };
      }
      return { ok: true, mapUrl };
    }
    return { ok: false, message: messageFromBody(body, response.status) };
  } catch (error: unknown) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "Create failed",
    };
  }
}
