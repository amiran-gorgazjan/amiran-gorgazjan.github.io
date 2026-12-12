import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { cpus } from 'node:os';
import { createHash } from 'node:crypto';
import { runPage } from './chrome.mjs';
import { holm, paired } from './analysis.mjs';

const [ref = '70bd529282ec17e3c58043cd0b7eb5c38fcf183d', count = '30', seed = '12345'] = process.argv.slice(2);
const pairs = Number(count);
if (!Number.isInteger(pairs) || pairs < 1 || pairs > 500 || !Number.isSafeInteger(Number(seed))) {
    throw Error('Usage: node benchmarks/predator-prey/run.mjs [baseline-ref] [1-500 pairs] [integer seed]');
}
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
const baseline = git('rev-parse', '--verify', '--end-of-options', ref + '^{commit}');
const local = name => readFileSync(new URL(name, import.meta.url), 'utf8');
const dir = 'src/sideprojects/predator-prey/';

function variant(commit) {
    const load = path => commit ? git('show', commit + ':' + dir + path) : readFileSync(dir + path, 'utf8');
    const scripts = [...load('index.html').matchAll(/<script src="(src\/\w+\.js)"/g)]
        .map(match => match[1]).filter(path => !path.endsWith('/app.js'));
    let code = scripts.map(load).join('\n');
    // Before stepWorld was extracted, the update was the first part of the UI callback.
    if (!code.includes('function stepWorld(')) {
        const [, body] = load('src/app.js').match(/function step\(\) \{([\s\S]*?)if \(world.tick % stats.sampleInterval/);
        code += '\nfunction stepWorld(world) {' + body + '}';
    }
    return '(() => {\n' + code + '\n' + local('fixture.js') + '\n})()';
}

const candidate = variant();
const candidateHash = createHash('sha256').update(candidate).digest('hex');
const data = runPage(`<!doctype html><body><script>
try {
    const variants = [${variant(baseline)}, ${candidate}];
    const pairs = ${pairs}, seed = ${Number(seed)};
    ${local('measure.js')}
    document.body.textContent = JSON.stringify({ browser: navigator.userAgent, scenarios, samples });
} catch (error) {
    document.body.textContent = JSON.stringify({ error: String(error.stack || error) });
}
</script>`);

const results = [];
for (const scenario of new Set(data.samples.map(s => s.scenario))) {
    const samples = data.samples.filter(s => s.scenario === scenario);
    for (const metric of ['step', 'terrain', 'animals', 'sample', 'frame']) {
        results.push({ scenario, metric, ...paired(samples.map(s => s.before[metric]), samples.map(s => s.after[metric])) });
    }
}
holm(results);
const report = { baseline, candidateHash, head: git('rev-parse', 'HEAD'), cpu: cpus()[0].model, seed: Number(seed), pairs, results, ...data };
console.log(JSON.stringify(report, null, 2));
