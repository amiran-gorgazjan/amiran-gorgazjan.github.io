# Caverite

A greenfield Phaser 3 game built with Vite and strict TypeScript.

## Setup

```sh
npm install
npm run dev
```

Open the local URL printed by Vite.

## How to play

Choose any of the six levels with Up/Down and Enter, or click an option. Use
the arrow keys for movement: Left/Right currently run, while
Up/Down aim dashes. Hold toward a wall while airborne to slide down it more
slowly, or hold Z at the same time to grab the wall at the cost of stamina.
Press C to jump or wall-jump. Press X to dash in any of eight arrow-key
directions; with no direction held, the player dashes in their facing
direction. One dash is available until the player touches the ground. Reach
the green goal to advance through the sequence; completing Level 6 returns to
the menu with a win message. Press Escape during a level to return to the menu.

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
