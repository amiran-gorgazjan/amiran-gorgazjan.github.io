# Enemy vision performance hypotheses

## Purpose

This file is shared memory for evidence gathered while improving enemy-vision
performance. Record a hypothesis before changing production code, then retain
the result even when the hypothesis is rejected. This avoids repeating failed
experiments and keeps performance decisions tied to measurements.

The reusable harness is in `src/performance/benchmark.ts`. It measures elapsed
milliseconds per operation internally and formats reports as microseconds per
operation. `npm run benchmark:smoke` is only a wiring check; it is not an
enemy-vision performance baseline.

The executable enemy-vision suite has three cases:

- `raySegmentDistance`: one operation is a deterministic batch of 96
  intersections, mixing crossing, endpoint, behind-ray, finite-segment miss,
  parallel, and near-parallel inputs.
- Enemy combat frame: one operation runs six enemies, 18 solids, and eight
  bullets through the production perception evaluation, enemy/bullet update,
  and `syncEnemyCombatViews`. Unchanged enemy visions are reused during sync.
  Browser-free structural view fixtures execute the real `syncEnemyViews` and
  `syncEnemyBulletView` paths without measuring Phaser rendering or GPU work.
- Visible-player enemy combat frame: the same production frame path under the
  reported slow condition. All six enemies see the player, become aware, and
  move toward them, so all six display-pass visions currently require fresh
  computation. It includes 18 solids, eight bullets, and two fresh vision
  passes, making it the primary acceptance benchmark for subsequent agents.

## Measurement protocol

1. Before a production change, record samples:

   ```sh
   npm run benchmark:enemy-vision -- record
   ```

   After the change, measure and compare the candidate:

   ```sh
   npm run benchmark:enemy-vision -- compare
   ```

   These default to ignored files under `.benchmarks/`. Optional baseline and
   candidate paths can be passed as the final arguments. Keep the baseline
   file while changing code; do not record it again from the candidate.
2. Run baseline and candidate with the same runtime and machine conditions.
   Close avoidable background work and do not compare different machines. The
   command records runtime/platform metadata and warns when they differ.
3. Use deterministic fixtures and keep setup outside the timed callback unless
   setup is explicitly part of the behavior under test.
4. Warm up both cases before sampling. Use at least 30 samples for recorded
   conclusions and enough iterations per sample to avoid timer-resolution
   noise.
5. For same-process experiments, use `runBenchmarkComparison`; it alternates
   baseline/candidate order to reduce systematic drift. For before/after source
   changes, use the persisted suite commands above.
6. Report both distributions: arithmetic average, sample standard deviation,
   and sample count. Also report absolute and percentage change.
7. Use the harness's two-sided Welch t-test. Treat `p < 0.05` as evidence of a
   difference, but require a practically meaningful effect size as well.
   Welch's test is used because it does not assume equal variances. Samples
   should still be independent enough for inference; rerun noisy or drifting
   measurements rather than relying on a low p-value.
8. Repeat a promising result in a fresh process. Record the command,
   environment-relevant notes, metrics, and whether behavior tests still pass.

## Attempted hypotheses and results

### Agent 1: scalar arithmetic in `raySegmentDistance` — discarded

- **Status:** measured and discarded; the production implementation was
  restored.
- **Hypothesis:** `raySegmentDistance` is called for every candidate ray against
  every field and occluder edge. It currently allocates two temporary `Vec2`
  objects via `subtract` and dispatches three calls through `cross` per
  intersection. Replacing those temporary vectors and helper calls with the
  equivalent scalar component arithmetic should reduce allocation and call
  overhead without changing intersection equations, epsilon comparisons, or
  return values.
- **Target and acceptance:** the directly relevant deterministic
  `raySegmentDistance` benchmark must improve with Welch `p < 0.05` and a
  practically meaningful reduction (at least 5%). The enemy combat frame must
  not materially regress (a statistically significant slowdown of at least 3%
  is considered material). A promising direct-benchmark result must repeat in
  a fresh process. Only `raySegmentDistance` will be changed; no second
  hypothesis will be attempted.
- **Planned correctness check:** retain the existing mixed ray fixture and
  focused visibility tests, which cover crossing, endpoint, behind-ray,
  finite-segment miss, parallel, and near-parallel inputs.
