// Runs in a private scope alongside one revision's classic scripts.
function syntheticWorld(width, clustered, seed) {
    const world = freshWorld(width, seed);
    const { height } = world;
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

    return world;
}

return function run({ width, clustered, ticks, draws, frames, snapshots }, seed, saved) {
    let world = saved ? restore(saved) : syntheticWorld(width, clustered, seed);
    const { height } = world;

    function time(n, action, layers) {
        const start = performance.now();
        for (let i = 0; i < n; i++) action();
        if (layers) for (const layer of layers) layer.sync();
        // Avoid counting floating point noise in the timer as a win.
        const elapsed = Math.round((performance.now() - start) * 1000) / 1000;
        if (!elapsed) throw Error('Batch below timer resolution');
        return elapsed / n;
    }

    // Keep the original synthetic workload's order. Evolved draws use tick 2000.
    let step;
    if (!saved) step = time(ticks, () => stepWorld(world));
    const isLive = trialName === 'live';
    const [ground, overlay] = typeof createWebGLTerrain === 'function'
        ? liveLayersForTest(width, height) : canvasLayers(width, height);
    const drawTerrain = () => ground.render(world);
    const drawAnimals = () => overlay.render(world);
    drawTerrain();
    drawAnimals();
    const output = {};
    if (isLive && saved) {
        output.initialGround = ground.pixels();
        output.initialOverlay = overlay.pixels();
    }
    const terrain = time(draws, drawTerrain, isLive && [ground]);
    const animals = time(draws, drawAnimals, isLive && [overlay]);

    if (saved) {
        step = time(ticks, () => stepWorld(world));
        // Start both the isolated update and combined frame at the checkpoint.
        world = restore(saved);
    }

    const frame = time(frames, () => {
        stepWorld(world);
        const tones = world.tick % stats.sampleInterval === 0 ? stats.measureWorldState(world) : undefined;
        ground.render(world, tones);
        drawAnimals();
    }, isLive && [ground, overlay]);

    output.ground = ground.pixels();
    output.overlay = overlay.pixels();
    const sample = time(snapshots, () => stats.measureWorldState(world));
    const snapshot = stats.frames.at(-1);
    output.snapshot = snapshot.terrain;
    output.rabbits = snapshot.rabbits.cells;
    output.wolves = snapshot.wolves.cells;
    const history = JSON.stringify(snapshot.traits, (_, value) => value instanceof Map ? [...value] : value);
    return { world, state: randomState, output, history, times: { step, terrain, animals, sample, frame } };
};
