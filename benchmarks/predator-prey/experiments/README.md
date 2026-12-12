# Isolated performance experiments

Each prototype runs inside the benchmark. The live demo is unchanged. The comparison used the working tree at `ccdf65f` against the same revision with one change enabled. Chrome 158 used the M1 Max GPU via ANGLE Metal. Both maps replayed ticks 2,001–2,020 from the saved checkpoint for 30 randomized pairs after four warm-ups.

## Measured change in elapsed time

Negative percentages mean less time. Values are calculated from the median paired baseline/candidate speedup. A dagger (†) marks inconclusive comparisons after Holm correction across all 52 measured outcomes, including the ancillary timings. All other entries had adjusted p < 0.05. Each row has its own baseline. Effects cannot be added.

| Prototype | Step 300 | Step 600 | Frame 300 | Frame 600 |
| --- | ---: | ---: | ---: | ---: |
| Specialized searches | −9.7% | −11.0% | −5.5% | −5.5% |
| Flat grids and neighbor table | −16.1% | −6.3% † | −9.2% | +1.1% † |
| Reuse grazing search | −3.1% † | −2.8% † | −3.5% | +0.3% † |
| Dense scent arrays | −23.2% | −21.1% | −15.5% | −14.1% |
| WebGL 2 with float terrain | — | — | −7.4% | −15.9% |
| WebGL 2 with exact terrain colors | — | — | −1.4% † | −10.5% |

| Drawing time | Terrain 300 | Terrain 600 | Animals 300 | Animals 600 |
| --- | ---: | ---: | ---: | ---: |
| WebGL 2 with float terrain | −54.7% | −53.3% | −60.1% | −63.5% |
| WebGL 2 with exact terrain colors | +1.1% † | +4.4% † | −61.0% | −64.2% |

**Dense scent arrays** gave the most consistent CPU improvement. They replace map entries and owner lists with per-cell counts and a single owner or mixed-owner marker. This takes 12 bytes per cell. Specialized searches avoid generic scoring for unscented moves. Foxes look for prey in forward order and find the fallback cell in reverse order. The reuse experiment carries a rabbit's previous grazing candidate into an unscented move during the same turn.

The flat-grid prototype uses contiguous double-precision terrain, flat occupancy arrays and eight precomputed neighbor IDs per cell. The table costs 32 bytes per cell. Construction happens during restore, outside timing. Applying this approach to editable worlds would require refreshing affected neighbors after barrier changes. All four CPU variants matched the full serialized simulation state at tick 2,020 for both fixtures.

**WebGL** draws animal markers as point sprites. The float shader computes terrain colors from uploaded energy and toughness. Across 21 states per map, five terrain pixels differed on the small map and 16 on the large map. The largest channel differences were 1 and 2 out of 255 respectively. The exact version computes the original tone indices on the CPU and uploads a 16-bit texture. All pixels matched for that version. Both animal layers matched exactly.

GPU comparisons reuse canvases on both sides and include one synchronous pixel read per layer at each timed batch boundary to wait for completion. The float experiment permits up to two terrain pixel differences per checked endpoint and two levels per channel. All other comparisons require exact pixels. The separate visual check examines every state. The prototypes cover the default live view, excluding inspection, highlighted lineages and replay controls. Frame time includes periodic history sampling and excludes DOM updates, chart drawing, presentation and display refresh. These results apply to the two fixed trajectories on this machine.

## Reproduce from the repository root

The runner loads both sides from `ccdf65f` and applies each prototype in memory. The [integrated results](../README.md#combined-production-changes) use the current demo. Each Chrome run takes approximately a minute here.

```sh
dir=benchmarks/predator-prey/experiments
node --test "$dir/verify.test.mjs"
node "$dir/check-gpu.mjs" gpu
node "$dir/check-gpu.mjs" exact
node "$dir/run.mjs" /tmp/prey-trials specialized flat reuse dense gpu exact
node "$dir/summarize.mjs" /tmp/prey-trials > /tmp/prey-summary.json
```

The summary's top-level `results` contain the cross-experiment adjustment. Individual reports under `runs` include raw pairs, confidence intervals and adjustments within that run.
