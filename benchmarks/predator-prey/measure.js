const scenarios = checkpoints ? [
    { name: 'evolved-300', width: 300, ticks: 20, draws: 96, frames: 20, snapshots: 5 },
    { name: 'evolved-600', width: 600, ticks: 20, draws: 24, frames: 20, snapshots: 1 },
] : [
    { name: 'colony', width: 300, clustered: true, ticks: 32, draws: 96, frames: 30, snapshots: 5 },
    { name: 'mixed', width: 600, clustered: false, ticks: 8, draws: 24, frames: 10, snapshots: 1 },
];
function check(a, b, seed) {
    const fail = part => { throw Error('Mismatch in ' + part + ' for seed ' + seed); };
    if (a.state !== b.state) fail('random stream');
    if (a.history !== b.history) fail('trait histograms');
    for (const layer of Object.keys(a.output)) {
        const left = a.output[layer], right = b.output[layer];
        if (left.length !== right.length) fail(layer);
        let differences = 0;
        for (let i = 0; i < left.length; i++) {
            if (left[i] === right[i]) continue;
            // The float32 WebGL terrain shader can round a few colors differently.
            if (!['gpu', 'live'].includes(trialName) || !['ground', 'initialGround'].includes(layer)) fail(layer);
            if (++differences > 2) fail(layer);
            for (let bit = 0; bit < 32; bit += 8) {
                if (Math.abs(((left[i] >>> bit) & 255) - ((right[i] >>> bit) & 255)) > 2) fail(layer);
            }
        }
    }
    for (const key of ['grass', 'toughness']) {
        for (let x = 0; x < a.world.width; x++) {
            const left = a.world[key][x], right = b.world[key][x];
            for (let y = 0; y < left.length; y++) if ((left[y] ?? -1) !== (right[y] ?? -1)) fail(key);
        }
    }
    for (const key of ['rabbits', 'wolves']) {
        const left = a.world[key], right = b.world[key];
        if (left.length !== right.length) fail(key);
        for (let i = 0; i < left.length; i++) {
            const l = left[i], r = right[i];
            if (l.id !== r.id || l.x !== r.x || l.y !== r.y || l.energy !== r.energy || l.age !== r.age) fail(key);
        }
    }
}

const samples = [];
// Separate the order generator from both simulations.
let order = seed >>> 0;
for (let i = -4; i < pairs; i++) {
    for (const scenario of scenarios) {
        order = (Math.imul(order, 1664525) + 1013904223) >>> 0;
        const first = order >>> 31;
        const saved = checkpoints?.[scenario.width];
        const trial = saved ? saved.randomState : (seed + Math.imul(i, 2654435761)) >>> 0;
        const runs = [];
        for (const index of [first, 1 - first]) runs[index] = variants[index](scenario, trial, saved);
        const [a, b] = runs;
        check(a, b, trial);
        if (i >= 0) samples.push({ scenario: scenario.name, pair: i + 1, seed: trial, first: first ? 'after' : 'before',
            before: a.times, after: b.times, rabbits: a.world.rabbits.length, foxes: a.world.wolves.length });
    }
}