- **Baseline** (`npm run benchmark:enemy-vision -- record`, Node v24.16.0,
  Darwin arm64):
  - Ray batch: 0.413 µs/op average, 0.013 µs/op SD, n=40.
  - Enemy combat frame: 2029.784 µs/op average, 32.732 µs/op SD, n=40.
- **First candidate** (`npm run benchmark:enemy-vision -- compare`, same
  environment):
  - Ray batch: 0.404 µs/op average, 0.017 µs/op SD, n=40; -0.009 µs/op
    (-2.26%); Welch t=-2.771, df=71.53, p=0.007111.
  - Enemy combat frame: 1428.658 µs/op average, 23.965 µs/op SD, n=40;
    -601.126 µs/op (-29.62%); Welch t=-93.717, df=71.48, p<0.000001.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline.json
  .benchmarks/enemy-vision-confirmation.json`, same environment):
  - Ray batch: 0.408 µs/op average, 0.017 µs/op SD, n=40; -0.005 µs/op
    (-1.31%); Welch t=-1.628, df=72.49, p=0.107896.
  - Enemy combat frame: 1420.380 µs/op average, 23.634 µs/op SD, n=40;
    -609.404 µs/op (-30.02%); Welch t=-95.466, df=70.97, p<0.000001.
- **Decision and rationale:** discard. The isolated ray improvement was only
  2.26%, below the pre-recorded 5% practical threshold, and did not remain
  statistically significant in the fresh process (1.31%, p=0.107896).
  Although the frame benchmark showed a large repeatable improvement, the
  hypothesis's required directly relevant benchmark did not pass its acceptance
  policy. No correctness-test change is needed because no production change was
  retained.

### Agent 2: prepare occluder geometry once per enemy batch — discarded

- **Status:** measured and discarded; the production implementation was
  restored.
- **Hypothesis:** `evaluateEnemyVisions` evaluates every enemy against the same
  immutable solids, but `computeVisibilityPolygon` currently filters those
  solids and rebuilds all rectangle corners and edges for each enemy. Preparing
  active occluders, corners, and edges once per batch and reusing that geometry
  for all six evaluations should reduce allocation and repeated geometry setup
  in both combat-frame vision passes without changing candidate angles,
  intersections, polygon ordering, detection, or rendering.
- **Target and acceptance:** the directly relevant enemy combat frame benchmark
  must improve with Welch `p < 0.05` and a practically meaningful reduction of
  at least 5%. The isolated ray batch must not materially regress (a
  statistically significant slowdown of at least 3% is considered material).
  A promising frame result must repeat in a fresh process. Only shared
  occluder-geometry preparation will be attempted; no second hypothesis will be
  attempted.
- **Planned correctness check:** prove batched evaluations remain deeply equal
  to independent `evaluateEnemyVision` calls for mixed enemy facings and
  occluded/unoccluded players, while retaining the existing visibility and
  combat-frame fixture tests.
- **Baseline** (`npm run benchmark:enemy-vision -- record`, Node v24.16.0,
  Darwin arm64):
  - Ray batch: 0.413 µs/op average, 0.014 µs/op SD, n=40.
  - Enemy combat frame: 2012.416 µs/op average, 30.801 µs/op SD, n=40.
- **First candidate** (`npm run benchmark:enemy-vision -- compare`, same
  environment):
  - Ray batch: 0.411 µs/op average, 0.015 µs/op SD, n=40; -0.002 µs/op
    (-0.54%); Welch t=-0.708, df=77.62, p=0.481049.
  - Enemy combat frame: 1989.818 µs/op average, 50.418 µs/op SD, n=40;
    -22.598 µs/op (-1.12%); Welch t=-2.419, df=64.55, p=0.018387.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline.json
  .benchmarks/enemy-vision-confirmation-agent-2.json`, same environment):
  - Ray batch: 0.409 µs/op average, 0.012 µs/op SD, n=40; -0.004 µs/op
    (-0.88%); Welch t=-1.275, df=76.54, p=0.206020.
  - Enemy combat frame: 1966.190 µs/op average, 28.678 µs/op SD, n=40;
    -46.226 µs/op (-2.30%); Welch t=-6.947, df=77.61, p<0.000001.
- **Decision and rationale:** discard. The frame benchmark improved
  significantly in both candidate processes, but the 1.12% and 2.30% reductions
  did not meet the pre-recorded 5% practical threshold. The isolated ray
  benchmark did not materially regress. No correctness-test change is retained
  because the production implementation was fully restored.

