function grassGrowthPerUpdate(settings) {
    return settings.grassGrowthRate.value * 0.01;
}

function grassCapacity(toughness, maxEnergy) {
    return maxEnergy * (0.25 + 0.75 * toughness);
}

function grassShelter(energy, toughness) {
    const capacity = grassCapacity(toughness, settings.maxVegetationEnergy.value);
    return toughness * Math.min(1, energy / capacity);
}

function seedGrass(grass, toughness, x, y, growthRate) {
    const start = Math.floor(Math.random() * config.r1Offsets.length);
    for (let i = 0; i < config.r1Offsets.length; i++) {
        const [dx, dy] = config.r1Offsets[(start + i) % config.r1Offsets.length];
        const nx = fast_mod(x + dx, grass.length);
        const ny = fast_mod(y + dy, grass[0].length);
        // A seedling cannot spread again in the same growth step.
        if (grass[nx][ny] <= 1.5 * growthRate || isBlockedMove(grass, x, y, nx, ny)) {
            continue;
        }
        const parent = toughness[nx][ny];
        if (Math.random() < 1 - 0.5 * parent) {
            return settings.evolve.value && Math.random() < settings.mutationRate
                ? mutateTrait(parent) : parent;
        }
    }
    return toughness[x][y];
}

function updateGrass({ grass, toughness }, settings) {
    const maxEnergy = settings.maxVegetationEnergy.value;
    const growthRate = grassGrowthPerUpdate(settings);

    for (let x = 0; x < grass.length; x++) {
        const column = grass[x];
        const traits = toughness[x];
        for (let y = 0; y < column.length; y++) {
            const energy = column[y];
            if (energy === grassBarrier) {
                continue;
            }
            if (energy === 0) {
                traits[y] = seedGrass(grass, toughness, x, y, growthRate);
            }
            const trait = traits[y];
            column[y] = Math.min(grassCapacity(trait, maxEnergy), energy + growthRate * (1.5 - trait));
        }
    }
}
