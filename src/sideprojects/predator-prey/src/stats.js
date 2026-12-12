const stats = {
    sampleInterval: 10,
    maxSamples: 180,
    frames: [],
    pendingBirths: [],
    lineages: new RabbitLineages(),

    measureWorldState(world) {
        const lineages = this.lineages.measure(world.rabbits);
        const traits = { rabbits: new Map(), wolves: new Map() };
        const CellArray = world.width * world.height > 2 ** 16 ? Uint32Array : Uint16Array;
        const rabbitCells = new CellArray(world.rabbits.length);
        const rabbitLineages = new Uint32Array(world.rabbits.length);
        const wolfCells = new CellArray(world.wolves.length);

        for (const [index, rabbit] of world.rabbits.entries()) {
            const bin = Math.round(rabbit.energyGiven * 100);
            traits.rabbits.set(bin, (traits.rabbits.get(bin) ?? 0) + 1);
            rabbitCells[index] = rabbit.y * world.width + rabbit.x;
            rabbitLineages[index] = rabbit.lineageId;
        }
        for (const [index, wolf] of world.wolves.entries()) {
            const bin = Math.round(wolf.energyGiven * 100);
            traits.wolves.set(bin, (traits.wolves.get(bin) ?? 0) + 1);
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
