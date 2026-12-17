# Editing the PoC levels in Tiled

Open `level1.json` through `level8.json` directly in Tiled 1.10 or newer. Each
map contains an embedded tileset definition whose image is
`../../tilesets/poc-ground.png`; keep that relative path when moving or saving
the map. That PNG is generated from `poc-ground.svg` plus an optional artist
override sheet — see [Tileset art](#tileset-art).

PoC maps: `level1.json`, `level2.json`, `level3.json` (Twin Shafts),
`level4.json` (Offset Zigzag), `level5.json` (Gauntlet), `level6.json`
(Cold Ascent), `level7.json`, and `level8.json`.

## Tileset (local IDs / GIDs with `firstgid` 1)

| GID | Tile |
|---|---|
| 1 | Solid ground / walls |
| 2 | Sign (non-solid) |
| 3 | Upward spikes (non-solid, one-hit kill) |
| 4 | Downward / top spikes (non-solid, one-hit kill) |
| 5 | Left spikes (non-solid, one-hit kill) |
| 6 | Right spikes (non-solid, one-hit kill) |
| 7 | Ice Block (solid; one designer tile for every contact side) |
| 8 | Crumble Block (adjacent tiles activate together) |
| 9 | Metal Scaffolding (solid; same behavior as ground) |
| 10 | Tree trunk (solid; same behavior as ground) |
| 11 | Tree leaves (enterable occupancy; not solid, not grabable) |
| 12 | Ground pipe, top edge (solid; 6px pipe on top, 10px ground below) |
| 13 | Ground pipe, bottom edge (solid; 6px pipe on bottom, 10px ground above) |
| 14 | Ground pipe, left edge (solid; vertical pipe on the left) |
| 15 | Ground pipe, right edge (solid; vertical pipe on the right) |
| 16 | Ground pipe corner, top + left (solid; L-shaped pipe) |
| 22 | Ground pipe corner, top + right (solid; L-shaped pipe) |
| 23 | Ground pipe corner, bottom + left (solid; L-shaped pipe) |
| 24 | Ground pipe corner, bottom + right (solid; L-shaped pipe) |
| 97 | Ground pipe quarter, top-left, ground fill (solid; 6×6 pipe) |
| 98 | Ground pipe quarter, top-right, ground fill |
| 99 | Ground pipe quarter, bottom-right, ground fill |
| 100 | Ground pipe quarter, bottom-left, ground fill |
| 101 | Ground pipe quarter, top-left, air fill (solid; 6×6 pipe, rest empty) |
| 102 | Ground pipe quarter, top-right, air fill |
| 103 | Ground pipe quarter, bottom-right, air fill |
| 104 | Ground pipe quarter, bottom-left, air fill |
| 17 | Grass, full width (runtime foreground only; do not paint on `tiles`) |
| 18 | Vine (runtime foreground only; do not paint on `tiles`) |
| 19 | Grass, left truncated (runtime foreground only) |
| 20 | Grass, right truncated (runtime foreground only) |
| 21 | Grass, both sides truncated (runtime foreground only) |
| 89 | Mushroom, growing up (runtime overlay only) |
| 90 | Mushroom, growing right (runtime overlay only) |
| 91 | Mushroom, growing left (runtime overlay only) |
| 92 | Stone, sitting on the floor (runtime overlay only) |

Ice Blocks use the same GID for floors, walls, ceilings, corners, and interior
tiles. The runtime derives behavior from the side the player touches: top faces
have low acceleration and friction, while side faces cannot be grabbed or used
for a slowed wall slide (wall-jumps still work). Future autotiling can choose
visual variants from neighboring GID 7 tiles without changing level data.

Crumble Blocks use Celeste's timings: standing on one starts a 0.6-second
shake (jumping away after the first 0.2 seconds collapses it immediately), and
climbing one gives a 1-second shake. Unlike Celeste, touching one from any other
side—including from below—starts an unstoppable 0.6-second shake. It then
becomes non-solid, its tiles fall and fade over 0.4 seconds in four staggered
waves, and it returns after 2
seconds once the player is no longer occupying its cells. Four-way-adjacent
GID 8 tiles are one platform.

Ground pipes (GIDs 12–16, 22–24, and 97–104) are ordinary ground solids with a
6px metal pipe. Paint horizontal runs with top (12) and bottom (13), vertical
runs with left (14) and right (15), and turn them with the four L-shaped outer
corners (16, 22–24). Concave turns use a quarter corner: a 6×6 pipe in one
corner, either with ground fill (97–100) or air fill (101–104). The in-game
editor faces the pipe toward air (including ground quarters when exactly one
diagonal is empty) and ⌘/Ctrl+click cycles clockwise from the top through
outer corners, then ground quarters, then air quarters. Pipes count as terrain
for neighboring ground autotiles and seed the cave backdrop like ground, but
keep their fixed pipe visuals.

## Tileset art

The map atlas has two sources and one generated output. Never paint
`poc-ground.png`; `npm run dev`, `npm run build`, and `npm run generate:tileset`
overwrite it.

| File | Role |
|---|---|
| `public/assets/tilesets/poc-ground.svg` | Default pixels (AI-editable) |
| `public/assets/tilesets/poc-ground.overrides.png` | Optional artist sheet, same size as the atlas (variant 0) |
| `public/assets/tilesets/poc-ground.overrides.N.png` | Optional extra looks for the same cells (`N` ≥ 1) |
| `public/assets/tilesets/poc-ground.png` | Merged atlas loaded by Tiled and the game |

A 16×16 cell is claimed when any of its override pixels has alpha ≥ 8. The whole
cell is then copied from that override sheet, including transparent pixels — the
SVG does not show through. Cells that stay fully below that threshold keep the
SVG. Painting only some autotile variants is allowed; in-game terrain can look
half-finished until the rest of the block is claimed.

Numbered sheets add extra paintings of the same atlas cell. The runtime picks
one look per map cell from a hash of the map URL and tile coordinates, so a
given cell always shows the same variant. Only claimed cells on extra sheets
participate; a sheet with no claimed pixels is ignored. Empty `N` gaps are
fine (`overrides.1.png` and `overrides.3.png` pack as banks 1 and 2). Do not
use `overrides.0.png` — variant 0 is `overrides.png`. Override sheets that are
shorter than the SVG (same width) keep stamping the original rows; new SVG rows
stay on the SVG until the artist sheet is grown to match.

If extra looks exist, the generated PNG grows downward by one atlas-height per
packed sheet. Maps that only use GIDs 1–24 can keep `tilecount` 88 and
`imageheight` 176. Ground-pipe quarters (GIDs 97–104) need `tilecount` 104 and
`imageheight` 208 so Phaser can index those cells; the in-game editor expands
the embedded tileset on save. Cosmetic banks and the overlay row at y=176 stay
runtime-only. If Tiled offers to rebuild the tileset from the taller image,
decline.

Crumble overlays use the same atlas cell as the map tile they cover, including
cosmetic variants, so a falling block keeps the look of that cell.

To start painting: generate the PNG, duplicate it to `poc-ground.overrides.png`,
erase every cell you do not want to own (so leftover alpha is below 8), paint
the cells you do, and save a lossless PNG with an alpha channel. Clearing a
claimed cell in the override sheet gives it back to the SVG. For a second look
at the same cell, export another same-size PNG as `poc-ground.overrides.1.png`.

## Layers

The runtime expects these names and shapes:

- `tiles`: an orthogonal tile layer used for display **and** for deriving solids,
  signs, and spikes from GIDs.
- Foreground grass and vines are **not** stored in the map. At load (and whenever
  the in-game editor paints), empty cells get a grass tile when the cell below is
  ground (GID 1) and the cell above is empty, or a vine when the cell above is
  ground and the cell below is empty. Map edges count as empty. Ice, scaffolding,
  ground pipe, tree trunk, tree leaves, crumble, spikes, and signs do not
  grow foliage. Grass
  chooses one of four tufts from the cells at bottom-left and bottom-right of
  the grass: full width when both are standable (ground, ice, scaffolding, tree
  trunk, crumble, or ground pipe), left- or right-truncated when only one side
  is, and narrow when neither is. Map edges are not standable, so edge grass
  truncates. The decorations draw in front of
  the player and other world objects and have no collision.
- Overlay mushrooms and stones are also **not** stored in the map. Mushrooms
  fill empty cells that touch ground below or on either side; stones fill empty
  cells that touch ground below. Neither hangs from a ceiling. One-tile gaps
  can still take a floor overlay (no opposite-air requirement). Each eligible
  cell is 10% mushroom, 10% stone, and 80% empty; a chosen kind with no valid
  mount stays empty. When a mushroom can grow from several faces, one overlay
  direction is chosen at random. Ice, scaffolding, ground pipe, tree trunk,
  tree leaves, crumble, spikes, and signs do not attach overlay decorations. Overlay tiles
  draw in front of grass and vines and do not lean or shed particles.
- `entities`: an object layer containing:
  - one `spawn` rectangle — typically 16×32 (one tile wide, two tiles tall)
    so the origin snaps to the tile grid. The player starts standing at the
    bottom of the rectangle
  - one rectangle object named `goal`
  - optional `sign` objects (with a string `text` property) overlapping sign tiles
  - optional `checkpoint` rectangles — typically 16×32 so the origin snaps
    to the tile grid. Touching one updates the respawn to a standing player
    at the bottom of the rectangle; death (spikes or falling out of the
    world) returns there
  - optional 16x16 rectangle objects with the `Enemy` class. Each enemy needs an
    object-reference property named `route` targeting a polyline on this layer.
  - optional `manholeCover` rectangles — 32×8 (two tiles wide, half a tile
    tall). Thin solid lids: walk, run, roll, and jump on top; any dash with
    an up/down component (including diagonals) passes through from above or
    below and spins the lid twice (~0.45s, visual only).

## Enemy patrols

The editor rectangle marks the enemy's lower 16x16 square. At runtime its lethal
body extends 6 pixels above that square, making the full body 16x22. Draw the
linked route from the center of the lower square and add as many polyline
vertices as needed.

Route vertices do not need exact pixel placement. The runtime snaps every
vertex to the center of its containing tile before the enemy starts moving.
Enemies begin at the first normalized vertex, move along every segment at 50
pixels per second, wait for 2 seconds at every vertex (including the first), and
reverse through the route at both ends. They collide with terrain and stop if a
solid blocks the next vertex. Touching an enemy kills the player, and every
patrol resets when the player respawns.

Keep tiles square and leave the map finite. Paint ordinary solid terrain with
ground, Metal Scaffolding, tree trunk (GIDs 1, 9, and 10), or ground pipe
(GIDs 12–16, 22–24, and 97–104);
Ice Blocks (GID 7) are also solid
but alter player movement. Tree leaves (GID 11) are not solid: the player
enters them from any side (including falling into the first leaf), occupies
them with a crouch-sized hitbox, and moves eight-way at a speed between
crouch and run. Dash, roll, crouch, and grab do not work inside; leaving
keeps the occupancy velocity. Spike tiles (GIDs 3–6) should sit in empty cells
against floors, ceilings, or walls and are **not** solid. Match orientation to
the surface: upward on floors, downward under ceilings, left/right on vertical
walls.

Wall-jump shafts: paint every wall, floor, and exit lip on `tiles`. A side exit
is a two-tile opening (the standing player is 22px, taller than one 16px tile)
between separate lower and upper wall columns.

In Phaser, preload a map with `load.tilemapTiledJSON` and the image with
`load.image`. Then use `createLevelFromTilemapCache(scene, mapKey)` for typed
gameplay data and `addTilemapDisplay(scene, { mapKey, textureKey })` to render
the shared `tiles` layer.
