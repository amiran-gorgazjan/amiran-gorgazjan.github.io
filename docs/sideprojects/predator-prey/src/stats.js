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

function countTrait(bins, value, scale) {
    const bin = Math.round(value * scale) / scale;
    bins.set(bin, (bins.get(bin) ?? 0) + 1);
}

function measureTraits(animals, keys) {
    const distributions = {};
    for (const key of keys) {
        const { scale } = traitDefinitions[key];
        const bins = new Map();
        for (const animal of animals) {
            countTrait(bins, traitValue(animal, key), scale);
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
            vegetation: { toughness: new Map() },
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

        const terrain = new Uint16Array(world.width * world.height);
        for (let y = 0; y < world.height; y++) {
            for (let x = 0; x < world.width; x++) {
                const energy = world.grass[x][y];
                const toughness = world.toughness[x][y];
                terrain[y * world.width + x] = grassTone(energy, settings.maxVegetationEnergy.value, toughness);
                if (energy > 0) {
                    countTrait(traits.vegetation.toughness, toughness, traitDefinitions.toughness.scale);
                }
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
