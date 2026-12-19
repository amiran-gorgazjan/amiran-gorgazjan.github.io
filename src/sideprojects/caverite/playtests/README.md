# Caverite playtesting

Run these commands from the Caverite package. The agent uses ordinary movement
controls at 60 simulation ticks per second. It reads map geometry and entity
definitions. The planner chooses its own movements. Only recovery probes reset the actor,
after a genuine checkpoint contact.

| Command | Purpose |
| --- | --- |
| `npm run playtest` | Search Chapter 1 from scratch, simplify each winning route and regenerate the reports. |
| `npm run playtest -- --verify` | Check map hashes, decode saved inputs, replay them and compare the results and timing trials with the reports. |
| `npm run playtest:complexity -- 20` | Preview a level's checkpoint scores and peak chains without changing the saved recordings. Accepts multiple IDs or Tiled JSON paths. |
| `npm run playtest:audit` | Run the design checks after regenerating the speedrunner routes. Append `-- 4 5` to limit searches to specific levels. |
| `npm run playtest:audit -- --verify` | Check map hashes, requirements, route coverage, recordings, timing trials and CSV. Run a fresh audit after a change to the physics or planner to search for new bypasses. |
| `npm run playtest:browser` | Use Playwright with Chromium to verify the speedrunner, simplest and explorer exit frames, activate each checkpoint, call the actual Phaser respawn routine, play its recovery route and smoke-test the studio. |
| `npm run playtest:live` | Start fresh on every map and make decisions during play with a five-node search budget per tick. No saved inputs. |
| `npm run dev` | Visit `/audit.html` for the interactive report, `/?replay` for the speedrunner, `/?replay=simplest` for the lowest-scoring continuous runs, `/?replay=explorer` for the checkpoint tour, or `/` to play. |

The browser replay runs one simulation tick per scene update. Its wall-clock
speed depends on the display refresh rate. Frame numbers are authoritative.

## Reading the difficulty curve

In the studio, choose Level 20 or open `/audit.html#20`. The number next
to each level is the mean of the lowest scores found in its sections.
Click a section bar to watch its easiest recorded route by this measure.
The gold path is the selected recording. The blue comparison defaults to
a route from the same starting conditions when available.

[Progression](audit/progression.csv) has one row per checkpoint section.
The lowest score, fewest skills and shortest peak chain may come from
different runs. The route, start and frame count refer to the lowest
score. The full-level tests allow skipping checkpoints. They measure
the skill repertoire across a continuous route from spawn to the exit.
A sequence of individually simple sections may be impossible to join
because the required arrival speeds or guard phases differ.

The chapter regression test groups Levels 1–3, 4–7, 8–12, 13–16, 17–19
and 20. Both the average lowest score and the average fewest distinct
techniques per section must increase across those stages. Each section
gets one vote regardless of its length or how many routes the bot found.
Individual rooms can still give players a breather. In the finale, six
sections must reach 8 points, four must reach 10, and two must reach 12.
Two sections also require four different techniques in a single chain.

[Movement scoring](../src/agent/complexity.ts) awards two points per
distinct technique plus one per distinct directed link, up to three
bonus points. A chain ends after six consecutive grounded frames outside
a roll or dash. Peak chain length counts **different** techniques within
the same chain. Running and waiting score zero. Ten isolated jumps still
score two. A jump and a dash with a safe stop between them score four.
An airborne jump → dash scores five. A roll → jump → dash scores eight.

| Technique | Evidence |
| --- | --- |
| Jump, dash, wall jump, climb jump | A successful physics event. Aim tags share one dash credit. |
| Roll | Four consecutive rolling frames or a launch from a roll. |
| Crawl, climb | Eight horizontal pixels crouched on the ground, or six vertical pixels while gripping a wall. |
| Wall slide | Six consecutive slide frames. The action log also lists shorter contacts. |
| Super spring, duct | A powered bounce or a vertical dash entering a lid. |
| Canopy, cover | Sixteen pixels of vertical travel within foliage, or foliage actually blocking a guard's sight line. |

