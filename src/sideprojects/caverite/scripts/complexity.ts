// Fast, read-only feedback while editing Tiled geometry. No saved routes needed.
import { readFileSync } from "node:fs";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import {
  initialWorld,
  restart,
  Planner,
  profiles,
  type Policy,
  type World,
} from "@/agent";
import { targetFor, trace } from "@/agent/audit/trace";

const args = process.argv.slice(2);
if (!args.length)
  throw Error("Provide level numbers or paths to Tiled JSON maps");
const budget = Number(process.env["BUDGET"] ?? 500);
if (!Number.isSafeInteger(budget) || budget <= 0)
  throw RangeError("Invalid BUDGET");
for (const name of args) {
  const level = createLevelFromTiled(
    JSON.parse(
      readFileSync(
        name.endsWith(".json")
          ? name
          : "public/assets/maps/chapter-1/level" + name + ".json",
        "utf8",
      ),
    ),
  );
  let world = initialWorld(level);
  function probe(start: World, i: number, label: string) {
    const target = targetFor(level, i);
    const find = (policy: Policy, n: number) => {
      const planner = new Planner(level, start, target, policy);
      planner.advance(n);
      return planner.solved ? trace(level, start, planner.inputs()) : undefined;
    };
    const primary = find({}, 8000);
    if (!primary)
      throw Error(
        name +
          " " +
          label +
          " " +
          (i + 1) +
          " did not clear within 8000 expansions",
      );
    const variants = [primary];
    for (const policy of [profiles.simplicity, profiles.basic]) {
      const leg = find(policy, budget);
      if (leg) variants.push(leg);
    }
    const lowest = () => Math.min(...variants.map((v) => v.complexity.score));
    if (lowest() > 0) {
      const leg = find({ complexity: { maxScore: lowest() - 1 } }, budget);
      if (leg) variants.push(leg);
    }
    const best = variants.find((v) => v.complexity.score === lowest())!;
    console.log(
      name,
      i + 1,
      label,
      "score",
      lowest(),
      "chain",
      Math.min(...variants.map((v) => v.complexity.chain)),
      "primary",
      primary.complexity.score,
      best.complexity.techniques.join(","),
      best.complexity.links.join(","),
    );
    return primary.world;
  }
  for (let i = 0; i <= level.checkpoints.length; i++) {
    world = probe(world, i, "approach");
    if (level.checkpoints[i])
      probe(restart(level, world, i).world, i + 1, "restart");
  }
}
