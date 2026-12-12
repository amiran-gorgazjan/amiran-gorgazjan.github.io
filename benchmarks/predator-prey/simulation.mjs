import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

export const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim();
export const local = name => readFileSync(new URL(name, import.meta.url), 'utf8');

export function simulation(commit) {
    const dir = 'src/sideprojects/predator-prey/';
    const load = path => commit ? git('show', commit + ':' + dir + path) : readFileSync(dir + path, 'utf8');
    const scripts = [...load('index.html').matchAll(/<script src="(src\/\w+\.js)"/g)]
        .map(match => match[1]).filter(path => !['src/app.js', 'src/statsRenderer.js'].includes(path));
    let code = scripts.map(load).join('\n');
    // Before stepWorld was extracted, the update was the first part of the UI callback.
    if (!code.includes('function stepWorld(')) {
        const [, body] = load('src/app.js').match(/function step\(\) \{([\s\S]*?)if \(world.tick % stats.sampleInterval/);
        code += '\nfunction stepWorld(world) {' + body + '}';
    }
    return code + '\n' + local('checkpoint.js');
}
