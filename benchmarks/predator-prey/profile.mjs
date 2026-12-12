import { Session } from 'node:inspector/promises';
import { fixture } from './fixtures.mjs';
import { simulation } from './simulation.mjs';

function load() {
    return new Function('Math', simulation() +
        '\nreturn { restore, stepWorld, config, Creature, Rabbit };')(Object.create(Math));
}

// Collect counters separately. No proxies or wrappers are present in timed runs.
function searches(saved) {
    const { restore, stepWorld, config, Creature, Rabbit } = load();
    const world = restore(saved);
    const original = Creature.prototype.getFreePosition;
    const offsets = config.r1Offsets;
    let probes = 0;
    const counted = new Proxy(offsets, {
        get(target, key) {
            if (key !== 'length') probes++;
            return target[key];
        },
    });
    const data = {};
    const grazers = new Set();
    const graze = Rabbit.prototype.tryGraze;
    let grazing = false;
    Rabbit.prototype.tryGraze = function (fields) {
        grazing = true;
        const result = graze.call(this, fields);
        grazing = false;
        return result;
    };
    Creature.prototype.getFreePosition = function (fields, avoid, scent) {
        const rabbit = this instanceof Rabbit;
        const moving = avoid === null;
        const reason = moving ? 'move' : avoid ? 'escape' : grazing ? 'graze' : 'birth';
        const key = (rabbit ? 'rabbit-' : 'fox-') + reason;
        const row = data[key] ??= {
            calls: 0, probes: 0, allEight: 0, scent: 0, afterGraze: 0, repeatedWithoutScent: 0,
            noAdjacentPreyWithoutScent: 0,
        };
        row.calls++;
        if (scent) row.scent++;
        if (moving && grazers.has(this)) {
            row.afterGraze++;
            if (!scent) row.repeatedWithoutScent++;
        }
        if (!rabbit && !scent && offsets.every(([dx, dy]) => {
            const x = (this.x + dx + world.width) % world.width;
            const y = (this.y + dy + world.height) % world.height;
            return !world.rabbitField[x][y];
        })) row.noAdjacentPreyWithoutScent++;
        if (reason === 'graze') grazers.add(this);
        probes = 0;
        config.r1Offsets = counted;
        const result = original.call(this, fields, avoid, scent);
        config.r1Offsets = offsets;
        row.probes += probes;
        if (probes >= 8) row.allEight++;
        return result;
    };
    for (let i = 0; i < 20; i++) {
        grazers.clear();
        stepWorld(world);
    }
    return data;
}

async function sample(saved) {
    const { restore, stepWorld } = load();
    function batch() {
        const world = restore(saved);
        for (let i = 0; i < 20; i++) stepWorld(world);
    }
    for (let i = 0; i < 5; i++) batch();
    const session = new Session();
    session.connect();
    await session.post('Profiler.enable');
    await session.post('Profiler.setSamplingInterval', { interval: 100 });
    await session.post('Profiler.start');
    for (let i = 0; i < 40; i++) batch();
    const { profile } = await session.post('Profiler.stop');
    session.disconnect();

    // Restrict the denominator to samples in stepWorld, excluding fixture restore.
    const nodes = new Map(profile.nodes.map(node => [node.id, node]));
    const self = {}, inclusive = {};
    const stack = new Set();
    function visit(node, inStep) {
        const name = node.callFrame.functionName || '(anonymous)';
        inStep ||= name === 'stepWorld';
        // The base and derived classes both define step(). Count overlap once.
        const outermost = !stack.has(name);
        stack.add(name);
        let hits = node.hitCount;
        for (const id of node.children ?? []) hits += visit(nodes.get(id), inStep);
        if (outermost) stack.delete(name);
        if (inStep) {
            self[name] = (self[name] ?? 0) + node.hitCount;
            if (outermost) inclusive[name] = (inclusive[name] ?? 0) + hits;
        }
        return hits;
    }
    visit(profile.nodes[0], false);
    return { self, inclusive };
}

const report = [];
for (const width of [300, 600]) {
    const { info, saved } = fixture(width);
    report.push({ info, samples: await sample(saved), searches: searches(saved) });
}
console.log(JSON.stringify({ node: process.version, ticks: 20, report }, null, 2));
