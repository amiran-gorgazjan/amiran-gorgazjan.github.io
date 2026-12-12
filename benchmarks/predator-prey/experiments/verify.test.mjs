import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { createHash } from 'node:crypto';
import { fixture } from '../fixtures.mjs';
import { simulation } from '../simulation.mjs';
import { experiment } from './variants.mjs';

const source = simulation('ccdf65f');
function replay(code, saved) {
    const { restore, advanceTo, capture } = new Function('Math', code +
        '\nreturn { restore, advanceTo, capture };')(Object.create(Math));
    const world = restore(saved);
    advanceTo(world, 2020);
    return createHash('sha256').update(JSON.stringify(capture(world))).digest('hex');
}

for (const width of [300, 600]) {
    test('complete tick 2020 state, width ' + width, () => {
        const { saved } = fixture(width);
        const expected = replay(source, saved);
        assert.equal(replay(simulation(), saved), expected, 'integrated simulation');
        for (const name of ['specialized', 'flat', 'reuse', 'dense']) {
            assert.equal(replay(experiment(source, name), saved), expected, name);
        }
    });
}
