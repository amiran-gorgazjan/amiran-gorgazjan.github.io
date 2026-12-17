import { mkdir, rename, writeFile } from "node:fs/promises";
import { dirname, relative, resolve, sep } from "node:path";

import type { IncomingMessage, ServerResponse } from "node:http";
import type { Plugin } from "vite";

import { createEmptyLevelMap } from "../src/editor/emptyLevelMap.ts";
import { levelMapRelativePath } from "../src/editor/mapUrl.ts";
import { nextLevelMapUrl } from "../src/editor/nextLevelFile.ts";
import { parseLevelEditorSaveBody } from "../src/editor/saveRequest.ts";
import {
  LEVEL_EDITOR_CREATE_PATH,
  LEVEL_EDITOR_SAVE_PATH,
} from "../src/editor/savePath.ts";
import { generateLevels, listLevelFiles } from "./levels.ts";

const LEVEL_FILE_PATTERN = /^chapter-\d+\/level\d+\.json$/;
const CREATE_ATTEMPTS = 8;

export function resolveLevelMapFilePath(
  projectRoot: string,
  mapUrl: string,
): string | null {
  const relativePath = levelMapRelativePath(mapUrl);
  if (relativePath === null) {
    return null;
  }

  const mapsDirectory = resolve(projectRoot, "public/assets/maps");
  const resolved = resolve(mapsDirectory, relativePath);
  const normalized = relative(mapsDirectory, resolved).split(sep).join("/");
  if (!LEVEL_FILE_PATTERN.test(normalized)) {
    return null;
  }
  return resolved;
}

function isErrnoCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

export async function writeNextEmptyLevelMap(
  projectRoot: string,
): Promise<{ readonly mapUrl: string; readonly filePath: string }> {
  const mapsDirectory = resolve(projectRoot, "public/assets/maps");
  const json = `${JSON.stringify(createEmptyLevelMap(), null, 2)}\n`;

  for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt += 1) {
    const existing = await listLevelFiles(mapsDirectory);
    const mapUrl = nextLevelMapUrl(existing);
    const filePath = resolveLevelMapFilePath(projectRoot, mapUrl);
    if (filePath === null) {
      throw new Error("Next level path is not a Tiled level path");
    }

    try {
      await mkdir(dirname(filePath), { recursive: true });
      await writeFile(filePath, json, { encoding: "utf8", flag: "wx" });
      return { mapUrl, filePath };
    } catch (error: unknown) {
      if (isErrnoCode(error, "EEXIST")) {
        continue;
      }
      throw error;
    }
  }

  throw new Error("Could not allocate a new level file");
}

async function readJsonBody(request: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = [];
  for await (const chunk of request) {
    chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
  }
  const raw = Buffer.concat(chunks).toString("utf8");
  if (raw.length === 0) {
    return undefined;
  }
  return JSON.parse(raw) as unknown;
}

function sendJson(
  response: ServerResponse,
  status: number,
  body: {
    readonly ok?: boolean;
    readonly message?: string;
    readonly mapUrl?: string;
  },
): void {
  response.statusCode = status;
  response.setHeader("Content-Type", "application/json");
  response.end(JSON.stringify(body));
}

async function handleSave(
  request: IncomingMessage,
  response: ServerResponse,
  projectRoot: string,
): Promise<void> {
  const parsed = parseLevelEditorSaveBody(await readJsonBody(request));
  if (!parsed.ok) {
    sendJson(response, 400, { message: parsed.message });
    return;
  }

  const filePath = resolveLevelMapFilePath(projectRoot, parsed.request.mapUrl);
  if (filePath === null) {
    sendJson(response, 400, { message: "mapUrl is not a Tiled level path" });
    return;
  }

  const temporaryPath = `${filePath}.tmp`;
  await writeFile(
    temporaryPath,
    `${JSON.stringify(parsed.request.json, null, 2)}\n`,
    "utf8",
  );
  await rename(temporaryPath, filePath);
  sendJson(response, 200, { ok: true });
}

async function handleCreate(
  response: ServerResponse,
  projectRoot: string,
): Promise<void> {
  const { mapUrl } = await writeNextEmptyLevelMap(projectRoot);
  try {
    await generateLevels({ root: projectRoot });
  } catch {
    // The map file is already on disk; the catalog refresh retries on next boot.
  }
  sendJson(response, 200, { ok: true, mapUrl });
}

export function levelEditorSavePlugin(): Plugin {
  return {
    name: "level-editor-save",
    configureServer(server): void {
      server.middlewares.use(async (request, response, next) => {
        const url = request.url ?? "";
        const path = url.split("?")[0];
        const isSave = path === LEVEL_EDITOR_SAVE_PATH;
        const isCreate = path === LEVEL_EDITOR_CREATE_PATH;
        if (!isSave && !isCreate) {
          next();
          return;
        }
        if (request.method !== "POST") {
          sendJson(response, 405, { message: "POST required" });
          return;
        }

        try {
          if (isCreate) {
            await handleCreate(response, server.config.root);
            return;
          }
          await handleSave(request, response, server.config.root);
        } catch (error: unknown) {
          if (error instanceof SyntaxError) {
            sendJson(response, 400, { message: "Invalid JSON" });
            return;
          }
          sendJson(response, 500, {
            message: error instanceof Error ? error.message : "Request failed",
          });
        }
      });
    },
    handleHotUpdate({ file, server }): [] | undefined {
      const mapsDirectory = resolve(server.config.root, "public/assets/maps");
      const relativePath = relative(mapsDirectory, file).split(sep).join("/");
      if (LEVEL_FILE_PATTERN.test(relativePath)) {
        return [];
      }
      return undefined;
    },
  };
}
