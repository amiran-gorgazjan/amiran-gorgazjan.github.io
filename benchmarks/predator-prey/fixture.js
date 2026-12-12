// Runs in a private scope alongside one revision's classic scripts.
return function run({ width, clustered, ticks, draws, frames, snapshots }, seed) {
    const height = width / 2;
    let state = seed;
    Math.random = () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 2 ** 32;
    };
    nextCreatureId = 1;
    stats.frames = [];
    stats.pendingBirths = [];
    stats.lineages = new RabbitLineages();
    config.random = Array.from({ length: 10000 }, Math.random);
    const world = {
        width, height, tick: 0, grass: create2dArray(1, width, height),
        toughness: create2dArray(0.5, width, height), waste: new WasteField(),
        rabbits: [], wolves: [], rabbitField: create2dArray(null, width, height),
        wolfField: create2dArray(null, width, height),
        recordPredatorBirth() { stats.pendingBirths.push(world.tick); },
    };
    function spawn(Type, x, y) {
        const genetics = settings.genetics[Type.name];
        const animal = new Type({ x, y }, {
            energyGiven: genetics.energyGiven.value,
            birthingEnergy: genetics.birthingEnergy.value,
            minEatEnergy: genetics.minEatEnergy?.value,
            moveProbability: genetics.moveProbability.value,
        });
        animal.energy *= 0.4 + 1.8 * Math.random();
        animal.age = Math.floor(Math.random() * animal.maxAge);
        addCreature(world, animal);
    }
    for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
            if (clustered && (Math.abs(x - width / 2) > 40 || Math.abs(y - height / 2) > 30)) continue;
            const r = Math.random();
            if (r < 0.02) {
                world.grass[x][y] = typeof grassBarrier === 'undefined' ? null : grassBarrier;
                continue;
            }
            world.grass[x][y] = r < 0.08 ? 0 : Math.random() ** 2 * 2;
            world.toughness[x][y] = Math.random();
            if (Math.random() < 0.09) spawn(Rabbit, x, y);
            if (Math.random() < 0.012) spawn(Wolf, x, y);
        }
    }

    function time(n, action) {
        const start = performance.now();
        for (let i = 0; i < n; i++) action();
        // Avoid counting floating point noise in the timer as a win.
        const elapsed = Math.round((performance.now() - start) * 1000) / 1000;
        if (!elapsed) throw Error('Batch below timer resolution');
        return elapsed / n;
    }

    const step = time(ticks, () => stepWorld(world));
    const context = () => document.createElement('canvas').getContext('2d');
    const ground = context(), overlay = context();
    ground.canvas.width = width;
    ground.canvas.height = height;
    const terrainRenderer = new TerrainRenderer(ground, width, height);
    const creatureRenderer = new CreatureRenderer(overlay, world);
    const drawTerrain = () => terrainRenderer.render(world);
    const drawAnimals = () => creatureRenderer.render(world, {});
    drawTerrain();
    drawAnimals();
    const terrain = time(draws, drawTerrain);
    const animals = time(draws, drawAnimals);

    // Continue the same trajectory, including a sample every ten ticks.
    const frame = time(frames, () => {
        stepWorld(world);
        const tones = world.tick % stats.sampleInterval === 0 ? stats.measureWorldState(world) : undefined;
        terrainRenderer.render(world, tones);
        drawAnimals();
    });

    // Force readback outside of timing. Compare output, not private render buffers.
    const pixels = ctx => new Uint32Array(ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height).data.buffer);
    const output = { ground: pixels(ground), overlay: pixels(overlay) };
    ground.canvas.width = overlay.canvas.width = 0;
    const sample = time(snapshots, () => stats.measureWorldState(world));
    const snapshot = stats.frames.at(-1);
    output.snapshot = snapshot.terrain;
    output.rabbits = snapshot.rabbits.cells;
    output.wolves = snapshot.wolves.cells;
    const history = JSON.stringify(snapshot.traits, (_, value) => value instanceof Map ? [...value] : value);
    return { world, state, output, history, times: { step, terrain, animals, sample, frame } };
};
