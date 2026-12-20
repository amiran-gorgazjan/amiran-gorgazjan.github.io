# amiran-gorgazjan.github.io

## Development

```sh
bun install
bun run dev
```

Open [localhost:8081](http://localhost:8081/) or the URL printed by Eleventy if the port is busy.

Run `bun run build` to update the site files in `docs/`.

## Side projects

Edit the demos in `src/sideprojects/`. The site build writes their files to `docs/sideprojects/`.

| Source folder | Site URL |
| --- | --- |
| `src/sideprojects/two-rivers/` | `/sideprojects/two-rivers/` |
| `src/sideprojects/caverite/` | `/sideprojects/caverite/` |
| `src/sideprojects/predator-prey/` | `/sideprojects/predator-prey/` |
| `src/sideprojects/molecular-dynamics-js/` | `/sideprojects/molecular-dynamics-js/` |
| `src/sideprojects/molecular-dynamics/` (TypeScript prototype) | `/sideprojects/molecular-dynamics/` |

Eleventy copies the original Molecular Dynamics demo's `public/` folder. If you edit its JavaScript source, [rebuild its bundle](src/sideprojects/molecular-dynamics-js/README.md#rebuild-the-bundle) before running the site build.

See the [predator–prey benchmarks](benchmarks/predator-prey/README.md) to compare simulation and drawing performance against a Git revision.

### Two Rivers

The Three.js game ships as a checked-in standalone build. Install once with
`cd src/sideprojects/two-rivers && bun install --frozen-lockfile`. From the
repository root, use `bun run build-two-rivers` after edits and
`bun test src/sideprojects/two-rivers` to check the simulation.

### Caverite

The site serves the checked-in game build. After editing the game, run
`npm ci --prefix src/sideprojects/caverite` once and `bun run build-caverite`
to refresh `docs/sideprojects/caverite/`. Run `npm --prefix src/sideprojects/caverite run dev`
for the local level editor.

### Desktop windows

Register a same-origin app with a `data-group="run"` link in
`src/_includes/dialogs.njk`. Links to that URL anywhere in the workspace
open or focus one window. Modified clicks still open the standalone page.
The window manager in `src/desktop.js` keeps minimized frames mounted and
sends `desktop:minimize` and `desktop:restore` messages so apps can pause.
Closing a window or navigating to another page ends the session.

Run `node tests/desktop.mjs` after building the site to exercise the windows
in Playwright Chromium.

## Koobas AI playtester

Run `bun run koobas-ai` with Ollama running locally. See the [playtester guide](tools/koobas-ai/README.md) for Chromium setup, controls, memory and recordings.
