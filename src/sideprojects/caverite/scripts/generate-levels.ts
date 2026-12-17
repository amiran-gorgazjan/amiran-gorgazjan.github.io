import { fileURLToPath } from "node:url";

import { generateLevels } from "../vite-plugins/levels.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

await generateLevels({ root });
