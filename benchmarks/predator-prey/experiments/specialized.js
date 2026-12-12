// Specialize the common searches with no scent or escape exclusions.
// Scent and escape keep the original scoring and tie-breaking rules.
Rabbit.prototype.getFreePosition = function (fields, avoid, scent) {
    if (avoid || scent) return Creature.prototype.getFreePosition.call(this, fields, avoid, scent);
    const { ownField, grassField, toughness } = fields;
    const offsets = config.r1Offsets;
    const start = Math.floor(config.random[this.pointer] * offsets.length);
    let lastX = -1, lastY;
    for (let i = 0; i < offsets.length; i++) {
        const offset = offsets[fast_mod(start + i, offsets.length)];
        const x = fast_mod(this.x + offset[0], ownField.length);
        const y = fast_mod(this.y + offset[1], ownField[0].length);
        if (ownField[x][y] || isBlockedMove(grassField, this.x, this.y, x, y)) continue;
        if (grassField[x][y] * this.foodMatch(toughness[x][y]) >= this.minEatEnergy) return { x, y };
        lastX = x;
        lastY = y;
    }
    return lastX < 0 ? false : { x: lastX, y: lastY };
};

Wolf.prototype.getFreePosition = function (fields, avoid, scent) {
    if (avoid || scent) return Creature.prototype.getFreePosition.call(this, fields, avoid, scent);
    const { ownField, eatField, grassField, toughness } = fields;
    const offsets = config.r1Offsets;
    const start = Math.floor(config.random[this.pointer] * offsets.length);
    // Inspect only prey in forward order. Hidden checks consume randomness.
    for (let i = 0; i < offsets.length; i++) {
        const offset = offsets[fast_mod(start + i, offsets.length)];
        const x = fast_mod(this.x + offset[0], ownField.length);
        const y = fast_mod(this.y + offset[1], ownField[0].length);
        const prey = eatField[x][y];
        if (prey && !ownField[x][y] && !isBlockedMove(grassField, this.x, this.y, x, y)
            && !prey.isHidden(grassField, toughness)) return { x, y };
    }
    // A tie without food picks the last free position.
    for (let i = offsets.length - 1; i >= 0; i--) {
        const offset = offsets[fast_mod(start + i, offsets.length)];
        const x = fast_mod(this.x + offset[0], ownField.length);
        const y = fast_mod(this.y + offset[1], ownField[0].length);
        if (!ownField[x][y] && !isBlockedMove(grassField, this.x, this.y, x, y)) return { x, y };
    }
    return false;
};