### Agent 3: reuse unchanged per-enemy visibility results — retained

- **Status:** measured and retained.
- **Hypothesis:** the perception and display passes are not universally
  identical: `updateEnemies` can move or turn an enemy between them, and
  key-door/crumble updates can change occluders before display synchronization.
  However, on ordinary frames many enemies are waiting or otherwise retain the
  same bounds and facing, while player bounds are unchanged between the two
  passes and solids usually retain the same rectangle geometry. Passing the
  perception inputs/results to `syncEnemyCombatViews`, validating all shared
  dependencies, and reusing only each unchanged enemy's `EnemyVision` should
  avoid repeated visibility-polygon work while recomputing every result whose
  enemy geometry or shared inputs changed.
- **Target and acceptance:** the directly relevant enemy combat frame benchmark
  must improve with Welch `p < 0.05` and a practically meaningful reduction of
  at least 5%. The isolated ray batch must not materially regress (a
  statistically significant slowdown of at least 3% is considered material).
  A promising frame result must repeat in a fresh process. Only validated
  per-enemy result reuse will be attempted; no second hypothesis will be
  attempted.
- **Planned correctness check:** compare reused display visions with a wholly
  fresh evaluation; prove reference reuse occurs for unchanged enemies only;
  and prove enemy movement/facing, player bounds, or occluder geometry changes
  force recomputation while preserving deeply equal results.
- **Baseline**
  (`npm run benchmark:enemy-vision -- record
  .benchmarks/enemy-vision-baseline-agent-3.json`, Node v24.16.0, Darwin arm64):
  - Ray batch: 0.415 µs/op average, 0.012 µs/op SD, n=40.
  - Enemy combat frame: 1998.230 µs/op average, 30.316 µs/op SD, n=40.
- **First candidate**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-3.json
  .benchmarks/enemy-vision-candidate-agent-3.json`, same environment):
  - Ray batch: 0.412 µs/op average, 0.014 µs/op SD, n=40; -0.003 µs/op
    (-0.77%); Welch t=-1.116, df=77.13, p=0.267972.
  - Enemy combat frame: 1264.974 µs/op average, 26.020 µs/op SD, n=40;
    -733.256 µs/op (-36.70%); Welch t=-116.079, df=76.25, p<0.000001.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-3.json
  .benchmarks/enemy-vision-confirmation-agent-3.json`, same environment):
  - Ray batch: 0.408 µs/op average, 0.013 µs/op SD, n=40; -0.007 µs/op
    (-1.66%); Welch t=-2.404, df=77.24, p=0.018626.
  - Enemy combat frame: 1242.085 µs/op average, 25.819 µs/op SD, n=40;
    -756.145 µs/op (-37.84%); Welch t=-120.096, df=76.07, p<0.000001.
- **Decision and rationale:** retain. The frame benchmark improved by 36.70%
  initially and 37.84% in a fresh process, comfortably exceeding the 5%
  practical threshold with strong statistical significance. The ray regression
  guard improved by 0.77% and 1.66%, so it did not regress. The production path
  validates player and occluder rectangles once, then reuses a prior result
  only when that enemy's bounds and facing are also unchanged; otherwise it
  performs a fresh evaluation. Focused tests prove reused and fresh batches are
  deeply equal, only unchanged enemies retain result identity, and enemy
  movement/facing plus player/occluder changes invalidate reuse. The benchmark
  fixture reuses results for its four unchanged enemies and recomputes its two
  moved enemies.
- **Verification:** focused tests passed (12/12), full tests passed (250/250),
  ESLint passed, TypeScript checking passed, and the Vite production build
  completed. The build emitted only its existing large-chunk warning.

### Agent 4: cull occluders outside each vision field — retained

- **Status:** measured, confirmed, and retained.
- **Hypothesis:** `computeVisibilityPolygon` currently generates corners and
  edges for every positive-area occluder, then casts three rays around every
  corner even when an occluder's AABB lies wholly outside the finite triangular
  vision field's AABB. A ray clipped to that field cannot hit such an
  occluder. Rejecting those occluders before edge and candidate-angle
  generation should safely reduce ray count and intersection work, especially
  in the visible-player frame where most of the 18 solids are vertically
  outside the six enemies' near-ground fields.