Roll jumps and dash jumps are recorded explicitly. Their component skills
and directed links account for their score. Ordinary spring bounces, keys,
ice, crumbling ground and failed button presses add no score on their own.
Section duration and input sensitivity are shown separately.

**Simplicity** pays only for new points, with elapsed time and a distance
heuristic guiding the search. **Basic controls** rules out rolls, wall
moves and dash jumps. **Below N** tries to improve a known score. Each
authored floor also gets a separate adversarial search capped one below
that floor, including after a checkpoint restart. The limit applies
throughout the simulation. The search tracks the skills and links already
used so two physically similar positions can have different futures.

The quick preview runs the regular checkpoint route and three probes
per starting condition with a default of 500 expansions per probe.
Set `BUDGET=1000` for a deeper preview. The full audit adds independent
floor checks, retries, lesson checks and whole-level routes. Its lowest
score can be lower than the preview's. A recorded bypass is evidence
that the requirement failed. A finite search can miss easier solutions.

## Reading the audit

The development studio opens on Level 4. In the first section, compare a
horizontal dash with the optional bypass. At the final crossing, inspect the
search with Dash disabled. In Level 14, compare Ghost with Reckless and
watch the guards. The studio renders the recorded simulation, with simplified
guard, lid and spring visuals. Change sections to zoom in. Click an action
to jump to its frame. Space toggles playback and the arrow keys step frames
when the page has focus.

[Route statistics](audit/summary.csv) has one line per check. Filter
`section` to `whole` for end-to-end comparisons. Otherwise the sections count
from one, with separate rows for arrival and restart. The JSON files store
the exact button changes for each successful route. Their arrays count from
zero and use section −1 for the entire map. The explorer stitches together
the checkpoint legs without resetting speed, stamina, enemies or doors.
Recovery starts by replaying the approach, resets the world according to the
death rules and waits for the 0.6 second input lock before planning.

| Result | Interpretation |
| --- | --- |
| clear | A complete route exists. Check the observed counts to see what happened. |
| shortcut | A winning route skips an encouraged action. Review its trajectory. |
| violation | A route bypasses a required minimum. The command fails and keeps the recording. |
| screened | The restricted search found no bypass. `searchStop` distinguishes the node limit from an exhausted approximate search. Neither proves impossibility. |
| inconclusive | A positive search found no route. Missing intended, explorer, recovery or ghost routes fail the audit. |

The default budgets are 1,000 expansions per section challenge, 4,000 per
whole-level challenge, 8,000 for checkpoint routes, intended examples and Ghost, and 12,000
for whole-level no-dash probes. Weighted profiles can retry with different
distance weights. Simplicity can use two extra attempts at four times
the initial budget. Ghost can retry with a lower distance weight to
explore waiting or detours. A valid existing recording can also demonstrate a bypass
without another search. `expanded` is zero for a reused recording.

### Changing the test

Edit [chapter.ts](../src/agent/audit/chapter.ts). Each course specifies a
whole-map goal and one lesson per leg in Tiled checkpoint order.
The first argument to `course` sets the whole-map minimum number of
techniques. The second lists the section score floors. A pair such as
`[12, 4]` requires both a score of at least 12 and a chain of at least four
different techniques, allowing any move choices and order. A zero leaves
that dimension unrestricted. To set a separate tutorial action requirement, use
`lesson("Cross the gap", { dash: 3 }, { diagonalDash: 1 }, { dashJump: 0 })`.
This asks for a route with three or more dashes, including a diagonal, without
using a dash jump. Independently, the adversary looks for a clear with at
most two dashes, allowing other techniques. Finding one fails the check.
Skipping the diagonal alone is an optional shortcut. Hard requirements
apply both on approach and after respawn.

[Policy definitions](../src/agent/policy.ts) count actual transitions.
`compact` groups crouching and rolling. `duct` counts lid pass-through
triggers. `leaves` counts foliage entries and `cover` credits protection
only when removing the foliage would expose the character to a guard.
`seen` counts the onset of detection. Ghost allows zero detections.
Reckless discourages hiding and still collides with guards and bullets.

### Interpreting difficulty

