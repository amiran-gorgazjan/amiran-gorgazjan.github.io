# Caverite playtesting

Run these commands from the Caverite package. The agent uses ordinary movement
controls at 60 simulation ticks per second. It reads map geometry and entity
definitions. No manually supplied routes, checkpoint resets or editor flight
are involved.

| Command | Purpose |
| --- | --- |
| `npm run playtest` | Search Chapter 1 from scratch, simplify each winning route and regenerate the reports. |
| `npm run playtest -- --verify` | Check map hashes, decode saved inputs, replay them and compare the results and timing trials with the reports. |
| `npm run playtest:browser` | Run every recording through the real Phaser scenes in headless Chromium and require the exact exit frames. Uses the repository's Playwright installation. |
| `npm run playtest:live` | Start fresh on every map and make decisions during play with a five-node search budget per tick. No saved inputs. |
| `npm run dev` | Open the printed address with `?replay` appended and select any Chapter 1 level. Esc returns to the menu. Omit the query to play yourself. |

The browser replay runs one simulation tick per scene update. Its wall-clock
speed depends on the display refresh rate. Frame numbers are authoritative.

## Reading the recordings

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
limits nodes, not milliseconds. Profile on target hardware before adding
multiple agents. For a known destination, plan during loading or in a worker.

```ts
import { Planner } from "@/agent";

const search = new Planner(level, world, target);
search.advance(12_000); // can also call repeatedly with smaller budgets
if (search.solved) follower.follow(target, search.inputs());
```

The planner builds reverse distance fields, routes toward accessible keys
when doors separate the actor from the destination, and penalizes low
ceilings above spikes. It prioritizes short input sequences in a heap and
simulates each tick with the game's physics and hazard code. Approximate
state merging and bounded search trade completeness for speed. Always check
`solved` before using a route as proof. A failed search is inconclusive.
