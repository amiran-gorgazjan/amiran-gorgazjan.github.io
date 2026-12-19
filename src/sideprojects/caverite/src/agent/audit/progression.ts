import type { Lesson, Run, Report } from "./trace";

export function limits(spec: Lesson) {
  return [
    spec.minScore ?? 0,
    spec.minTechniques ?? 0,
    spec.minChain ?? 0,
  ] as const;
}

// A different recording may minimize each axis. Never combine these
// independent observations into a fictional, all-at-once route.
export function easiest(rows: Run[]) {
  const wins = rows.filter((r) => r.log && r.complexity);
  if (!wins.length) return undefined;
  const route = wins.reduce((a, b) =>
    a.complexity!.score <= b.complexity!.score ? a : b,
  );
  return {
    route,
    score: route.complexity!.score,
    techniques: Math.min(...wins.map((r) => r.complexity!.techniques.length)),
    chain: Math.min(...wins.map((r) => r.complexity!.chain)),
  };
}

export function progression(report: Report) {
  return report.design.sections.map((lesson, section) => {
    const rows = report.runs.filter((r) => r.section === section);
    const best = easiest(rows);
    return {
      lesson,
      section,
      best,
      failed: rows.some((r) => r.result === "violation"),
    };
  });
}
