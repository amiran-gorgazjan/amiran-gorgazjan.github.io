import { local } from '../simulation.mjs';

// Apply changes to the in-memory simulation only. Fail if the target has drifted.
function edit(source, from, to) {
    if (source.split(from).length !== 2) throw Error('Expected one occurrence of ' + from);
    return source.replace(from, () => to);
}

export function experiment(source, name) {
    switch (name) {
    case 'exact':
        return source + '\n' + local('experiments/gpu.js') + '\n' + local('experiments/exact.js');
    case 'gpu':
        return source + '\n' + local('experiments/gpu.js');
    case 'specialized':
        return source + '\n' + local('experiments/specialized.js');
    case 'reuse':
        // Within a rabbit's turn the grazing search has the same start, neighbors
        // and tie rules as an unscented move. Keep false distinct from untried.
        source = edit(source, 'tryGraze(fields) {', 'tryGraze(fields) {\n        fields.grazePosition = undefined;');
        source = edit(source, 'const neighbor = this.getFreePosition(fields);',
            'const neighbor = fields.grazePosition = this.getFreePosition(fields);');
        return edit(source, 'const pos = this.getFreePosition(fields, null, respondToScent ? scent : null);',
            `const pos = isRabbit && !respondToScent && fields.grazePosition !== undefined
            ? fields.grazePosition
            : this.getFreePosition(fields, null, respondToScent ? scent : null);`);
    case 'dense':
        source = edit(source, `const mark = scent?.get(x + y * width);
            let score = hasFood ? 2 : 0;
            if (mark && isRabbit) {
                score -= 3 * mark.count;
            } else if (!hasFood && mark?.owners?.some(id => id !== this.id)) {
                score = 1;
            }`, `let score = hasFood ? 2 : 0;
            if (scent) {
                const cell = x + y * width;
                if (isRabbit) score -= 3 * scent.counts[cell];
                else if (!hasFood && scent.owners[cell] && scent.owners[cell] !== this.id) score = 1;
            }`);
        return source + '\n' + local('experiments/dense.js');
    case 'flat':
        // Convert occupancy reads/writes, including births, fleeing and deaths.
        for (const [grid, pos] of [
            ['field', 'creature'], ['field', 'this'], ['predatorField', 'pos'],
            ['ownField', 'pos'], ['ownField', 'this'], ['eatField', 'this'],
            ['fields.predatorField', 'this'],
        ]) {
            const lookup = `${grid}[${pos}.x][${pos}.y]`;
            if (!source.includes(lookup)) throw Error('Missing ' + lookup);
            source = source.replaceAll(lookup, `${grid}[${pos}.x * ${grid}.height + ${pos}.y]`);
        }
        source = source.replaceAll(': create2dArray(', ': flatGrid(');
        source = edit(source, 'const cell = nextX + nextY * width;', 'const cell = nextX * height + nextY;');
        source = edit(source, 'world.waste.rebuildScent(world.grass);',
            'prepareNeighbors(world);\n    world.waste.rebuildScent(world.grass);');
        return source + '\n' + local('experiments/flat.js');
    default:
        throw Error('Unknown experiment: ' + name);
    }
}