- **Target and acceptance:** the visible-player enemy combat frame is primary
  and must improve by more than 5% with Welch `p < 0.05`. The ordinary enemy
  combat frame and isolated ray batch must show no material correctness or
  performance regression (a statistically significant slowdown of at least
  3% is considered material). A passing visible-frame result must repeat in a
  fresh process. Only per-field AABB occluder culling will be attempted.
- **Planned correctness checks:** compare polygons computed with and without
  positive-area occluders wholly beyond each side of a field AABB; verify an
  occluder touching the field AABB boundary is retained; retain existing
  visibility tests, enemy-vision tests, and both deterministic combat-frame
  fixture tests to cover occlusion, detection, rendering, and all-six-visible
  behavior.
- **Baseline**
  (`npm run benchmark:enemy-vision -- record
  .benchmarks/enemy-vision-baseline-agent-4.json`, Node v24.16.0, Darwin arm64):
  - Ray batch: 0.441 µs/op average, 0.032 µs/op SD, n=40.
  - Enemy combat frame: 1240.539 µs/op average, 21.179 µs/op SD, n=40.
  - Visible-player enemy combat frame: 1365.433 µs/op average, 8.736 µs/op
    SD, n=40.
- **First candidate**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-4.json
  .benchmarks/enemy-vision-candidate-agent-4.json`, same environment):
  - Ray batch: 0.414 µs/op average, 0.011 µs/op SD, n=40; -0.026 µs/op
    (-5.94%); Welch t=-4.863, df=48.35, p=0.000013.
  - Enemy combat frame: 268.767 µs/op average, 14.842 µs/op SD, n=40;
    -971.772 µs/op (-78.33%); Welch t=-237.647, df=69.86, p=0.000000.
  - Visible-player enemy combat frame: 119.232 µs/op average, 2.893 µs/op SD,
    n=40; -1246.201 µs/op (-91.27%); Welch t=-856.437, df=47.45,
    p=0.000000.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-4.json
  .benchmarks/enemy-vision-confirmation-agent-4.json`, same environment):
  - Ray batch: 0.410 µs/op average, 0.013 µs/op SD, n=40; -0.031 µs/op
    (-6.93%); Welch t=-5.587, df=50.79, p=0.000001.
  - Enemy combat frame: 269.067 µs/op average, 13.485 µs/op SD, n=40;
    -971.472 µs/op (-78.31%); Welch t=-244.706, df=66.16, p=0.000000.
  - Visible-player enemy combat frame: 120.214 µs/op average, 2.585 µs/op SD,
    n=40; -1245.220 µs/op (-91.20%); Welch t=-864.413, df=45.78,
    p=0.000000.
- **Decision and rationale:** retain. The primary visible-player frame improved
  by 91.27% and repeated at 91.20%, far beyond the greater-than-5% requirement
  with Welch p below 0.05. The ordinary frame improved by 78.33% and 78.31%;
  the isolated ray workload also improved, so neither guard regressed. The
  cull is conservative: only positive-area occluders separated from the
  finite field on an AABB axis are rejected, while boundary-touching
  occluders remain candidates through inclusive comparisons.
- **Verification:** focused visibility, enemy-vision, and benchmark-fixture
  tests passed (26/26), including new checks for occluders beyond all four
  field bounds and for a relevant occluder crossing a field bound. The full
  suite passed (253/253), ESLint passed, and TypeScript checking passed.

### Agent 5: cull AABB candidates outside the vision polygon — retained

- **Status:** measured, confirmed, and retained.
- **Hypothesis:** Agent 4's broad-phase AABB cull retains rectangles that overlap
  the triangular vision field's bounding box while lying wholly outside the
  triangle itself. Those false positives still contribute four edges, twelve
  corner-adjacent rays, field-boundary intersection checks, and intersections
  against every candidate ray. Applying an inclusive rectangle-versus-field
  polygon narrow phase after the AABB test should remove this unnecessary ray
  work without changing the visibility polygon. The visible-player fixture has
  near-cone overhead solids that are plausible false positives after the AABB
  cull, so this targets its remaining work directly.
- **Target and acceptance:** the visible-player enemy combat frame is primary
  and must improve by more than 5% with Welch `p < 0.05`. The ordinary enemy
  combat frame and isolated ray batch must show no material correctness or
  performance regression (a statistically significant slowdown of at least
  3% is considered material). A passing visible-frame result must repeat in a
  fresh process. Only inclusive polygon-level culling of Agent 4's AABB
  candidates will be attempted.
