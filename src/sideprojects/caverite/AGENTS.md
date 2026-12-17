This project is planned to be a competitive multiplayer platformer. The game mechanics are heavily inspired by Celeste. The reference code for the Celeste Player movement is in `docs/Player-Celeste-Reference.cs` if needed. Unless mentioned otherwise, the reference can be used as a basis.

One major difference is that Celeste is using a 8x8 tilesize, whereas this project is using 16x16 tilesizes. Relevant sized and magnitudes should be adjusted as such.

This project is planned to be a competitive multiplayer platformer. The game mechanics are heavily inspired by Celeste. The reference code for the Celeste Player movement is in `docs/Player-Celeste-Reference.cs` if needed. Unless mentioned otherwise, the reference can be used as a basis.

One major difference is that Celeste is using a 8x8 tilesize, whereas this project is using 16x16 tilesizes. Relevant sized and magnitudes should be adjusted as such.

The map atlas default is `public/assets/tilesets/poc-ground.svg`. Do not edit `poc-ground.overrides.png`, `poc-ground.overrides.N.png` (artist), generated `poc-ground.png`, or `src/levels/tilesetVariants.generated.ts`. To return a cell to the SVG, the override cell must be cleared so every pixel has alpha below 8. Extra looks for the same cell go in `poc-ground.overrides.1.png`, `.2.png`, and so on.

The player sprite sheet is drawn procedurally from a skeletal rig. Poses live in `vite-plugins/playerSpritePoses.ts` and drawing primitives in `vite-plugins/playerSpriteRig.ts`; edit those, then run `npm run generate:sprites`. Do not edit generated `public/assets/characters/player.png` or `src/player/playerSprites.generated.ts`. `npm run preview:sprites [out.png] [scale] [animation...]` renders a scaled sheet with hitbox overlays for inspection.