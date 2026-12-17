import { readFileSync } from "node:fs";
import { Controller, HZ, initialWorld, step } from "@/agent";
import { LEVEL_IDS, LEVELS } from "@/game/levels";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import { rectsOverlap } from "@/physics";

// Exercise the online policy with a fixed expansion budget, no recording,
// and no access to the full offline plan.
for (const id of LEVEL_IDS.filter((id) => LEVELS[id].chapter === 1)) {
  const definition = LEVELS[id];
  const level = createLevelFromTiled(
    JSON.parse(readFileSync("public" + definition.mapUrl, "utf8")),
  );
  const controller = new Controller(level);
  let world = initialWorld(level);
  const started = performance.now();
  let frame = 0;
  let outcome = "timeout";
  while (frame < 90 * HZ) {
    const input = controller.next(world, level.goal);
    const tick = step(level, world, input);
    world = tick.world;
    frame++;
    if (tick.dead) {
      outcome = "death";
      break;
    }
    if (rectsOverlap(world.player.bounds, level.goal)) {
      outcome = "goal";
      break;
    }
  }
  const ms = (performance.now() - started) / frame;
  console.log(definition.label, outcome, frame, "frames,", ms.toFixed(2), "ms/tick");
  if (outcome !== "goal") process.exitCode = 1;
}
