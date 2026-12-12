return function run({ width, draws, frames }, seed, saved) {
    const world = restore(saved);
    const [ground, overlay] = typeof gpuLayers === 'function'
        ? gpuLayers(width, world.height) : canvasLayers(width, world.height);
    function time(n, action, layers) {
        const start = performance.now();
        for (let i = 0; i < n; i++) action();
        // Force completion once per batch. Otherwise GPU command submission
        // alone can appear faster than actually drawing the requested frames.
        for (const layer of layers) layer.sync();
        return Math.round((performance.now() - start) * 1000) / 1000 / n;
    }

    const drawGround = () => ground.render(world);
    const drawAnimals = () => overlay.render(world);
    drawGround();
    drawAnimals();
    const output = { initialGround: ground.pixels(), initialOverlay: overlay.pixels() };
    const terrain = time(draws, drawGround, [ground]);
    const animals = time(draws, drawAnimals, [overlay]);
    const frame = time(frames, () => {
        stepWorld(world);
        const tones = world.tick % stats.sampleInterval === 0 ? stats.measureWorldState(world) : undefined;
        ground.render(world, tones);
        overlay.render(world);
    }, [ground, overlay]);
    output.ground = ground.pixels();
    output.overlay = overlay.pixels();
    const history = JSON.stringify(stats.frames.at(-1).traits, (_, v) => v instanceof Map ? [...v] : v);
    return { world, state: randomState, output, history, times: { terrain, animals, frame } };
};
