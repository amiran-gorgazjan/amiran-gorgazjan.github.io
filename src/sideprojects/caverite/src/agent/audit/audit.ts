import type { LevelData } from "@/levels";
import type { PlayerInput } from "@/player";
import type { Complexity } from "../complexity";
import { Planner } from "../planner";
import { meets, profiles, type Action, type Policy } from "../policy";
import { decode, record, type Recording } from "../recording";
import { initialWorld, restart, type World } from "../world";
import { targetFor, trace, type Design, type Lesson, type Run } from "./trace";
import { timing } from "./timing";

export function meetsChallenge(stats: Complexity, spec: Lesson) {
  return (
    stats.score >= (spec.minScore ?? 0) &&
    stats.techniques.length >= (spec.minTechniques ?? 0) &&
    stats.chain >= (spec.minChain ?? 0)
  );
}

// Test each floor independently. Simultaneously restricting all three
// would miss, for example, a short chain using a wide range of techniques.
export function challenges(spec: Lesson) {
  return (
    [
      ["maxScore", spec.minScore, "Complexity"],
      ["maxTechniques", spec.minTechniques, "Techniques"],
      ["maxChain", spec.minChain, "Chain"],
    ] as const
  ).flatMap(([field, n, label]) => {
    if (n === undefined || n === 0) return [];
    if (!Number.isInteger(n) || n < 0)
      throw RangeError("Invalid difficulty floor");
    return [{ field, max: n - 1, label: label + " ≤ " + (n - 1) }];
  });
}