- **Planned correctness checks:** compare polygons with and without rectangles
  whose AABBs overlap the field bounds but whose geometry lies wholly outside
  each diagonal field edge; verify a rectangle touching a diagonal field
  boundary is retained; retain existing visibility, enemy-vision, and both
  deterministic combat-frame fixture tests to cover occlusion, detection,
  rendering, and all-six-visible behavior.
- **Baseline**
  (`npm run benchmark:enemy-vision -- record
  .benchmarks/enemy-vision-baseline-agent-5.json`, Node v24.16.0, Darwin arm64):
  - Ray batch: 0.414 µs/op average, 0.012 µs/op SD, n=40.
  - Enemy combat frame: 267.472 µs/op average, 13.940 µs/op SD, n=40.
  - Visible-player enemy combat frame: 119.093 µs/op average, 2.495 µs/op
    SD, n=40.
- **First candidate**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-5.json
  .benchmarks/enemy-vision-candidate-agent-5.json`, same environment):
  - Ray batch: 0.416 µs/op average, 0.012 µs/op SD, n=40; +0.002 µs/op
    (+0.45%); Welch t=0.681, df=77.90, p=0.498025.
  - Enemy combat frame: 252.852 µs/op average, 15.722 µs/op SD, n=40;
    -14.620 µs/op (-5.47%); Welch t=-4.401, df=76.90, p=0.000034.
  - Visible-player enemy combat frame: 101.926 µs/op average, 2.901 µs/op
    SD, n=40; -17.167 µs/op (-14.42%); Welch t=-28.376, df=76.29,
    p<0.000001.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-5.json
  .benchmarks/enemy-vision-confirmation-agent-5.json`, same environment):
  - Ray batch: 0.416 µs/op average, 0.016 µs/op SD, n=40; +0.002 µs/op
    (+0.45%); Welch t=0.585, df=72.15, p=0.560447.
  - Enemy combat frame: 252.412 µs/op average, 13.446 µs/op SD, n=40;
    -15.060 µs/op (-5.63%); Welch t=-4.918, df=77.90, p=0.000005.
  - Visible-player enemy combat frame: 101.828 µs/op average, 2.857 µs/op
    SD, n=40; -17.266 µs/op (-14.50%); Welch t=-28.787, df=76.61,
    p<0.000001.
- **Decision and rationale:** retain. The primary visible-player frame improved
  by 14.42% initially and 14.50% in a fresh process, exceeding the strict
  greater-than-5% threshold with strong statistical significance. The ordinary
  frame also improved by 5.47% and 5.63%. The isolated ray workload's 0.45%
  increase was not statistically significant and is below the 3% material
  regression guard. The narrow phase uses inclusive point containment and edge
  intersection, so only positive-area occluders wholly separated from the
  finite field polygon are removed; field-boundary contacts remain candidates.
- **Verification:** focused visibility, enemy-vision, and benchmark-fixture
  tests passed (28/28), including AABB-overlapping occluders beyond both
  diagonal field edges and a diagonal-boundary contact. The full suite passed
  (255/255), ESLint passed, TypeScript checking passed, and the deterministic
  fixture checks continued to cover vision-polygon rendering and all-six-player
  detection.

### Agent 6: omit rays around occluder corners outside the field — retained

- **Status:** measured, confirmed, and retained.
- **Hypothesis:** Agents 4 and 5 conservatively retain any rectangle that
  touches the finite vision polygon, but `computeVisibilityPolygon` still casts
  three rays around all four rectangle corners. For a rectangle crossing a
  field boundary, corners wholly outside the field cannot be visibility
  topology vertices inside it; the existing rectangle-edge/field-edge
  intersection candidates represent every place that rectangle enters or
  leaves the field. Generating corner-adjacent rays only for corners inside or
  on the field should therefore preserve the polygon while reducing ray count
  and ray-versus-edge work. This directly targets the large floor rectangle in
  each visible-player vision pass, whose distant corners are outside the
  triangular field even though the rectangle intersects it.
- **Target and acceptance:** the visible-player enemy combat frame is primary
  and must improve by more than 5% with Welch `p < 0.05`. The ordinary enemy
  combat frame and isolated ray batch must show no material correctness or
  performance regression (a statistically significant slowdown of at least
  3% is considered material). A passing visible-frame result must repeat in a
  fresh process. Only filtering outside-field occluder-corner ray candidates
  will be attempted.
