const traitDefinitions = {
    energyGiven: { label: 'Offspring energy', scale: 100, logScale: true },
    birthingEnergy: { label: 'Birth threshold', scale: 100, logScale: true },
    breedingCooldown: { label: 'Breeding cooldown', scale: 1, unit: 'ticks', logScale: true },
    moveProbability: { label: 'Move probability', scale: 1, unit: '%', max: 100 },
    digestion: { label: 'Digestion specialization', scale: 100, max: 1 },
    adjacentGrazingProbability: { label: 'Adjacent grazing probability', scale: 1, unit: '%', max: 100 },
    toughness: { label: 'Toughness', scale: 100, max: 1 },
    minEatEnergy: { label: 'Minimum digestible grass energy', scale: 1000, logScale: true },
};

const populationTraits = {
    rabbits: Object.keys(settings.genetics.Rabbit),
    wolves: Object.keys(settings.genetics.Wolf),
    vegetation: ['toughness'],
};

function traitValue(animal, key) {
    if (key === 'breedingCooldown') return Math.round(animal.breedingCooldown);
    if (traitDefinitions[key].unit === '%') return animal[key] * 100;
    return animal[key];
}

function measureTraits(animals, keys) {
    const distributions = {};
    for (const key of keys) {
        const { scale } = traitDefinitions[key];
        // Count integer bin indices. Convert back to display units once per bin.
        const counts = new Map();
        for (const animal of animals) {
            const bin = Math.round(traitValue(animal, key) * scale);
            counts.set(bin, (counts.get(bin) ?? 0) + 1);
        }
        const bins = new Map();
        for (const [bin, count] of counts) bins.set(bin / scale, count);
        distributions[key] = bins;
    }
    return distributions;
}

const stats = {
    sampleInterval: 10,
    maxSamples: 180,
    frames: [],
    pendingBirths: [],
    lineages: new RabbitLineages(),

    measureWorldState(world) {
        const lineages = this.lineages.measure(world.rabbits);
        const traits = {
            rabbits: measureTraits(world.rabbits, populationTraits.rabbits),
            wolves: measureTraits(world.wolves, populationTraits.wolves),
            vegetation: { toughness: new Map() },
        };
        const CellArray = world.width * world.height > 2 ** 16 ? Uint32Array : Uint16Array;
        const rabbitCells = new CellArray(world.rabbits.length);
        const rabbitLineages = new Uint32Array(world.rabbits.length);
        const wolfCells = new CellArray(world.wolves.length);

        for (let index = 0; index < world.rabbits.length; index++) {
            const rabbit = world.rabbits[index];
            rabbitCells[index] = rabbit.y * world.width + rabbit.x;
            rabbitLineages[index] = rabbit.lineageId;
        }
        for (let index = 0; index < world.wolves.length; index++) {
            const wolf = world.wolves[index];
            wolfCells[index] = wolf.y * world.width + wolf.x;
        }

        // Toughness is bounded in [0, 1]. Count in integer bins and only
        // hash each distinct value once, preserving first-seen chart order.
        const { scale } = traitDefinitions.toughness;
        const counts = new Uint32Array(scale + 1);
        const used = [];
        const terrain = new Uint16Array(world.width * world.height);
        for (let y = 0; y < world.height; y++) {
            for (let x = 0; x < world.width; x++) {
                const energy = world.grass[x][y];
                const toughness = world.toughness[x][y];
                terrain[y * world.width + x] = grassTone(energy, settings.maxVegetationEnergy.value, toughness);
                if (energy > 0) {
                    const bin = Math.round(toughness * scale);
                    if (counts[bin]++ === 0) used.push(bin);
                }
            }
        }

        for (const bin of used) {
            traits.vegetation.toughness.set(bin / scale, counts[bin]);
        }

        this.frames.push({
            tick: world.tick,
            width: world.width,
            height: world.height,
            terrain,
            rabbits: { length: rabbitCells.length, cells: rabbitCells, lineages: rabbitLineages },
            wolves: { length: wolfCells.length, cells: wolfCells },
            traits,
            lineages,
            predatorBirths: this.pendingBirths,
        });
        this.pendingBirths = [];
        if (this.frames.length > this.maxSamples) {
            this.frames.shift();
        }
        // Reuse these exact tones for the live draw on sampling ticks.
        return terrain;
    },
};
