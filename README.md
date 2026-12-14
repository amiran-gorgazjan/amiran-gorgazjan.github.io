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
| `src/sideprojects/predator-prey/` | `/sideprojects/predator-prey/` |
| `src/sideprojects/molecular-dynamics-js/` | `/sideprojects/molecular-dynamics-js/` |
| `src/sideprojects/molecular-dynamics/` (TypeScript prototype) | `/sideprojects/molecular-dynamics/` |

Eleventy copies the original Molecular Dynamics demo's `public/` folder. If you edit its JavaScript source, [rebuild its bundle](src/sideprojects/molecular-dynamics-js/README.md#rebuild-the-bundle) before running the site build.

See the [predator–prey benchmarks](benchmarks/predator-prey/README.md) to compare simulation and drawing performance against a Git revision.

## Koobas AI playtester

Run `bun run koobas-ai` with Ollama running locally. See the [playtester guide](tools/koobas-ai/README.md) for Chromium setup, controls, memory and recordings.