The studio and CSV price all routes with the same Minimalist weights.
Beginner penalizes advanced moves and forbids dash jumps and climb jumps.
These are search preferences. The first solution may cost more than an
alternative, and execution by a human can differ substantially.

For every explorer leg the audit shifts each jump or dash press, climb
hold boundary and horizontal or vertical direction change by up to six
frames either way. This includes the timing of Down for rolls and the
direction held into a wall. Shifts preserve neighboring input edges. It replays the remaining controls, allowing 15 idle ticks
at the end. `tightestFrames` gives the smallest contiguous successful window
around an original press within those samples. The correction test uses the
largest shifts (±100 ms), allows a reaction interval of about 200 ms, then
tries up to 100 expansions to salvage a failed sequence if the actor is
still alive. Recovery totals include shifts that succeeded unaided. These
are repeatable sensitivity measurements for one particular route.

## Reading the speedrunner recordings

- [summary.csv](chapter-1/summary.csv) contains one row per winning route.
  Each up-to-down transition counts as a press. Holding Right for a second
  counts once. Pressing Up and X together counts twice and adds one chord
  frame. Peak rate is the most presses in any 60 consecutive frames.
  `expanded` counts search states explored before simplifying the result.
- [timeline.csv](chapter-1/timeline.csv) contains every button edge, including
  releases. Frame zero starts at spawn. Milliseconds are rounded from the
  frame number. Final releases happen at the recording boundary.
- Each [level report](chapter-1/level20.json) contains the map hash, input
  changes, observed movement events, first checkpoint contacts and timing
  trials. A button press may have no effect, for example if a jump is blocked.
- Each trial moves one jump or dash press one tick earlier or later within
  the recording, keeping directional holds and all other presses unchanged.
  A run fails if the actor dies or misses the exit after 15 extra idle ticks.
  This measures sensitivity of that exact sequence. A human can correct
  course, and another route may be easier. Compare failures as a fraction
  of trials and inspect individual frames before changing geometry.

## Using the controller in gameplay

Import from `@/agent`. Keep one controller per actor and map. Supply that
actor's current `PlayerState` in `world.player`, with the current doors,
springs, crumble platforms, guards and projectiles. Coordinates are world
pixels. Pass the latest target on every fixed tick.

```ts
import { Controller, near } from "@/agent";

const follower = new Controller(level);
// Optional third argument for live preferences, e.g.
// new Controller(level, 5, { seconds: 1, jump: 2, dash: 5, seen: 20 });
// Each simulation tick, use one of these targets.
const target = near(playerCenter, 24); // follow with a 24 px square tolerance
// Alternatively use player.bounds for contact or level.goal for the exit.
const input = follower.next(world, target);
```

Feed the returned `PlayerInput` to the actor's normal movement update once.
When running an isolated simulation, start with `initialWorld(level)` and
advance with `step(level, world, input)`. In a shared game, advance the world
once for everyone. The predictor models the controlled actor as the guard
target. Other actors and unpredictable changes may require replanning.
Construct a fresh controller on respawn or map edits.

The controller plans ahead while playing a short prefix. It discards stale
plans after significant target movement or divergence. The default budget
counts expanded nodes. Wall-clock cost varies by map. Profile on target hardware before adding
multiple agents. For a known destination, plan during loading or in a worker.

```ts
import { Planner } from "@/agent";

// Omit the fourth argument for the original speedrunner search.
const search = new Planner(level, world, target, {
  weights: { seconds: 1, jump: 2, dash: 4, roll: 3 },
  max: { dash: 2, seen: 0 },
  complexity: { weight: 2, maxScore: 10, maxChain: 3, maxTechniques: 4 },
});
search.advance(12_000); // can also call repeatedly with smaller budgets
if (search.solved) follower.follow(target, search.inputs());
```

The planner builds reverse distance fields, routes toward accessible keys
when doors separate the actor from the destination, and penalizes low
ceilings above spikes. It prioritizes short input sequences in a heap and
simulates each tick with the game's physics and hazard code. Approximate
state merging and bounded search trade completeness for speed. Always check
`solved` before using a route as proof. A failed search is inconclusive.