- **Planned correctness checks:** compare polygons before and after filtering
  for rectangles crossing the far and diagonal field boundaries, including
  the large floor-like occluder whose corners all lie outside the field; verify
  corners inside and exactly on the field still produce the same corner
  visibility; retain existing visibility, enemy-vision, and both deterministic
  combat-frame fixture tests to cover occlusion, player detection, and rendered
  polygon structure.
- **Baseline**
  (`npm run benchmark:enemy-vision -- record
  .benchmarks/enemy-vision-baseline-agent-6.json`, Node v24.16.0, Darwin arm64):
  - Ray batch: 0.417 µs/op average, 0.017 µs/op SD, n=40.
  - Enemy combat frame: 342.915 µs/op average, 131.177 µs/op SD, n=40.
  - Visible-player enemy combat frame: 104.275 µs/op average, 8.019 µs/op
    SD, n=40.
- **First candidate**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-6.json
  .benchmarks/enemy-vision-candidate-agent-6.json`, same environment):
  - Ray batch: 0.413 µs/op average, 0.017 µs/op SD, n=40; -0.004 µs/op
    (-1.01%); Welch t=-1.120, df=77.96, p=0.266234.
  - Enemy combat frame: 212.666 µs/op average, 15.956 µs/op SD, n=40;
    -130.249 µs/op (-37.98%); Welch t=-6.234, df=40.15, p<0.000001.
  - Visible-player enemy combat frame: 71.922 µs/op average, 2.761 µs/op
    SD, n=40; -32.353 µs/op (-31.03%); Welch t=-24.126, df=48.12,
    p<0.000001.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-6.json
  .benchmarks/enemy-vision-confirmation-agent-6.json`, same environment):
  - Ray batch: 0.416 µs/op average, 0.015 µs/op SD, n=40; -0.001 µs/op
    (-0.18%); Welch t=-0.209, df=76.73, p=0.835215.
  - Enemy combat frame: 223.588 µs/op average, 53.689 µs/op SD, n=40;
    -119.326 µs/op (-34.80%); Welch t=-5.324, df=51.71, p=0.000002.
  - Visible-player enemy combat frame: 72.019 µs/op average, 2.589 µs/op
    SD, n=40; -32.256 µs/op (-30.93%); Welch t=-24.209, df=47.04,
    p<0.000001.
- **Decision and rationale:** retain. The primary visible-player frame improved
  by 31.03% initially and 30.93% in a fresh process, exceeding the strict
  greater-than-5% requirement with strong statistical significance. The
  ordinary frame also improved despite its noisy baseline, while the isolated
  ray workload did not materially regress. Outside-field rectangle corners
  cannot be visibility vertices inside the finite field; existing
  rectangle-edge/field-edge intersection candidates preserve every clipping
  transition at the field boundary, and inside or boundary corners continue to
  generate their three adjacent rays.
- **Verification:** focused visibility, enemy-vision, and benchmark-fixture
  tests passed (29/29), including a new large floor-like rectangle whose four
  corners are outside the field while its edges cross the field. The full suite
  passed (256/256), ESLint passed, TypeScript checking passed, and structural
  enemy/bullet view checks continued to match rendered point and rectangle
  counts.

### Agent 7: omit self-occluded rectangle edges — retained

- **Status:** measured, confirmed, and retained.
- **Hypothesis:** after Agents 4-6 cull irrelevant rectangles and outside-field
  corners, `nearestHit` still tests every candidate ray against all four edges
  of each active AABB. For a source outside an opaque rectangle, only edges
  whose outward half-plane contains the source can be the ray's first
  rectangle intersection; the remaining back-facing edges are necessarily
  reached only after a ray has entered the rectangle through a source-facing
  edge. Building ray-intersection and field-boundary candidates from only those
  source-facing edges should preserve the exact visibility polygon while
  reducing ray-versus-edge checks. This directly targets the visible-player
  fixture's floor: each eye is above and horizontally within the floor AABB, so
  only its top edge can be a nearest hit.
- **Target and acceptance:** the visible-player enemy combat frame is primary
  and must improve by more than 5% with Welch `p < 0.05`. The ordinary enemy
  combat frame and isolated ray batch must show no material correctness or
  performance regression (a statistically significant slowdown of at least
  3% is considered material). A passing visible-frame result must repeat in a
  fresh process. Only source-facing AABB edge selection will be attempted.
