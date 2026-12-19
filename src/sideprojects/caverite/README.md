# Caverite

A greenfield Phaser 3 game built with Vite and strict TypeScript.

## Setup

```sh
npm install
npm run dev
```

Open the local URL printed by Vite.

## How to play

Use Left/Right to choose a chapter, Up/Down to select a level, and Enter
to play. You can also click a level. Esc returns to the current selection.
Touch blue checkpoints to set your respawn and reach the green exit to
advance. Each chapter ends at the menu.

### Chapter 1 · The Timber Line

- **1–3** — Run with the arrows and jump with C. Hold Down to crawl or
  roll under roots at speed. Learn the spike timing on broken stumps.
- **4–7** — Aim X with the arrows for an eight-way dash. Land to recharge.
  Hold toward a wall to slide, tap C to kick off, or hold Z against the
  wall and climb with Up/Down. Rest on a ledge to refill stamina.
- **8–10** — Steer through leaves with the arrows. Keep moving on crumbling
  blocks. Tap C during a roll to launch with momentum. Ice walls allow kicks
  but prevent grabbing.
- **11–13** — Dash down onto springs for height. Dash vertically through
  manhole covers. Carry each key to its door.
- **14–16** — Watch patrols from inside leaves, cross behind guards, or
  take a maintenance duct. On open runways, jump during a horizontal or
  downward-diagonal ground dash for a faster route.
- **17–20** — Combine the techniques on multi-floor infiltration routes.
  The Last Seed leads from the vault back to the treetops.

Chapters 100 and 101 preserve the two original sets of test maps.

## Autonomous playtesting

With `npm run dev` running, open `/audit.html#20` to inspect The Last Seed.
Choose a section bar to watch the simplest route found for that crossing.
The gold trajectory follows the selected route. Choose another route for a
blue comparison, scrub the timeline, or select a checkpoint to inspect the
approach and restart separately. Open `/?replay` for the speedrunner or
`/?replay=explorer` to watch every checkpoint in Phaser. Use `/?replay=simplest` for the
lowest-scoring complete runs, including any shortcuts.

For a quick check while editing, run `npm run playtest:complexity -- 20`.
To regenerate the [progression results](playtests/audit/progression.csv),
run `npm run playtest` followed by
`npm run playtest:audit`. The [playtest guide](playtests/README.md)
covers the [lesson definitions](src/agent/audit/chapter.ts), real-scene
verification, [route statistics](playtests/audit/summary.csv) and AI controls.

## Editing levels

The Tiled maps live in `public/assets/maps/`. See
[`public/assets/maps/README.md`](public/assets/maps/README.md) for the required
layer and entity names, tileset GIDs, and how to paint override tiles on top of
the generated atlas.

## Checks

```sh
npm run build
npm test
npm run jscpd
npm run lint
```

`npm run generate:tileset` rasterizes `public/assets/tilesets/poc-ground.svg`
and stamps claimed cells from `poc-ground.overrides.png` (and optional
`poc-ground.overrides.N.png` variant sheets) into `poc-ground.png`. Dev and
production builds run that step automatically.

Use `npm run test:watch` during development and `npm run preview` to serve the
production build locally.

## Deploy

Production is a Cloudflare Worker with static assets at
[caverite.kvintessents.workers.dev](https://caverite.kvintessents.workers.dev).

```sh
npm run deploy
```

To record and compare the deterministic enemy-vision performance suite, run
`npm run benchmark:enemy-vision -- record` before a change and
`npm run benchmark:enemy-vision -- compare` afterward. See
[`docs/performance/enemy-vision-hypotheses.md`](docs/performance/enemy-vision-hypotheses.md)
for the fixture and measurement protocol.

## Conventions

- Import source modules through the `@/` alias, which points to `src/`.
- Scene keys are exposed as each scene class's static `KEY` property.
- Keep gameplay systems under their matching `src/physics`, `src/player`, and
  `src/levels` modules.
