// Runs alongside the demo's classic scripts. Randomness is local to this variant.
let randomState;
function random() {
    randomState = (Math.imul(randomState, 1664525) + 1013904223) >>> 0;
    return randomState / 2 ** 32;
}

function freshWorld(width, seed) {
    randomState = seed;
    Math.random = random;
    nextCreatureId = 1;
    stats.frames = [];
    stats.pendingBirths = [];
    stats.lineages = new RabbitLineages();
    config.random = Array.from({ length: 10000 }, random);
    const height = width / 2;
    const world = {
        width, height, tick: 0, grass: create2dArray(1, width, height),
        toughness: create2dArray(0.5, width, height), waste: new WasteField(),
        rabbits: [], wolves: [], rabbitField: create2dArray(null, width, height),
        wolfField: create2dArray(null, width, height),
        recordPredatorBirth() { stats.pendingBirths.push(world.tick); },
    };
    return world;
}

function evolve(width, seed) {
    const world = freshWorld(width, seed);
    stats.measureWorldState(world);
    const genes = settings.genetics.Rabbit;
    addCreature(world, new Rabbit({ x: width / 2, y: Math.floor(world.height / 2) }, {
        energyGiven: genes.energyGiven.value,
        birthingEnergy: genes.birthingEnergy.value,
        minEatEnergy: genes.minEatEnergy.value,
        moveProbability: genes.moveProbability.value,
    }));
    return world;
}

function advanceTo(world, tick) {
    while (world.tick < tick) {
        stepWorld(world);
        if (world.tick % stats.sampleInterval === 0) stats.measureWorldState(world);
    }
}

function capture(world) {
    // Preserve identity of shared ancestors without serializing whole family trees per rabbit.
    const indices = new Map();
    const ancestors = [];
    function index(node) {
        if (!node) return null;
        if (!indices.has(node)) {
            const parent = index(node.parent);
            indices.set(node, ancestors.length);
            ancestors.push({ ...node, parent });
        }
        return indices.get(node);
    }
    return {
        width: world.width, tick: world.tick, randomState, nextCreatureId, random: config.random,
        grass: world.grass.map(column => Array.from(column)),
        toughness: world.toughness.map(column => Array.from(column)),
        rabbits: world.rabbits.map(r => ({ ...r, ancestry: index(r.ancestry) })),
        wolves: world.wolves, ancestors, lineages: stats.lineages, pendingBirths: stats.pendingBirths,
        active: world.waste.active, pending: world.waste.pending,
    };
}

function restore(saved) {
    const world = freshWorld(saved.width, 0);
    world.tick = saved.tick;
    for (let x = 0; x < world.width; x++) {
        for (let y = 0; y < world.height; y++) {
            world.grass[x][y] = saved.grass[x][y];
            world.toughness[x][y] = saved.toughness[x][y];
        }
    }
    const ancestors = [];
    for (const node of saved.ancestors) {
        ancestors.push({ ...node, parent: ancestors[node.parent] ?? null });
    }
    for (const animal of saved.rabbits) {
        const rabbit = Object.assign(new Rabbit(animal, animal), animal);
        rabbit.ancestry = ancestors[animal.ancestry];
        addCreature(world, rabbit);
    }
    for (const animal of saved.wolves) {
        addCreature(world, Object.assign(new Wolf(animal, animal), animal));
    }
    Object.assign(stats.lineages, saved.lineages);
    stats.pendingBirths = saved.pendingBirths.slice();
    world.waste.active = saved.active.slice();
    world.waste.pending = saved.pending.slice();
    world.waste.rebuildScent(world.grass);
    config.random = saved.random.slice();
    randomState = saved.randomState;
    nextCreatureId = saved.nextCreatureId;
    return world;
}
