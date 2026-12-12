import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { simulation } from './simulation.mjs';

// Pin evolution so changes to the candidate cannot silently change the workload.
const revision = 'ccdf65f86c66b3103c5743f174d9d288fd7561e9';
const seed = 12345;
const hash = text => createHash('sha256').update(text).digest('hex');
const cache = new URL('./cache/', import.meta.url);

export function fixture(width) {
    const file = new URL(`${revision.slice(0, 7)}-${seed}-${width}-2000.json.gz`, cache);
    if (!existsSync(file)) {
        const api = new Function('Math', simulation(revision) +
            '\nreturn { evolve, advanceTo, capture, restore };')(Object.create(Math));
        const world = api.evolve(width, seed);
        for (let tick = 200; tick <= 2000; tick += 200) {
            api.advanceTo(world, tick);
            console.error(`${width} × ${world.height} tick ${tick}: ${world.rabbits.length} rabbits, ${world.wolves.length} foxes`);
        }
        const json = JSON.stringify(api.capture(world));
        api.advanceTo(world, 2010);
        const expected = hash(JSON.stringify(api.capture(world)));
        const resumed = api.restore(JSON.parse(json));
        api.advanceTo(resumed, 2010);
        if (hash(JSON.stringify(api.capture(resumed))) !== expected) throw Error('Checkpoint replay diverged');
        mkdirSync(cache, { recursive: true });
        writeFileSync(file, gzipSync(json));
    }
    const json = gunzipSync(readFileSync(file)).toString();
    const saved = JSON.parse(json);
    if (saved.tick !== 2000 || saved.width !== width) throw Error('Wrong checkpoint');
    const info = { width, tick: saved.tick, seed, revision, sha256: hash(json),
        rabbits: saved.rabbits.length, foxes: saved.wolves.length };
    return { saved, info };
}
