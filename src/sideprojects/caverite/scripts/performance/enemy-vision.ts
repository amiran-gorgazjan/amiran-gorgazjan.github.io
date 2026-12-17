import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";

import {
  compareSamples,
  formatBenchmarkReport,
  formatSampleReport,
  runBenchmark,
} from "../../src/performance/benchmark.ts";
import {
  createEnemyVisionBenchmarkDefinitions,
  ENEMY_VISION_BENCHMARK_VERSION,
} from "../../src/performance/enemyVisionBenchmarks.ts";

const FILE_FORMAT_VERSION = 1;
const DEFAULT_BASELINE_PATH = ".benchmarks/enemy-vision-baseline.json";
const DEFAULT_CANDIDATE_PATH = ".benchmarks/enemy-vision-candidate.json";

interface StoredResult {
  readonly name: string;
  readonly options: {
    readonly sampleCount: number;
    readonly iterationsPerSample: number;
    readonly warmupIterations: number;
  };
  readonly samples: readonly number[];
}

interface StoredSuite {
  readonly fileFormatVersion: number;
  readonly benchmarkVersion: number;
  readonly label: string;
  readonly createdAt: string;
  readonly runtime: string;
  readonly platform: string;
  readonly architecture: string;
  readonly results: readonly StoredResult[];
}

function isStoredSuite(value: unknown): value is StoredSuite {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const suite = value as Partial<StoredSuite>;
  return (
    suite.fileFormatVersion === FILE_FORMAT_VERSION &&
    typeof suite.benchmarkVersion === "number" &&
    typeof suite.label === "string" &&
    typeof suite.createdAt === "string" &&
    typeof suite.runtime === "string" &&
    typeof suite.platform === "string" &&
    typeof suite.architecture === "string" &&
    Array.isArray(suite.results) &&
    suite.results.every(
      (result) =>
        typeof result === "object" &&
        result !== null &&
        typeof (result as Partial<StoredResult>).name === "string" &&
        Array.isArray((result as Partial<StoredResult>).samples) &&
        (result as Partial<StoredResult>).samples?.every(
          (sample) => typeof sample === "number" && Number.isFinite(sample),
        ) === true,
    )
  );
}

function measureSuite(label: string): StoredSuite {
  const results = createEnemyVisionBenchmarkDefinitions().map(
    ({ benchmark, options }): StoredResult => {
      const measurement = runBenchmark(benchmark, options);
      console.log(formatSampleReport(measurement));
      return {
        name: benchmark.name,
        options,
        samples: measurement.samples,
      };
    },
  );
  return {
    fileFormatVersion: FILE_FORMAT_VERSION,
    benchmarkVersion: ENEMY_VISION_BENCHMARK_VERSION,
    label,
    createdAt: new Date().toISOString(),
    runtime: process.version,
    platform: process.platform,
    architecture: process.arch,
    results,
  };
}

async function writeSuite(path: string, suite: StoredSuite): Promise<void> {
  const absolutePath = resolve(path);
  await mkdir(dirname(absolutePath), { recursive: true });
  await writeFile(absolutePath, `${JSON.stringify(suite, null, 2)}\n`, "utf8");
  console.log(`Saved ${suite.label} samples to ${absolutePath}`);
}

async function readSuite(path: string): Promise<StoredSuite> {
  const absolutePath = resolve(path);
  const parsed: unknown = JSON.parse(await readFile(absolutePath, "utf8"));
  if (!isStoredSuite(parsed)) {
    throw new Error(`Invalid enemy-vision benchmark file: ${absolutePath}`);
  }
  if (parsed.benchmarkVersion !== ENEMY_VISION_BENCHMARK_VERSION) {
    throw new Error(
      `Fixture version mismatch: baseline=${parsed.benchmarkVersion}, current=${ENEMY_VISION_BENCHMARK_VERSION}`,
    );
  }
  return parsed;
}

function sameOptions(
  baseline: StoredResult["options"],
  candidate: StoredResult["options"],
): boolean {
  return (
    baseline.sampleCount === candidate.sampleCount &&
    baseline.iterationsPerSample === candidate.iterationsPerSample &&
    baseline.warmupIterations === candidate.warmupIterations
  );
}

function printComparisons(
  baseline: StoredSuite,
  candidate: StoredSuite,
): void {
  if (
    baseline.runtime !== candidate.runtime ||
    baseline.platform !== candidate.platform ||
    baseline.architecture !== candidate.architecture
  ) {
    console.warn(
      `Warning: environment differs (baseline ${baseline.runtime} ${baseline.platform}/${baseline.architecture}; candidate ${candidate.runtime} ${candidate.platform}/${candidate.architecture})`,
    );
  }

  for (const candidateResult of candidate.results) {
    const baselineResult = baseline.results.find(
      (result) => result.name === candidateResult.name,
    );
    if (baselineResult === undefined) {
      throw new Error(`Baseline is missing benchmark: ${candidateResult.name}`);
    }
    if (!sameOptions(baselineResult.options, candidateResult.options)) {
      throw new Error(`Measurement options changed for: ${candidateResult.name}`);
    }

    console.log("");
    console.log(
      formatBenchmarkReport({
        baselineName: `${candidateResult.name} [${baseline.label}]`,
        candidateName: `${candidateResult.name} [${candidate.label}]`,
        baselineSamples: [...baselineResult.samples],
        candidateSamples: [...candidateResult.samples],
        comparison: compareSamples(
          baselineResult.samples,
          candidateResult.samples,
        ),
      }),
    );
  }
}

function printUsage(): void {
  console.log(
    [
      "Usage:",
      "  npm run benchmark:enemy-vision -- record [baseline-file]",
      "  npm run benchmark:enemy-vision -- compare [baseline-file] [candidate-file]",
    ].join("\n"),
  );
}

async function main(): Promise<void> {
  const [command, firstPath, secondPath] = process.argv.slice(2);
  console.log("Timing unit: elapsed microseconds per operation (lower is better)");

  if (command === "record") {
    const suite = measureSuite("baseline");
    await writeSuite(firstPath ?? DEFAULT_BASELINE_PATH, suite);
    return;
  }
  if (command === "compare") {
    const baseline = await readSuite(firstPath ?? DEFAULT_BASELINE_PATH);
    const candidate = measureSuite("candidate");
    await writeSuite(secondPath ?? DEFAULT_CANDIDATE_PATH, candidate);
    printComparisons(baseline, candidate);
    return;
  }

  printUsage();
  process.exitCode = 1;
}

await main();
