import { describe, expect, it } from "vitest";

import {
  compareSamples,
  formatBenchmarkReport,
  formatSampleReport,
  runBenchmark,
  summarizeSamples,
  welchTTest,
} from "@/performance/benchmark";

describe("benchmark statistics", () => {
  it("reports the sample mean and sample standard deviation", () => {
    expect(summarizeSamples([1, 2, 3, 4, 5])).toEqual({
      average: 3,
      standardDeviation: Math.sqrt(2.5),
      sampleCount: 5,
    });
  });

  it("matches a known two-sided Welch t-test result", () => {
    const result = welchTTest([1, 2, 3, 4, 5], [2, 3, 4, 5, 6]);

    expect(result.tStatistic).toBeCloseTo(1, 12);
    expect(result.degreesOfFreedom).toBeCloseTo(8, 12);
    expect(result.pValue).toBeCloseTo(0.3465935, 6);
  });

  it("handles identical zero-variance samples", () => {
    expect(welchTTest([4, 4, 4], [4, 4, 4])).toEqual({
      tStatistic: 0,
      degreesOfFreedom: Infinity,
      pValue: 1,
    });
  });

  it("marks a clear difference as significant at alpha 0.05", () => {
    const result = compareSamples(
      [9, 10, 10, 10, 11],
      [19, 20, 20, 20, 21],
    );

    expect(result.difference).toBe(10);
    expect(result.percentChange).toBe(100);
    expect(result.test.pValue).toBeLessThan(0.001);
    expect(result.alpha).toBe(0.05);
    expect(result.significant).toBe(true);
  });

  it("formats every metric needed for benchmark comparisons", () => {
    const baselineSamples = [1, 2, 3, 4, 5];
    const candidateSamples = [2, 3, 4, 5, 6];
    const report = formatBenchmarkReport({
      baselineName: "baseline",
      candidateName: "candidate",
      baselineSamples,
      candidateSamples,
      comparison: compareSamples(baselineSamples, candidateSamples),
    });

    expect(report).toContain("avg=");
    expect(report).toContain("sd=");
    expect(report).toContain("n=5");
    expect(report).toContain("t=");
    expect(report).toContain("df=");
    expect(report).toContain("p=");
    expect(report).toContain("alpha=0.05");
  });

  it("measures and formats a standalone persisted-baseline run", () => {
    let calls = 0;
    const measurement = runBenchmark(
      {
        name: "fixture",
        run: () => {
          calls += 1;
        },
      },
      { sampleCount: 3, iterationsPerSample: 2, warmupIterations: 4 },
    );

    expect(calls).toBe(10);
    expect(measurement.samples).toHaveLength(3);
    expect(formatSampleReport(measurement)).toContain("n=3");
  });
});