- **Regression guard:** preserve candidate angles, ordering, merge tolerances,
  and intersection epsilon behavior apart from removing edges that cannot be a
  nearest hit. Reject the change if existing deterministic fixture structure,
  player detection, full tests, lint, or type checking regresses.
- **Planned correctness checks:** compare polygons against an equivalent
  rectangle represented by only its source-facing edges for sources above,
  below, left, right, diagonally offset, and aligned exactly with an AABB
  boundary; include overlapping active rectangles so a retained facing edge
  may still be hidden by another occluder. Retain existing visibility,
  enemy-vision, and both combat-frame fixture tests.
- **Baseline**
  (`npm run benchmark:enemy-vision -- record
  .benchmarks/enemy-vision-baseline-agent-7.json`, Node v24.16.0, Darwin arm64):
  - Ray batch: 0.461 µs/op average, 0.183 µs/op SD, n=40.
  - Enemy combat frame: 222.802 µs/op average, 68.413 µs/op SD, n=40.
  - Visible-player enemy combat frame: 71.791 µs/op average, 2.652 µs/op
    SD, n=40.
- **First candidate**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-7.json
  .benchmarks/enemy-vision-candidate-agent-7.json`, same environment):
  - Ray batch: 0.413 µs/op average, 0.014 µs/op SD, n=40; -0.047 µs/op
    (-10.23%); Welch t=-1.624, df=39.45, p=0.112443.
  - Enemy combat frame: 128.203 µs/op average, 14.174 µs/op SD, n=40;
    -94.599 µs/op (-42.46%); Welch t=-8.564, df=42.34, p=0.000000.
  - Visible-player enemy combat frame: 51.737 µs/op average, 2.426 µs/op
    SD, n=40; -20.054 µs/op (-27.93%); Welch t=-35.282, df=77.39,
    p=0.000000.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-7.json
  .benchmarks/enemy-vision-confirmation-agent-7.json`, same environment):
  - Ray batch: 0.416 µs/op average, 0.014 µs/op SD, n=40; -0.045 µs/op
    (-9.75%); Welch t=-1.548, df=39.44, p=0.129682.
  - Enemy combat frame: 129.657 µs/op average, 16.667 µs/op SD, n=40;
    -93.144 µs/op (-41.81%); Welch t=-8.366, df=43.61, p=0.000000.
  - Visible-player enemy combat frame: 51.835 µs/op average, 2.269 µs/op
    SD, n=40; -19.957 µs/op (-27.80%); Welch t=-36.159, df=76.17,
    p=0.000000.
- **Decision and rationale:** retain. The primary visible-player frame improved
  by 27.93% initially and 27.80% in a fresh process, exceeding the strict
  greater-than-5% requirement with Welch p below 0.05. The ordinary frame
  improved by 42.46% and 41.81%. The isolated ray workload improved in both
  measurements, so the regression guard did not regress. For a source outside
  an AABB, a ray must cross a source-facing edge before any back-facing edge;
  sources inside or on an occluder conservatively retain all four edges.
- **Verification:** focused visibility, enemy-vision, and benchmark-fixture
  behavior remains covered, including a new guard that sources inside or on an
  occluder retain exit edges. Focused tests passed (30/30), the full suite
  passed (257/257), ESLint and TypeScript checking passed, and the Vite
  production build completed with only its existing large-chunk warning.

### Agent 8: allocation-free rectangle/field overlap test — retained

- **Status:** measured, confirmed, and retained.
- **Hypothesis:** after Agents 4-7, each fresh visibility pass still sends
  field-AABB candidates through `rectTouchesPolygon`, which allocates rectangle
  corners, rectangle edges, and polygon-edge arrays and repeatedly allocates
  temporary vectors in segment predicates. Replacing only this inclusive
  rectangle-versus-field overlap test with an equivalent scalar loop should
  reduce remaining setup and rejection work without changing active
  occluders, candidate rays, intersection equations, or polygon construction.
- **Target and acceptance:** the primary visible-player enemy combat frame must
  improve by strictly more than 5% with two-sided Welch `p < 0.05` in both the
  initial candidate measurement and a fresh-process confirmation. Only the
  allocation-free overlap predicate will be attempted.
- **Regression guard:** the ordinary enemy combat frame and isolated ray batch
  must have no material regression, defined as a statistically significant
  slowdown of at least 3%. Reject for any changed visibility polygon,
  player-detection result, benchmark fixture structure/checksum behavior,
  rendering point count, full-test result, lint result, type-check result, or
  build result.
