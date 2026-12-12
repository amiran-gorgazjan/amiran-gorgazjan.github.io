# Predator–prey benchmarks

Run from the repository root with Node 20+, Git and Chrome installed. Set `CHROME` to the browser executable if needed. No extra npm packages are required.

```sh
node --test benchmarks/predator-prey/benchmark.test.mjs benchmarks/predator-prey/experiments/verify.test.mjs
node benchmarks/predator-prey/experiments/check-gpu.mjs
node benchmarks/predator-prey/run.mjs ccdf65f 30 46291 > /tmp/predator-prey.json
node -e 'console.table(require("/tmp/predator-prey.json").results)'
node benchmarks/predator-prey/profile.mjs > /tmp/predator-prey-profile.json
```

The optional arguments are a trusted Git baseline, pair count and integer order seed. Defaults are `70bd529` (before the optimization), 30 and 12345. For a quick check of a new working tree against the current commit, use `node benchmarks/predator-prey/run.mjs HEAD 3 42`. Use a full checkout containing the baseline and fixture revision `ccdf65f`. Both versions run locally inside the same temporary Chrome profile. The report includes the baseline commit, working tree script hash including the fixture, machine and browser, workloads, trial order, final populations and paired timings.

See the [isolated CPU and WebGL experiments](experiments/README.md) for individual changes measured against `ccdf65f`.

## Combined production changes

The commands above measure the current simulation against `ccdf65f`, before dense scent fields, specialized neighbor searches and WebGL 2. The following run used Chrome 158 on an Apple M1 Max via ANGLE Metal. Times are medians in milliseconds per operation. Speedups are medians of paired ratios.

| Width | Metric | Before | After | Speedup (95% interval) | Holm p |
| --- | --- | ---: | ---: | ---: | ---: |
| 300 | Frame | 2.290 | 1.670 | 1.36× (1.35–1.42) | <0.001 |
| 300 | Step | 1.473 | 1.035 | 1.41× (1.39–1.45) | <0.001 |
| 300 | Terrain | 0.273 | 0.112 | 2.45× (2.41–2.47) | <0.001 |
| 300 | Animals | 0.193 | 0.076 | 2.53× (2.47–2.61) | <0.001 |
| 300 | Sample | 3.110 | 3.230 | 0.95× (0.92–0.98) | 0.005 |
| 600 | Frame | 9.005 | 6.108 | 1.47× (1.45–1.50) | <0.001 |
| 600 | Step | 5.880 | 4.268 | 1.37× (1.34–1.43) | <0.001 |
| 600 | Terrain | 1.148 | 0.508 | 2.27× (2.22–2.34) | <0.001 |
| 600 | Animals | 0.883 | 0.313 | 2.80× (2.68–2.88) | <0.001 |
| 600 | Sample | 9.500 | 10.000 | 0.95× (0.88–1.01) | 0.185 |

The combined frame metric includes the cost of history sampling. The small-map sampling microbenchmark slowed by 5.3%. The large-map sample change was inconclusive. The full serialized world at tick 2,020 matched the previous implementation on both sizes.

The live view uses WebGL 2. Canvas 2D handles replay, lineage selection, animal inspection, unavailable WebGL and lost contexts. The benchmark requires WebGL 2 for the accelerated path. The GPU check compares all 21 states from ticks 2,000 to 2,020. Animal pixels matched exactly. The float32 terrain shader changed five pixels on the small map and sixteen on the large map over the entire replay, by up to two channel levels out of 255. The simulation still uses double precision.

## Default workload at tick 2,000

The first run evolves both maps using the simulation at `ccdf65f` with seed 12345. Each world starts with the default terrain and one rabbit at the center. Foxes emerge by mutation. The generator samples at tick zero and every ten ticks, as in the demo. World generation, restoring, and profile counters are outside the timed regions.

The runner caches compressed JSON in `benchmarks/predator-prey/cache/` and reuses it on subsequent runs. It records full precision terrain, ordered animals, shared ancestry, lineage counters, waste, pending births, ID sequence, PRNG state and the cached random table. It reconstructs occupancy and scent. Earlier replay images and chart history are omitted because they do not influence evolution. On generation, the runner compares the full serialized state at tick 2,010 after restoration against an uninterrupted run. Both must match before the cache is saved. The timing report identifies each checkpoint by SHA-256.

| Metric | Measurement | 300 × 150 batch | 600 × 300 batch |
| --- | --- | ---: | ---: |
| terrain | Draw vegetation at tick 2,000 | 96 | 24 |
| animals | Draw the overlay at tick 2,000 | 96 | 24 |
| step | Advance grass, creatures and waste through tick 2,020 | 20 | 20 |
| frame | Restore tick 2,000, then advance and draw, sampling at 2,010 and 2,020 | 20 | 20 |
| sample | Record a history snapshot of the final world | 5 | 1 |

The drawing microbenchmarks redraw a fixed state. Use **frame** to evaluate the effect on a changing world. The integrated comparisons include one synchronous pixel read per rendered layer at each batch boundary on both sides to wait for completion. They exclude fixture creation, full pixel comparisons, DOM controls, history chart rendering, scheduling, compositing and display refresh. They measure elapsed work in headless Chrome, not displayed FPS.

