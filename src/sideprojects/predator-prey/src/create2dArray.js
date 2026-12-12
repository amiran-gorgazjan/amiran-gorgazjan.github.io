// Energy is nonnegative. Keep barriers numeric so terrain stays in double precision
// even in columns containing walls. Occupancy grids still hold objects or null.
const grassBarrier = -1;

function create2dArray(defaultValue, width, height) {
    const Column = typeof defaultValue === 'number' ? Float64Array : Array;
    return Array.from({ length: width }, () => new Column(height).fill(defaultValue));
}

function resizeField(field, width, height, fillValue) {
    const resized = create2dArray(fillValue, width, height);
    for (let x = 0; x < Math.min(width, field.length); x++) {
        const rows = Math.min(height, field[x].length);
        for (let y = 0; y < rows; y++) {
            resized[x][y] = field[x][y];
        }
    }
    return resized;
}
