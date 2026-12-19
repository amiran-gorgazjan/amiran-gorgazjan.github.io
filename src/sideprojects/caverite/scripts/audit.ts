import { strict as assert } from "node:assert";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { createLevelFromTiled } from "@/levels/createLevelFromTiled";
import { profiles, score, HZ, type Action } from "@/agent";
import { limits, progression } from "@/agent/audit/progression";
import {
  audit,
  satisfies,
  meetsChallenge,
  challenges,
} from "@/agent/audit/audit";
import { chapter } from "@/agent/audit/chapter";
import { timing } from "@/agent/audit/timing";
import { replayRun, targetFor, type Report } from "@/agent/audit/trace";

function summary(reports: Report[]) {
  const actions: Action[] = [
    "jump",
    "dash",
    "upDash",
    "downDash",
    "horizontalDash",
    "diagonalDash",
    "dashJump",
    "rollJump",
    "roll",
    "crouch",
    "compact",
    "climbGrab",
    "climbJump",
    "wallJump",
    "wallSlide",
    "duct",
    "leaves",
    "cover",
    "seen",
    "spring",
    "superSpring",
    "key",
    "ice",
    "crumble",
  ];
  const rows = [
    [
      "level",
      "section",
      "from",
      "to",
      "lesson",
      "start",
      "route",
      "result",
      "searchStop",
      "expanded",
      "minScore",
      "minTechniques",
      "minChain",
      "score",
      "techniques",
      "chain",
      "skills",
      "links",
      "frames",
      "seconds",
      "presses",
      "cost",
      "checkpoints",

      ...actions,
      "tightestFrames",
      "shiftTrials",
      "shiftWins",
      "recoveryTrials",
      "recoveryWins",
    ],
  ];
  for (const { id, design, runs } of reports) {
    for (const r of runs) {
      const n = r.section;
      const spec = design.sections[n] ?? design.whole;
      const stats =
        r.log && r.counts
          ? [
              r.complexity?.score,
              r.complexity?.techniques.length,
              r.complexity?.chain,
              r.complexity?.techniques.join(" | "),
              r.complexity?.links.join(" | "),
              r.log.frames,
              (r.log.frames / HZ).toFixed(3),
              r.log.changes.reduce((n, c) => n + c.down.length, 0),
              score(
                r.counts,
                r.log.frames / HZ,
                profiles.minimalist.weights,
              ).toFixed(2),
              r.contacts?.length,
              ...actions.map((key) => r.counts?.[key] ?? 0),
            ]
          : Array(actions.length + 10).fill("");
      rows.push(
        [
          id,
          n < 0 ? "whole" : n + 1,
          n <= 0 ? "Spawn" : "CP" + n,
          n < 0 || n === design.sections.length - 1 ? "Exit" : "CP" + (n + 1),
          spec.title,
          r.start,
          r.label,
          r.result,
          r.stop ?? "",
          r.expanded,
          ...limits(spec),
          ...stats,
          r.timing?.window,
          r.timing?.trials,
          r.timing?.wins,
          r.timing?.corrections,
          r.timing?.recovered,
        ].map((v) => String(v ?? "")),
      );
    }
  }
  return (
    rows
      .map((row) =>
        row
          .map((s) =>
            /[",\n]/.test(s) ? '"' + s.replaceAll('"', '""') + '"' : s,
          )
          .join(","),
      )
      .join("\n") + "\n"
  );
}

const directory = "playtests/audit";
mkdirSync(directory, { recursive: true });
const verify = process.argv.includes("--verify");
const select = process.argv
  .slice(2)
  .filter((arg) => !arg.startsWith("--"))
  .map(Number);
const ids = select.length ? select : Object.keys(chapter).map(Number);
for (const id of ids) {
  const design = chapter[id];
  assert(design, "Unknown Chapter 1 id " + id);
  const raw = readFileSync(
    "public/assets/maps/chapter-1/level" + id + ".json",
    "utf8",
  );
  const level = createLevelFromTiled(JSON.parse(raw));
  const sha256 = createHash("sha256").update(raw).digest("hex");
  const baseline = JSON.parse(
    readFileSync("playtests/chapter-1/level" + id + ".json", "utf8"),
  );
  assert.equal(
    baseline.sha256,
    sha256,
    "Run npm run playtest first to refresh speedrunner routes",
  );
  const file = directory + "/level" + id + ".json";
  const report: Report = verify
    ? JSON.parse(readFileSync(file, "utf8"))
    : { id, sha256, design, runs: audit(level, design, baseline.log) };
  assert.equal(report.sha256, sha256);
  assert.equal(report.id, id);
  assert.deepEqual(report.design, design);
  assert.deepEqual(report.runs[0]?.log, baseline.log);
  const errors: string[] = [];
  for (const run of report.runs) {
    if (run.log) {
      const result = replayRun(level, report, run);
      assert.deepEqual(result.counts, run.counts);
      assert.deepEqual(result.contacts, run.contacts);
      assert.deepEqual(result.complexity, run.complexity);
      const cap = run.policy.complexity;
      assert(result.complexity.score <= (cap?.maxScore ?? Infinity));
      assert(
        result.complexity.techniques.length <= (cap?.maxTechniques ?? Infinity),
      );
      assert(result.complexity.chain <= (cap?.maxChain ?? Infinity));
      if (verify && run.label === "Explorer" && run.section >= 0) {
        assert.deepEqual(
          timing(level, targetFor(level, run.section), result.inputs, result),
          run.timing,
        );
      }
      assert(satisfies(result.counts, run.policy));
      const spec = design.sections[run.section] ?? design.whole;
      if (
        !satisfies(result.counts, { min: spec.required ?? {} }) ||
        !meetsChallenge(result.complexity, spec)
      )
        assert.equal(run.result, "violation");
      if (run.label === "Ghost") assert.equal(result.counts.seen ?? 0, 0);
    }
    if (
      run.result === "violation" ||
      (!run.log &&
        ["Explorer", "Recovery", "Intended", "Ghost"].includes(run.label))
    )
      errors.push(
        [run.section + 1, run.start, run.label, run.result].join(" "),
      );
  }
  const explorer = report.runs.find(
    (r) => r.section === -1 && r.label === "Explorer",
  );
  if (
    explorer?.contacts?.length !== level.checkpoints.length ||
    report.runs.filter((r) => r.label === "Recovery" && r.log).length !==
      level.checkpoints.length
  )
    errors.push("Incomplete checkpoint coverage");
  for (const [section, spec] of [
    [-1, design.whole] as const,
    ...design.sections.entries(),
  ]) {
    const rows = report.runs.filter((r) => r.section === section);
    const wanted = {
      min: { ...spec.required, ...spec.encouraged },
      max: spec.allowed ?? {},
    };
    if (
      !rows.some(
        (r) => r.start !== "restart" && r.counts && satisfies(r.counts, wanted),
      )
    )
      errors.push("Missing intended route for " + spec.title);
    if (section > 0 && !rows.some((r) => r.label === "Recovery" && r.log))
      errors.push("Missing restart at CP " + section);
    for (const origin of section > 0 ? ["arrival", "restart"] : ["spawn"]) {
      const probes = rows.filter((r) => r.start === origin);
      for (const { field, max, label } of challenges(spec)) {
        if (
          !probes.some(
            (r) =>
              r.policy.complexity?.[field] === max &&
              !r.policy.min &&
              r.expanded > 0,
          )
        )
          errors.push("Missing " + label + " at " + spec.title + " " + origin);
      }
      for (const label of ["Simplicity", "Basic controls"]) {
        if (!probes.some((r) => r.label === label && r.expanded > 0))
          errors.push("Missing " + label + " at " + spec.title + " " + origin);
      }
    }
    for (const [name, n] of Object.entries(spec.required ?? {})) {
      for (const origin of section > 0 ? ["arrival", "restart"] : ["spawn"]) {
        if (
          !rows.some(
            (r) =>
              r.start === origin &&
              (r.policy.max?.[name as Action] === n - 1 ||
                (r.counts && (r.counts[name as Action] ?? 0) < n)),
          )
        )
          errors.push(
            "Missing " +
              name +
              " challenge at " +
              spec.title +
              " (" +
              origin +
              ")",
          );
      }
    }
  }
  if (!verify) writeFileSync(file, JSON.stringify(report) + "\n");
  const count = (status: string) =>
    report.runs.filter((r) => r.result === status).length;
  console.log(
    id,
    explorer?.contacts?.length,
    "checkpoints",
    progression(report)
      .map((s) => s.best?.score ?? "?")
      .join("/"),
    count("screened"),
    "screened",
    count("shortcut"),
    "shortcuts",
    count("inconclusive"),
    "inconclusive",
    errors,
  );
  if (errors.length) process.exitCode = 1;
}

// Refresh a single consolidated table even after a targeted level rebuild.
const reports = Object.keys(chapter).map(
  (id) => directory + "/level" + id + ".json",
);
if (reports.every((file) => existsSync(file))) {
  const all: Report[] = reports.map((file) =>
    JSON.parse(readFileSync(file, "utf8")),
  );
  const curve = [
    "level,section,minScore,minTechniques,minChain,lowestScore,fewestTechniques,shortestPeakChain,simplestRoute,start,frames",
  ];
  for (const report of all)
    for (const { lesson, section, best } of progression(report))
      curve.push(
        [
          report.id,
          section + 1,
          ...limits(lesson),
          best?.score,
          best?.techniques,
          best?.chain,
          best?.route.label,
          best?.route.start,
          best?.route.log?.frames,
        ].join(","),
      );
  for (const [name, csv] of [
    ["summary", summary(all)],
    ["progression", curve.join("\n") + "\n"],
  ] as const) {
    const file = directory + "/" + name + ".csv";
    if (verify) assert.equal(readFileSync(file, "utf8"), csv, "Stale " + name);
    else writeFileSync(file, csv);
  }
}
