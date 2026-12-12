# Predator–prey benchmarks

Run from the repository root with Node 20+, Git and Chrome installed. Set `CHROME` to the browser executable if needed. No extra npm packages are required.

```sh
node --test benchmarks/predator-prey/benchmark.test.mjs
node benchmarks/predator-prey/run.mjs > /tmp/predator-prey.json
node -e 'console.table(require("/tmp/predator-prey.json").results)'
```

The optional arguments are a trusted Git baseline, pair count and integer seed. Defaults are `70bd529` (before the optimization), 30 and 12345. For a quick check of a new working tree against its parent revision, use `node benchmarks/predator-prey/run.mjs HEAD 3 42`. Use a full checkout containing the baseline. Both versions run locally inside the same temporary Chrome profile. The report includes the baseline commit, working tree script hash including the fixture, machine and browser, workloads, trial order, final populations and paired timings.

## Workloads

Each trial starts with a new seeded world. The colony uses an 81 × 61 patch centered in a 300 × 150 habitat. The mixed population covers the full 600 × 300 map. The populated region includes barriers, depleted grass, varied toughness, rabbits and foxes of different ages and energies. Both versions use identical random streams, including the cached movement table. The runner stops on differences in final random state, terrain, ordered animal IDs, positions, ages, energy, trait histograms, recorded cell indices or either canvas's pixels.

| Metric | Milliseconds per operation | Colony batch | Mixed batch |
| --- | --- | ---: | ---: |
| step | Advance grass, creatures and waste | 32 | 8 |
| terrain | Draw the resulting terrain on a real Canvas 2D context | 96 | 24 |
| animals | Draw the same population on the overlay | 96 | 24 |
| frame | Continue advancing the world and drawing both layers, sampling history every tenth tick | 30 | 10 |
| sample | Record a history snapshot of the final world | 5 | 1 |

The drawing microbenchmarks redraw a fixed state. Use **frame** to evaluate the effect on a changing world. Timings include canvas writes and exclude fixture creation, pixel readback, DOM controls, history chart rendering, scheduling, compositing and display refresh. These are main-thread timings in headless Chrome. They cannot establish display FPS or compare GPU completion times.

## Interpreting a run

Four warm-up pairs per workload are discarded. Each subsequent pair uses a distinct seed and pseudorandom baseline-first or candidate-first order. One observation is the mean time per operation within a batch. Keep the machine idle, choose the sample size before running, and use fresh seeds for confirmation after tuning.

The report gives median times and the median **paired** baseline/candidate ratio. A ratio above 1 favors the candidate. `interval` is a pointwise 95% order-statistic interval for the median ratio, or null for too few pairs. The exact two-sided paired sign test asks whether wins and losses are equally likely, ignoring ties. Use `adjustedP < 0.05` for significance after Holm correction across all ten tests. This assumes independent pair signs under the null. Runs share a browser and machine, so repeat across sessions and devices before generalizing.

## Reference run

Apple M1 Max, headless Chrome 158, baseline `70bd529`, 30 measured pairs per scenario, seed 12345. Both canvas layers and the simulated state passed the comparisons in every pair. Times below are medians in milliseconds. Speedups use paired ratios, so they can differ from the ratio of the two medians.

| Habitat | Metric | Before | After | Speedup (95% interval) | Holm p |
| --- | --- | ---: | ---: | ---: | ---: |
| Colony | Frame | 1.785 | 1.270 | 1.38× (1.36–1.40) | <0.001 |
| Colony | Step | 0.534 | 0.406 | 1.31× (1.29–1.34) | <0.001 |
| Colony | Terrain | 0.190 | 0.105 | 1.80× (1.79–1.81) | <0.001 |
| Colony | Animals | 0.113 | 0.070 | 1.54× (1.45–1.60) | <0.001 |
| Colony | Sample | 3.160 | 1.750 | 1.81× (1.74–1.90) | <0.001 |
| Mixed | Frame | 24.580 | 18.665 | 1.28× (1.25–1.33) | <0.001 |
| Mixed | Step | 8.988 | 6.525 | 1.37× (1.32–1.43) | <0.001 |
| Mixed | Terrain | 1.017 | 0.802 | 1.27× (1.17–1.30) | <0.001 |
| Mixed | Animals | 1.167 | 1.315 | 0.92× (0.83–1.02) | 0.265 |
| Mixed | Sample | 34.500 | 25.000 | 1.35× (1.26–1.51) | <0.001 |

The world now uses double-precision terrain columns and marks deaths for a single stable compaction per species. Canvas 2D reuses identical terrain colors and recorded tones. The overlay clears and uploads only the vertical span occupied across consecutive frames. This helps a localized colony. On the mixed map that span often covers the entire canvas, and the isolated animal result is inconclusive. The mixed frame time also remains above the 16.7 ms budget for 60 Hz. WebGL was not tested.
