export interface SampleSummary {
  average: number;
  standardDeviation: number;
  sampleCount: number;
}

export interface WelchTestResult {
  tStatistic: number;
  degreesOfFreedom: number;
  pValue: number;
}

export interface BenchmarkComparison {
  baseline: SampleSummary;
  candidate: SampleSummary;
  difference: number;
  percentChange: number;
  test: WelchTestResult;
  alpha: number;
  significant: boolean;
}

export interface BenchmarkCase {
  name: string;
  run: () => unknown;
}

export interface BenchmarkOptions {
  sampleCount?: number;
  iterationsPerSample?: number;
  warmupIterations?: number;
  alpha?: number;
}

export interface BenchmarkRun {
  baselineName: string;
  candidateName: string;
  baselineSamples: number[];
  candidateSamples: number[];
  comparison: BenchmarkComparison;
}

export interface BenchmarkMeasurement {
  name: string;
  samples: number[];
  summary: SampleSummary;
}

const DEFAULT_ALPHA = 0.05;
let benchmarkResultSink = 0;
const LANCZOS_COEFFICIENTS = [
  676.5203681218851,
  -1259.1392167224028,
  771.3234287776531,
  -176.6150291621406,
  12.507343278686905,
  -0.13857109526572012,
  9.984369578019572e-6,
  1.5056327351493116e-7,
];

function assertSamples(samples: readonly number[], minimumCount: number): void {
  if (samples.length < minimumCount) {
    throw new Error(`Expected at least ${minimumCount} samples`);
  }
  if (samples.some((sample) => !Number.isFinite(sample))) {
    throw new Error("Samples must contain only finite numbers");
  }
}

