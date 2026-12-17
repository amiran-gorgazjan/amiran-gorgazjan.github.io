import type { Plugin } from "vite";

import { generatePlayerSprites } from "./generatePlayerSprites.ts";

export { generatePlayerSprites } from "./generatePlayerSprites.ts";

export function playerSpritesPlugin(): Plugin {
  return {
    name: "generate-player-sprites",
    enforce: "pre",
    async configResolved(resolvedConfig): Promise<void> {
      await generatePlayerSprites({ root: resolvedConfig.root });
    },
  };
}