- **Planned correctness checks:** add focused cases that exercise every
  inclusive overlap route: rectangle corner inside the field, field vertex
  inside the rectangle, proper edge crossing with neither shape containing a
  vertex, boundary-only corner/edge contact, and a near but separated
  rectangle. Retain all existing visibility, enemy-vision, and deterministic
  combat-frame tests, including all-six-player detection and rendered polygon
  point counts.
- **Baseline**
  (`npm run benchmark:enemy-vision -- record
  .benchmarks/enemy-vision-baseline-agent-8.json`, Node v24.16.0, Darwin arm64):
  - Ray batch: 0.411 µs/op average, 0.014 µs/op SD, n=40.
  - Enemy combat frame: 125.520 µs/op average, 14.512 µs/op SD, n=40.
  - Visible-player enemy combat frame: 51.088 µs/op average, 2.004 µs/op
    SD, n=40.
- **First candidate**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-8.json
  .benchmarks/enemy-vision-candidate-agent-8.json`, same environment):
  - Ray batch: 0.408 µs/op average, 0.013 µs/op SD, n=40; -0.003 µs/op
    (-0.66%); Welch t=-0.915, df=77.82, p=0.362817.
  - Enemy combat frame: 124.644 µs/op average, 13.782 µs/op SD, n=40;
    -0.876 µs/op (-0.70%); Welch t=-0.277, df=77.79, p=0.782741.
  - Visible-player enemy combat frame: 48.403 µs/op average, 2.295 µs/op
    SD, n=40; -2.685 µs/op (-5.26%); Welch t=-5.574, df=76.60,
    p<0.000001.
- **Fresh-process confirmation**
  (`npm run benchmark:enemy-vision -- compare
  .benchmarks/enemy-vision-baseline-agent-8.json
  .benchmarks/enemy-vision-confirmation-agent-8.json`, same environment):
  - Ray batch: 0.412 µs/op average, 0.011 µs/op SD, n=40; +0.001 µs/op
    (+0.20%); Welch t=0.291, df=75.57, p=0.771995.
  - Enemy combat frame: 122.240 µs/op average, 13.828 µs/op SD, n=40;
    -3.280 µs/op (-2.61%); Welch t=-1.035, df=77.82, p=0.303876.
  - Visible-player enemy combat frame: 47.067 µs/op average, 1.496 µs/op
    SD, n=40; -4.020 µs/op (-7.87%); Welch t=-10.169, df=72.17,
    p<0.000001.
- **Decision and rationale:** retain. The primary visible-player frame improved
  by 5.26% initially and 7.87% in a fresh process, both strictly above 5% with
  Welch p below 0.05. The ordinary frame improved by 0.70% and 2.61%; the ray
  workload changed by -0.66% and +0.20%, neither statistically significant,
  so neither guard regressed. The scalar predicate preserves the prior
  inclusive point-containment, proper-crossing, collinear-contact, and
  endpoint-contact rules while avoiding temporary corner, edge, and vector
  allocations.
- **Verification:** focused visibility, enemy-vision, and benchmark-fixture
  tests passed (31/31), including all inclusive overlap routes and a narrowly
  separated rectangle. The full suite passed (258/258), ESLint and TypeScript
  checking passed, and the Vite production build completed with only its
  existing large-chunk warning. Existing fixture checks continued to cover all
  six enemies seeing the player and rendered polygon/bullet point counts.

## Cumulative verification after Agents 4-8

Compared the final implementation with the pre-Agent-4 baseline in a fresh
process (`.benchmarks/enemy-vision-baseline-agent-4.json` versus
`.benchmarks/enemy-vision-final.json`, Node v24.16.0, Darwin arm64):

- Ray batch: 0.441 ± 0.032 to 0.409 ± 0.013 µs/op, n=40; -7.16%,
  Welch p<0.000001.
- Ordinary enemy combat frame: 1240.539 ± 21.179 to
  124.302 ± 13.345 µs/op, n=40; -89.98%, Welch p<0.000001.
- Visible-player enemy combat frame: 1365.433 ± 8.736 to
  48.618 ± 2.257 µs/op, n=40; -96.44%, Welch p<0.000001.

Final verification passed all 258 tests, ESLint, TypeScript checking, the Vite
production build, `git diff --check`, and IDE lint diagnostics. The build
emitted only its existing large-chunk warning.