function assertPositiveInteger(value: number, name: string): void {
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${name} must be a positive integer`);
  }
}

export function summarizeSamples(samples: readonly number[]): SampleSummary {
  assertSamples(samples, 1);

  const average =
    samples.reduce((total, sample) => total + sample, 0) / samples.length;
  const squaredDeviations = samples.reduce(
    (total, sample) => total + (sample - average) ** 2,
    0,
  );
  const variance =
    samples.length === 1 ? 0 : squaredDeviations / (samples.length - 1);

  return {
    average,
    standardDeviation: Math.sqrt(variance),
    sampleCount: samples.length,
  };
}

function logGamma(value: number): number {
  if (value < 0.5) {
    return (
      Math.log(Math.PI) -
      Math.log(Math.sin(Math.PI * value)) -
      logGamma(1 - value)
    );
  }

  const shifted = value - 1;
  let series = 0.9999999999998099;
  for (let index = 0; index < LANCZOS_COEFFICIENTS.length; index += 1) {
    series += LANCZOS_COEFFICIENTS[index]! / (shifted + index + 1);
  }
  const base = shifted + LANCZOS_COEFFICIENTS.length - 0.5;

  return (
    0.5 * Math.log(2 * Math.PI) +
    (shifted + 0.5) * Math.log(base) -
    base +
    Math.log(series)
  );
}

function betaContinuedFraction(a: number, b: number, x: number): number {
  const maxIterations = 200;
  const epsilon = 3e-14;
  const floor = 1e-300;
  const sum = a + b;
  const aPlusOne = a + 1;
  const aMinusOne = a - 1;
  let c = 1;
  let d = 1 - (sum * x) / aPlusOne;
  d = Math.abs(d) < floor ? floor : d;
  d = 1 / d;
  let result = d;

  for (let iteration = 1; iteration <= maxIterations; iteration += 1) {
    const even = iteration * 2;
    let numerator =
      (iteration * (b - iteration) * x) /
      ((aMinusOne + even) * (a + even));
    d = 1 + numerator * d;
    d = Math.abs(d) < floor ? floor : d;
    c = 1 + numerator / c;
    c = Math.abs(c) < floor ? floor : c;
    d = 1 / d;
    result *= d * c;

    numerator =
      (-(a + iteration) * (sum + iteration) * x) /
      ((a + even) * (aPlusOne + even));
    d = 1 + numerator * d;
    d = Math.abs(d) < floor ? floor : d;
    c = 1 + numerator / c;
    c = Math.abs(c) < floor ? floor : c;
    d = 1 / d;
    const delta = d * c;
    result *= delta;

    if (Math.abs(delta - 1) <= epsilon) {
      return result;
    }
  }

  throw new Error("Incomplete beta calculation did not converge");
}

function regularizedIncompleteBeta(
  x: number,
  a: number,
  b: number,
): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;

  const scale = Math.exp(
    logGamma(a + b) -
      logGamma(a) -
      logGamma(b) +
      a * Math.log(x) +
      b * Math.log1p(-x),
  );
  const value =
    x < (a + 1) / (a + b + 2)
      ? (scale * betaContinuedFraction(a, b, x)) / a
      : 1 - (scale * betaContinuedFraction(b, a, 1 - x)) / b;

  return Math.min(1, Math.max(0, value));
}

export function welchTTest(
  baselineSamples: readonly number[],
  candidateSamples: readonly number[],
): WelchTestResult {
  assertSamples(baselineSamples, 2);
  assertSamples(candidateSamples, 2);

  const baseline = summarizeSamples(baselineSamples);
  const candidate = summarizeSamples(candidateSamples);
  const baselineTerm =
    baseline.standardDeviation ** 2 / baseline.sampleCount;
  const candidateTerm =
    candidate.standardDeviation ** 2 / candidate.sampleCount;
  const standardErrorSquared = baselineTerm + candidateTerm;

  if (standardErrorSquared === 0) {
    const difference = candidate.average - baseline.average;
    return {
      tStatistic: difference === 0 ? 0 : Math.sign(difference) * Infinity,
      degreesOfFreedom: Infinity,
      pValue: difference === 0 ? 1 : 0,
    };
  }

  const tStatistic =
    (candidate.average - baseline.average) /
    Math.sqrt(standardErrorSquared);
  const degreesOfFreedom =
    standardErrorSquared ** 2 /
    (baselineTerm ** 2 / (baseline.sampleCount - 1) +
      candidateTerm ** 2 / (candidate.sampleCount - 1));
  const betaInput =
    degreesOfFreedom / (degreesOfFreedom + tStatistic ** 2);
  const pValue = regularizedIncompleteBeta(
    betaInput,
    degreesOfFreedom / 2,
    0.5,
  );

  return { tStatistic, degreesOfFreedom, pValue };
}

export function compareSamples(
  baselineSamples: readonly number[],
  candidateSamples: readonly number[],
  alpha = DEFAULT_ALPHA,
): BenchmarkComparison {
  if (!(alpha > 0 && alpha < 1)) {
    throw new Error("alpha must be between 0 and 1");
  }

  const baseline = summarizeSamples(baselineSamples);
  const candidate = summarizeSamples(candidateSamples);
  const difference = candidate.average - baseline.average;
  const test = welchTTest(baselineSamples, candidateSamples);

  return {
    baseline,
    candidate,
    difference,
    percentChange:
      baseline.average === 0
        ? Math.sign(difference) * Infinity
        : (difference / baseline.average) * 100,
    test,
    alpha,
    significant: test.pValue < alpha,
  };
}

function runIterations(benchmark: BenchmarkCase, iterations: number): number {
  let resultSink = 0;
  const startedAt = performance.now();
  for (let iteration = 0; iteration < iterations; iteration += 1) {
    const result = benchmark.run();
    if (typeof result === "number") {
      resultSink += result;
    } else if (result !== undefined) {
      resultSink += 1;
    }
  }
  const duration = (performance.now() - startedAt) / iterations;
  benchmarkResultSink = resultSink;
  if (!Number.isFinite(benchmarkResultSink)) {
    throw new Error("Benchmark returned a non-finite numeric checksum");
  }
  return duration;
}

export function runBenchmark(
  benchmark: BenchmarkCase,
  options: BenchmarkOptions = {},
): BenchmarkMeasurement {
  const sampleCount = options.sampleCount ?? 30;
  const iterationsPerSample = options.iterationsPerSample ?? 10_000;
  const warmupIterations = options.warmupIterations ?? iterationsPerSample;

  assertPositiveInteger(sampleCount, "sampleCount");
  assertPositiveInteger(iterationsPerSample, "iterationsPerSample");
  assertPositiveInteger(warmupIterations, "warmupIterations");

  runIterations(benchmark, warmupIterations);
  const samples = Array.from({ length: sampleCount }, () =>
    runIterations(benchmark, iterationsPerSample),
  );

  return {
    name: benchmark.name,
    samples,
    summary: summarizeSamples(samples),
  };
}

export function runBenchmarkComparison(
  baseline: BenchmarkCase,
  candidate: BenchmarkCase,
  options: BenchmarkOptions = {},
): BenchmarkRun {
  const sampleCount = options.sampleCount ?? 30;
  const iterationsPerSample = options.iterationsPerSample ?? 10_000;
  const warmupIterations = options.warmupIterations ?? iterationsPerSample;
  const alpha = options.alpha ?? DEFAULT_ALPHA;

  assertPositiveInteger(sampleCount, "sampleCount");
  assertPositiveInteger(iterationsPerSample, "iterationsPerSample");
  assertPositiveInteger(warmupIterations, "warmupIterations");
  if (sampleCount < 2) {
    throw new Error("sampleCount must be at least 2 for comparison");
  }

  runIterations(baseline, warmupIterations);
  runIterations(candidate, warmupIterations);

  const baselineSamples: number[] = [];
  const candidateSamples: number[] = [];
  for (let sample = 0; sample < sampleCount; sample += 1) {
    const cases =
      sample % 2 === 0 ? [baseline, candidate] : [candidate, baseline];
    for (const benchmark of cases) {
      const duration = runIterations(benchmark, iterationsPerSample);
      if (benchmark === baseline) {
        baselineSamples.push(duration);
      } else {
        candidateSamples.push(duration);
      }
    }
  }

  return {
    baselineName: baseline.name,
    candidateName: candidate.name,
    baselineSamples,
    candidateSamples,
    comparison: compareSamples(baselineSamples, candidateSamples, alpha),
  };
}

function formatNumber(value: number, digits = 3): string {
  return Number.isFinite(value) ? value.toFixed(digits) : String(value);
}

export function formatSampleReport(measurement: BenchmarkMeasurement): string {
  const { average, standardDeviation, sampleCount } = measurement.summary;
  return `${measurement.name}: avg=${formatNumber(average * 1_000)} µs/op, sd=${formatNumber(standardDeviation * 1_000)} µs/op, n=${sampleCount}`;
}

export function formatBenchmarkReport(run: BenchmarkRun): string {
  const { baseline, candidate, difference, percentChange, test, alpha } =
    run.comparison;
  const verdict = run.comparison.significant ? "significant" : "not significant";

  return [
    `${run.baselineName}: avg=${formatNumber(baseline.average * 1_000)} µs/op, sd=${formatNumber(baseline.standardDeviation * 1_000)} µs/op, n=${baseline.sampleCount}`,
    `${run.candidateName}: avg=${formatNumber(candidate.average * 1_000)} µs/op, sd=${formatNumber(candidate.standardDeviation * 1_000)} µs/op, n=${candidate.sampleCount}`,
    `change: ${formatNumber(difference * 1_000)} µs/op (${formatNumber(percentChange, 2)}%)`,
    `Welch two-sided t-test: t=${formatNumber(test.tStatistic)}, df=${formatNumber(test.degreesOfFreedom, 2)}, p=${formatNumber(test.pValue, 6)}, alpha=${alpha} (${verdict})`,
  ].join("\n");
}
