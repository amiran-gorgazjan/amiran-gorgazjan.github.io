import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { holm } from '../analysis.mjs';

const directory = process.argv[2];
const names = ['specialized', 'flat', 'reuse', 'dense', 'gpu', 'exact'];
const runs = names.map(name => JSON.parse(readFileSync(join(directory, name + '.json'), 'utf8')));
const results = runs.flatMap(({ trial, results }) => results.map(row => ({ trial, ...row })));
// Correct across all measured outcomes, including the ancillary timings.
holm(results);
for (const row of results) {
    row.timeChangePercent = (1 / row.speedup - 1) * 100;
}
console.log(JSON.stringify({ results, runs }, null, 2));
