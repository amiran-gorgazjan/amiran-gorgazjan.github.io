import { fileURLToPath } from "node:url";

import { generatePlayerSprites } from "../vite-plugins/playerSprites.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

await generatePlayerSprites({ root });
