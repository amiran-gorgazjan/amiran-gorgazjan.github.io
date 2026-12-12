const traitDefinitions = {
    energyGiven: { label: 'Offspring energy', scale: 100 },
    birthingEnergy: { label: 'Birth threshold', scale: 100 },
    breedingCooldown: { label: 'Breeding cooldown', scale: 1, unit: 'ticks' },
    moveProbability: { label: 'Move probability', scale: 1, unit: '%' },
    minEatEnergy: { label: 'Minimum grass energy', scale: 1000 },
};

const populationTraits = {
    rabbits: Object.keys(settings.genetics.Rabbit),
    wolves: Object.keys(settings.genetics.Wolf),
};

function traitValue(animal, key) {
    if (key === 'breedingCooldown') return Math.round(animal.breedingCooldown);
    if (key === 'moveProbability') return animal.moveProbability * 100;
    return animal[key];
}

function measureTraits(animals, keys) {
    const distributions = {};
    for (const key of keys) {
        const { scale } = traitDefinitions[key];
        const bins = new Map();
        for (const animal of animals) {
            const bin = Math.round(traitValue(animal, key) * scale) / scale;
            bins.set(bin, (bins.get(bin) ?? 0) + 1);
        }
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
        };
        const CellArray = world.width * world.height > 2 ** 16 ? Uint32Array : Uint16Array;
        const rabbitCells = new CellArray(world.rabbits.length);
        const rabbitLineages = new Uint32Array(world.rabbits.length);
        const wolfCells = new CellArray(world.wolves.length);

        for (const [index, rabbit] of world.rabbits.entries()) {
            rabbitCells[index] = rabbit.y * world.width + rabbit.x;
            rabbitLineages[index] = rabbit.lineageId;
        }
        for (const [index, wolf] of world.wolves.entries()) {
            wolfCells[index] = wolf.y * world.width + wolf.x;
        }

        const terrain = new Uint8Array(world.width * world.height);
        for (let y = 0; y < world.height; y++) {
            for (let x = 0; x < world.width; x++) {
                terrain[y * world.width + x] = grassTone(world.grass[x][y], settings.maxVegetationEnergy.value);
            }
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
    },
};