export function audit(level: LevelData, design: Design, speedrun: Recording) {
  if (design.sections.length !== level.checkpoints.length + 1)
    throw Error("Update the checkpoint sequence in chapter.ts");
  const runs: Run[] = [];
  const spawn = initialWorld(level);

  function suite(
    section: number,
    start: Run["start"],
    world: World,
    spec: Lesson,
  ) {
    const target = targetFor(level, section);
    const whole = section < 0;
    const cases: Run[] = [];
    const budget = whole ? 4000 : 1000;
    function test(
      label: string,
      policy: Policy = {},
      limit = budget,
      claim?: "violation" | "shortcut" | "probe",
      known?: Recording,
    ) {
      const run: Run = {
        label,
        section,
        start,
        policy,
        expanded: 0,
        result: "inconclusive",
      };
      runs.push(run);
      cases.push(run);
      if (known) run.log = known;
      else {
        const planner = new Planner(level, world, target, policy);
        planner.advance(limit);
        run.expanded = planner.expanded;
        // Retry with unchanged constraints. Ghost may have to wait for
        // a patrol. Cost-biased profiles can benefit from more goal bias.
        const retries =
          label === "Ghost"
            ? [0.2]
            : policy.complexity?.weight
              ? [6, 1.3]
              : policy.weights
                ? [6, 2]
                : [];
        let exhausted = planner.done;
        for (const distanceWeight of retries) {
          if (planner.solved || run.log) break;
          const retry = new Planner(level, world, target, {
            ...policy,
            distanceWeight,
          });
          retry.advance(policy.complexity ? limit * 4 : limit);
          run.expanded += retry.expanded;
          exhausted &&= retry.done;
          if (retry.solved) run.log = record(retry.inputs());
        }
        if (!run.log && !planner.solved) {
          run.stop = exhausted ? "exhausted" : "budget";
          // "screened" certifies only completion of the configured search.
          if (claim) run.result = "screened";
          return run;
        }
        run.log ??= record(planner.inputs());
      }
      const journey = trace(level, world, decode(run.log));
      run.counts = journey.counts;
      run.complexity = journey.complexity;
      run.contacts = journey.contacts;
      run.result =
        meets(run.counts, spec.required ?? {}) &&
        meetsChallenge(journey.complexity, spec)
          ? claim === "probe"
            ? "clear"
            : (claim ?? "clear")
          : "violation";
      return run;
    }
    const primary = whole
      ? test("Speedrunner", {}, 0, undefined, speedrun)
      : test(start === "restart" ? "Recovery" : "Explorer", {}, 8000);
    if (!primary.log) return primary;
    if (whole) {
      const explorer = runs.find(
        (r) => r.section === -1 && r.label === "Explorer",
      );
      if (explorer) cases.push(explorer);
      test("Beginner", profiles.beginner);
      test("Minimalist", profiles.minimalist);
      if (level.enemies.length) {
        test("Ghost", profiles.ghost, 8000);
        test("Reckless", profiles.reckless);
      }
    }
    test("Simplicity", profiles.simplicity);
    test("Basic controls", profiles.basic, budget, "probe");
    const caps = challenges(spec);
    // Always try to beat the incumbent, even if it exceeds the authored
    // floor. No positive action constraints are given to this search.
    const best = Math.min(...cases.map((r) => r.complexity?.score ?? Infinity));
    if (
      best > 0 &&
      !caps.some((c) => c.field === "maxScore" && c.max === best - 1)
    )
      test(
        "Below " + best,
        { complexity: { maxScore: best - 1 } },
        budget,
        "probe",
      );
    for (const { field, max, label } of caps) {
      test(label, { complexity: { [field]: max } }, budget, "violation");
    }
    // After death, recovery and hard requirements still apply. Optional
    // techniques are taught on approach and may depend on incoming speed.
    const encouraged = start === "restart" ? {} : spec.encouraged;
    const intended: Policy = {
      min: { ...spec.required, ...encouraged },
      max: spec.allowed ?? {},
    };
    // A positive example may already be available. Do not prescribe actions
    // to the adversary or constrain it to the recommended path.
    if (!cases.some((run) => run.counts && satisfies(run.counts, intended))) {
      test("Intended", intended, 8000);
    }
    for (const [kind, thresholds] of [
      ["violation", spec.required],
      ["shortcut", encouraged],
    ] as const) {
      for (const [name, n] of Object.entries(thresholds ?? {})) {
        const action = name as Action;
        const max = n - 1;
        const policy = { max: { [action]: max } };
        const label = "At most " + max + " " + action;
        const witness = cases.find(
          (run) => run.counts && satisfies(run.counts, policy),
        );
        if (witness) {
          if (kind === "violation") witness.result = "violation";
          else if (witness.result === "clear" && witness !== primary)
            witness.result = "shortcut";
          // Preserve an explicit entry for an optional bypass on the primary path.
          if (witness === primary && kind === "shortcut")
            test(label, policy, 0, kind, witness.log);
        } else
          test(
            label,
            policy,
            whole && action === "dash" && max === 0 ? 12000 : budget,
            kind,
          );
      }
    }
    if (whole && (spec.required?.dash ?? 0) > 1)
      test("No dash", { max: { dash: 0 } }, 12000, "violation");
    if (!whole && start !== "restart") {
      const inputs = decode(primary.log);
      const measured = timing(
        level,
        target,
        inputs,
        trace(level, world, inputs),
      );
      if (measured) primary.timing = measured;
    }
    return primary;
  }

  const route: PlayerInput[] = [];
  let world = spawn;
  for (const [section, spec] of design.sections.entries()) {
    if (section) {
      const reset = restart(level, world, section - 1);
      const recovery = suite(section, "restart", reset.world, spec);
      recovery.lock = reset.frames;
    }
    const leg = suite(section, section ? "arrival" : "spawn", world, spec);
    if (!leg.log) break;
    const inputs = decode(leg.log);
    route.push(...inputs);
    world = trace(level, world, inputs).world;
  }
  if (runs.some((r) => r.label === "Explorer" && !r.log)) {
    suite(-1, "spawn", spawn, design.whole);
    return runs.sort((a, b) => a.section - b.section);
  }
  const log = record(route);
  const journey = trace(level, spawn, decode(log));
  if (
    journey.contacts.length !== level.checkpoints.length ||
    journey.contacts.some((id, i) => i !== id) ||
    journey.world.player.bounds.x !== world.player.bounds.x ||
    journey.world.player.bounds.y !== world.player.bounds.y
  )
    throw Error("Disconnected or out-of-order checkpoint sequence");
  runs.unshift({
    label: "Explorer",
    section: -1,
    start: "spawn",
    policy: {},
    log,
    counts: journey.counts,
    complexity: journey.complexity,
    contacts: journey.contacts,
    expanded: 0,
    result:
      meets(journey.counts, design.whole.required ?? {}) &&
      meetsChallenge(journey.complexity, design.whole)
        ? "clear"
        : "violation",
  });
  suite(-1, "spawn", spawn, design.whole);
  return runs.sort(
    (a, b) =>
      a.section - b.section ||
      Number(b.label === "Speedrunner") - Number(a.label === "Speedrunner"),
  );
}

export function satisfies(counts: NonNullable<Run["counts"]>, policy: Policy) {
  return (
    meets(counts, policy.min ?? {}) &&
    Object.entries(policy.max ?? {}).every(
      ([name, max]) => (counts[name as Action] ?? 0) <= max,
    )
  );
}