## Interpreting a run

Four warm-up pairs per workload are discarded. Each measured pair replays the same saved random stream for that size in pseudorandom baseline-first or candidate-first order. The order seed does not change the evolved worlds. The 30 pairs measure timing variation on one trajectory per size. They do not measure variation across independently evolved populations. One observation is the mean time per operation within a batch. Keep the machine idle, choose the sample size before running, and use fresh seeds for confirmation after tuning.

The report gives median times and the median **paired** baseline/candidate ratio. A ratio above 1 favors the candidate. `interval` is a pointwise 95% order-statistic interval for the median ratio, or null for too few pairs. The exact two-sided paired sign test asks whether wins and losses are equally likely, ignoring ties. Use `adjustedP < 0.05` for significance after Holm correction across all ten tests. This assumes independent pair signs under the null. Runs share a browser and machine, so repeat across sessions and devices before generalizing.

## Earlier Canvas 2D results

Apple M1 Max, headless Chrome 158, 30 measured pairs per size, order seed 12345. The comparison is between `70bd529` and `ccdf65f`. The table shows milliseconds per operation and paired speedup. The benchmark changes themselves do not alter the demo.

| Width | Metric | Before | After | Speedup (95% interval) | Holm p |
| --- | --- | ---: | ---: | ---: | ---: |
| 300 | Frame | 3.043 | 2.260 | 1.35× (1.31–1.39) | <0.001 |
| 300 | Step | 1.980 | 1.465 | 1.36× (1.32–1.41) | <0.001 |
| 300 | Terrain | 0.280 | 0.269 | 1.04× (1.03–1.06) | <0.001 |
| 300 | Animals | 0.189 | 0.171 | 1.02× (0.99–1.10) | 0.401 |
| 300 | Sample | 5.170 | 3.130 | 1.65× (1.56–1.69) | <0.001 |
| 600 | Frame | 13.690 | 9.213 | 1.49× (1.45–1.59) | <0.001 |
| 600 | Step | 9.355 | 5.995 | 1.56× (1.52–1.59) | <0.001 |
| 600 | Terrain | 1.085 | 1.146 | 0.95× (0.93–0.97) | <0.001 |
| 600 | Animals | 0.788 | 0.771 | 0.96× (0.92–1.19) | 0.401 |
| 600 | Sample | 19.250 | 9.900 | 1.94× (1.83–2.05) | <0.001 |

Both evolved maps have animals across most rows. Overlay timings were inconclusive for both sizes. Terrain drawing regressed on the large map even though combined frames improved.

### Neighbor search

`profile.mjs` uses the Node V8 CPU sampler on the current working tree, separately from Chrome timing. It warms five batches, then samples 40 replays of ticks 2,001–2,020. The denominator is samples whose stack includes `stepWorld`. Inclusive counts include callees and overlap across functions. A separate untimed replay counts inspected offsets by search type. Counts below are per tick averages or percentages over those 20 ticks.

| Measure | 300 × 150 | 600 × 300 |
| --- | ---: | ---: |
| Rabbits / foxes at tick 2,000 | 2,694 / 1,255 | 8,267 / 5,442 |
| CPU samples in `getFreePosition`, inclusive | 46.0% | 43.1% |
| Searches per tick | 3,842 | 11,792 |
| Neighbors checked per tick | 23,375 | 71,778 |
| Searches checking all eight | 61.8% | 62.0% |
| Fox movement searches without scent or adjacent prey | 57.8% | 61.8% |
| Rabbit movement searches repeating a grazing search without scent | 20.6% | 12.4% |

## Synthetic workloads (optional)

Pass `--synthetic` to reproduce the original workload with a different world seed per pair. The checks on final simulation and canvas output apply to both modes.

Each trial starts with a new seeded world. The colony uses an 81 × 61 patch centered in a 300 × 150 habitat. The mixed population covers the full 600 × 300 map. The populated region includes barriers, depleted grass, varied toughness, rabbits and foxes of different ages and energies. Both versions use identical random streams, including the cached movement table. The runner stops on differences in final random state, terrain, ordered animal IDs, positions, ages, energy, trait histograms, recorded cell indices or either canvas's pixels.

| Metric | Milliseconds per operation | Colony batch | Mixed batch |
| --- | --- | ---: | ---: |
| step | Advance grass, creatures and waste | 32 | 8 |
| terrain | Draw the resulting terrain on a real Canvas 2D context | 96 | 24 |
| animals | Draw the same population on the overlay | 96 | 24 |
| frame | Continue advancing the world and drawing both layers, sampling history every tenth tick | 30 | 10 |
| sample | Record a history snapshot of the final world | 5 | 1 |

### Earlier synthetic reference run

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

The world now uses double-precision terrain columns and marks deaths for a single stable compaction per species. Canvas 2D reuses identical terrain colors and recorded tones. The overlay clears and uploads only the vertical span occupied across consecutive frames. This helps a localized colony. On the mixed map that span often covers the entire canvas, and the isolated animal result is inconclusive. The mixed frame time also remains above the 16.7 ms budget for 60 Hz. This earlier run used Canvas 2D throughout.
