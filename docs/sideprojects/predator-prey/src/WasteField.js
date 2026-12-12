class WasteField {
    active = [];
    pending = [];
    foxScent = null;

    deposit({ x, y, id }, species, metabolicLoss) {
        const energy = Math.min(metabolicLoss, grassGrowthPerUpdate(settings));
        this.pending.push({ x, y, id, species, energy });
    }

    advance({ grass, toughness }) {
        const maxEnergy = settings.maxVegetationEnergy.value;
        for (const { x, y, energy } of this.active) {
            const grassEnergy = grass[x]?.[y];
            if (grassEnergy >= 0 && grassEnergy < maxEnergy) {
                grass[x][y] = Math.min(grassCapacity(toughness[x][y], maxEnergy), grassEnergy + energy);
            }
        }
        this.active = this.pending;
        this.pending = [];
        this.rebuildScent(grass);
    }

    terrainChanged(grass) {
        this.active = this.active.filter(({ x, y }) => grass[x]?.[y] >= 0);
        this.rebuildScent(grass);
    }

    rebuildScent(grass) {
        const width = grass.length;
        const height = grass[0].length;
        const length = width * height;
        if (!this.foxScent && !this.active.length) return;
        if (this.foxScent?.counts.length !== length) {
            this.foxScent = { counts: new Uint32Array(length), owners: new Float64Array(length), size: 0 };
        }

        const scent = this.foxScent;
        if (scent.size) {
            scent.counts.fill(0);
            scent.owners.fill(0);
            scent.size = 0;
        }
        for (const { x, y, id, species } of this.active) {
            if (species !== 'fox') continue;

            // Owners matter only at the deposit. Zero means no owner, -1 means
            // multiple foxes, so any fox here can detect another fox's scent.
            const center = x + y * width;
            const owner = scent.owners[center];
            scent.owners[center] = owner && owner !== id ? -1 : id;
            if (scent.counts[center]++ === 0) scent.size++;
            for (const offset of config.r1Offsets) {
                const nx = fast_mod(x + offset[0], width);
                const ny = fast_mod(y + offset[1], height);
                if (isBlockedMove(grass, x, y, nx, ny)) continue;
                if (scent.counts[nx + ny * width]++ === 0) scent.size++;
            }
        }
    }
}
