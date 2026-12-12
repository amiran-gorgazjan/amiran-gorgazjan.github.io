class WasteField {
    active = [];
    pending = [];
    foxScent = new Map();

    deposit({ x, y, id }, species, metabolicLoss) {
        const energy = Math.min(metabolicLoss, grassGrowthPerUpdate(settings));
        this.pending.push({ x, y, id, species, energy });
    }

    advance({ grass, toughness }) {
        const maxEnergy = settings.maxVegetationEnergy.value;
        for (const { x, y, energy } of this.active) {
            const grassEnergy = grass[x]?.[y];
            if (grassEnergy != null && grassEnergy < maxEnergy) {
                grass[x][y] = Math.min(grassCapacity(toughness[x][y], maxEnergy), grassEnergy + energy);
            }
        }
        this.active = this.pending;
        this.pending = [];
        this.rebuildScent(grass);
    }

    terrainChanged(grass) {
        this.active = this.active.filter(({ x, y }) => grass[x]?.[y] != null);
        this.rebuildScent(grass);
    }

    rebuildScent(grass) {
        const width = grass.length;
        const height = grass[0].length;
        const offsets = [[0, 0], ...config.r1Offsets];
        this.foxScent.clear();
        for (const { x, y, id, species } of this.active) {
            if (species !== 'fox') {
                continue;
            }
            for (const [dx, dy] of offsets) {
                const nextX = fast_mod(x + dx, width);
                const nextY = fast_mod(y + dy, height);
                if (isBlockedMove(grass, x, y, nextX, nextY)) {
                    continue;
                }

                const cell = nextX + nextY * width;
                let scent = this.foxScent.get(cell);
                if (!scent) {
                    scent = { count: 0 };
                    this.foxScent.set(cell, scent);
                }
                scent.count += 1;
                if (dx === 0 && dy === 0) {
                    (scent.owners ??= []).push(id);
                }
            }
        }
    }
}
