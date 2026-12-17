import { fileURLToPath, URL } from "node:url";

import { defineConfig } from "vite";

import { levelEditorSavePlugin } from "./vite-plugins/levelEditorSave.ts";
import { levelsPlugin } from "./vite-plugins/levels.ts";
import { playerSpritesPlugin } from "./vite-plugins/playerSprites.ts";
import { tilesetPlugin } from "./vite-plugins/tileset.ts";

export default defineConfig({
  plugins: [
    levelsPlugin(),
    tilesetPlugin(),
    playerSpritesPlugin(),
    levelEditorSavePlugin(),
  ],
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
});
