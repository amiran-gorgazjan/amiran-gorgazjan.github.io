// Occupancy is flat. Keep column views of contiguous terrain for the existing
// growth, statistics and drawing loops. Cell IDs are x * height + y.
function flatGrid(value, width, height) {
    if (value === null) {
        const cells = new Array(width * height).fill(null);
        cells.height = height;
        return cells;
    }
    const storage = new Float64Array(width * height).fill(value);
    const columns = Array.from({ length: width }, (_, x) => storage.subarray(x * height, (x + 1) * height));
    columns.storage = storage;
    return columns;
}

function prepareNeighbors({ width, height, grass, rabbitField, wolfField }) {
    const table = new Int32Array(width * height * 8);
    for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
            for (let i = 0; i < 8; i++) {
                const offset = config.r1Offsets[i];
                const nx = fast_mod(x + offset[0], width);
                const ny = fast_mod(y + offset[1], height);
                table[(x * height + y) * 8 + i] = isBlockedMove(grass, x, y, nx, ny) ? -1 : nx * height + ny;
            }
        }
    }
    rabbitField.neighbors = wolfField.neighbors = table;
}

Creature.prototype.getFreePosition = function ({ ownField, eatField, grassField, toughness }, avoidField, scent) {
    const { height, neighbors } = ownField;
    const base = (this.x * height + this.y) * 8;
    const start = Math.floor(config.random[this.pointer] * 8);
    const rabbit = this instanceof Rabbit;
    let best = -1;
    let bestScore = -Infinity;
    for (let i = 0; i < 8; i++) {
        const cell = neighbors[base + ((start + i) & 7)];
        if (cell < 0 || ownField[cell] || avoidField?.[cell]) continue;
        const hasFood = rabbit
            ? grassField.storage[cell] * this.foodMatch(toughness.storage[cell]) >= this.minEatEnergy
            : eatField[cell] !== null && !eatField[cell].isHidden(grassField, toughness);
        const mark = scent?.get(cell);
        let score = hasFood ? 2 : 0;
        if (mark && rabbit) score -= 3 * mark.count;
        else if (!hasFood && mark?.owners?.some(id => id !== this.id)) score = 1;
        if (score === 2) {
            best = cell;
            break;
        }
        if (score > bestScore || (score === bestScore && !hasFood)) {
            best = cell;
            bestScore = score;
        }
    }
    return best < 0 ? false : { x: Math.floor(best / height), y: best % height };
};
