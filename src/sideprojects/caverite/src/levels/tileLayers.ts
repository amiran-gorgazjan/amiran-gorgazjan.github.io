/** Camera-locked evening sky behind the cave backdrop. */
export const EVENING_PARALLAX_DEPTH = -2;
/** Behind playable tiles; the evening parallax sits further back. */
export const CAVE_BACKDROP_TILE_DEPTH = -1;
export const CAVE_BACKDROP_LAYER_NAME = "cave-backdrop";
/** Above actors/world objects; HUD and the in-game editor start at depth 10. */
export const FOREGROUND_TILE_DEPTH = 8;
export const FOREGROUND_LAYER_NAME = "foreground";
/** In front of grass and vines; foliage particles draw above this. */
export const OVERLAY_TILE_DEPTH = 9;
export const OVERLAY_LAYER_NAME = "overlay";
/**
 * Canopy edges sit at the same depth as the base tile layer (and the normal
 * leaf tiles on it), below the player, grass, and vines — one tilemap layer
 * per direction so edges stack on shared cells. Foliage particles draw above
 * them; HUD and the in-game editor start at depth 10.
 */
export const OUTSIDE_LEAF_TILE_DEPTH = 0;
export const OUTSIDE_LEAF_UP_LAYER_NAME = "outside-leaf-up";
export const OUTSIDE_LEAF_DOWN_LAYER_NAME = "outside-leaf-down";
export const OUTSIDE_LEAF_LEFT_LAYER_NAME = "outside-leaf-left";
export const OUTSIDE_LEAF_RIGHT_LAYER_NAME = "outside-leaf-right";
