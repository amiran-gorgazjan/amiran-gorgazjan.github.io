// Own id, zero for none, or -1 when multiple foxes marked the same cell.
WasteField.prototype.rebuildScent = function (grass) {
    const width = grass.length;
    const height = grass[0].length;
    const length = width * height;
    if (this.foxScent.counts?.length !== length) {
        this.foxScent = { counts: new Uint32Array(length), owners: new Float64Array(length), size: 0 };
    }
    const scent = this.foxScent;
    scent.counts.fill(0);
    scent.owners.fill(0);
    scent.size = 0;
    for (const { x, y, id, species } of this.active) {
        if (species !== 'fox') continue;
        const center = x + y * width;
        const owner = scent.owners[center];
        scent.owners[center] = owner && owner !== id ? -1 : id;
        if (!scent.counts[center]++) scent.size++;
        for (const offset of config.r1Offsets) {
            const nx = fast_mod(x + offset[0], width);
            const ny = fast_mod(y + offset[1], height);
            if (isBlockedMove(grass, x, y, nx, ny)) continue;
            if (!scent.counts[nx + ny * width]++) scent.size++;
        }
    }
};
