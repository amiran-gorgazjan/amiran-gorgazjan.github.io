import { git, local, simulation } from './simulation.mjs';
import { experiment } from './experiments/variants.mjs';
import { fixture } from './fixtures.mjs';
import { cpus } from 'node:os';
import { createHash } from 'node:crypto';
import { runPage } from './chrome.mjs';
import { holm, paired } from './analysis.mjs';

const trial = process.env.PREY_EXPERIMENT;
const synthetic = process.argv.includes('--synthetic');
if (trial && synthetic) throw Error('Experiments require the evolved fixtures');
const [ref = '70bd529282ec17e3c58043cd0b7eb5c38fcf183d', count = '30', seed = '12345'] = process.argv.slice(2).filter(arg => arg !== '--synthetic');
const pairs = Number(count);
if (!Number.isInteger(pairs) || pairs < 1 || pairs > 500 || !Number.isSafeInteger(Number(seed))) {
    throw Error('Usage: node benchmarks/predator-prey/run.mjs [baseline-ref] [1-500 pairs] [integer seed]');
}
const baseline = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}');

function variant(commit) {
    const source = simulation(commit ?? (trial ? baseline : undefined));
    const code = trial && !commit ? experiment(source, trial) : source;
    return '((Math) => {\n' + code + '\n' + local('layers.js') + '\n' + local(['gpu', 'exact'].includes(trial) ? 'experiments/drawing.js' : 'fixture.js') + '\n})(Object.create(Math))';
}

const fixtures = synthetic ? [] : [fixture(300), fixture(600)];
const checkpoints = synthetic ? null : Object.fromEntries(fixtures.map(({ saved }) => [saved.width, saved]));

const candidate = variant();
const before = variant(baseline);
const live = !trial && (candidate.includes('function createWebGLTerrain(') || before.includes('function createWebGLTerrain('));
const candidateHash = createHash('sha256').update(candidate).digest('hex');
const data = runPage(`<!doctype html><body><script>
try {
    const trialName = ${JSON.stringify(live ? 'live' : trial ?? null)};
    const checkpoints = JSON.parse('${JSON.stringify(checkpoints)}');
    const variants = [${before}, ${candidate}];
    const pairs = ${pairs}, seed = ${Number(seed)};
    ${local('measure.js')}
    document.body.textContent = JSON.stringify({ browser: navigator.userAgent, renderer: globalThis.renderer, scenarios, samples });
} catch (error) {
    document.body.textContent = JSON.stringify({ error: String(error.stack || error) });
}
</script>`);

const results = [];
for (const scenario of new Set(data.samples.map(s => s.scenario))) {
    const samples = data.samples.filter(s => s.scenario === scenario);
    for (const metric of Object.keys(samples[0].before)) {
        results.push({ scenario, metric, ...paired(samples.map(s => s.before[metric]), samples.map(s => s.after[metric])) });
    }
}
holm(results);
const report = { trial, fixtures: fixtures.map(f => f.info), baseline, candidateHash, head: git('rev-parse', 'HEAD'), cpu: cpus()[0].model, seed: Number(seed), pairs, results, ...data };
console.log(JSON.stringify(report, null, 2));
