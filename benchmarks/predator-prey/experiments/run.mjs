import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [directory, ...names] = process.argv.slice(2);
if (!directory || !names.length) throw Error('Expected output directory and experiment names');
mkdirSync(directory, { recursive: true });
for (const name of names) {
    if (!/^[a-z]+$/.test(name)) throw Error('Invalid experiment');
    const data = execFileSync(process.execPath, ['benchmarks/predator-prey/run.mjs', 'ccdf65f', '30', '78129'],
        { encoding: 'utf8', env: { ...process.env, PREY_EXPERIMENT: name }, maxBuffer: 8 * 1024 ** 2 });
    const report = JSON.parse(data);
    writeFileSync(join(directory, name + '.json'), data);
    console.log(name);
    console.table(report.results.filter(r => ['gpu', 'exact'].includes(name) || ['step', 'frame'].includes(r.metric)));
}
