import {
  formatBenchmarkReport,
  runBenchmarkComparison,
} from "../../src/performance/benchmark.ts";

function checksum(rounds: number): number {
  let value = 0x12345678;
  for (let round = 0; round < rounds; round += 1) {
    value = Math.imul(value ^ round, 1664525) + 1013904223;
  }
  return value;
}

const run = runBenchmarkComparison(
  {
    name: "smoke: 16 checksum rounds",
    run: () => checksum(16),
  },
  {
    name: "smoke: 64 checksum rounds",
    run: () => checksum(64),
  },
  {
    sampleCount: 30,
    iterationsPerSample: 10_000,
    warmupIterations: 20_000,
  },
);

console.log("Timing unit: elapsed microseconds per operation (lower is better)");
console.log(formatBenchmarkReport(run));
