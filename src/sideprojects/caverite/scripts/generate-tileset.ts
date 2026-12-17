import { fileURLToPath } from "node:url";

import { generateTileset } from "../vite-plugins/tileset.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

await generateTileset({ root });
