import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { holm, paired } from './analysis.mjs';
import { runPage } from './chrome.mjs';
import { simulation } from './simulation.mjs';

test('two-sided exact sign test drops ties and keeps them in the median', () => {
    const a = paired([1, 2, 3, 4, 5, 6, 7], Array(7).fill(1));
    assert.deepEqual([a.wins, a.losses, a.ties], [6, 0, 1]);
    assert.equal(a.p, 2 / 64);
    assert.equal(a.speedup, 4);
    assert.deepEqual(a.interval, [1, 7]);
    assert.equal(paired([1], [1]).p, 1);
    assert.equal(paired([1, 2, 3, 4], [2, 1, 1, 1]).p, 10 / 16);
});

test('Holm correction is monotone in sorted p-values and preserves result order', () => {
    const rows = [0.02, 0.01, 0.012, 0.7].map(p => ({ p }));
    holm(rows);
    assert.deepEqual(rows.map(row => row.adjustedP), [0.04, 0.04, 0.04, 0.7]);
});

for (const backend of ['WebGL', 'Canvas']) {
    test(backend + ' handles edits, visibility, resize, inspection and replay', () => testHabitat(backend));
}

function testHabitat(backend) {
    const read = path => readFileSync('src/sideprojects/predator-prey/' + path, 'utf8');
    const page = read('index.html')
        .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + read('style.css') + '</style>')
        .replace(/<script src="(.*?)"><\/script>/g, (_, path) => '<script>' + read(path) + '</script>');
    const setup = backend === 'Canvas' ? `<script>
        const context = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type, ...args) {
            return type === 'webgl2' ? null : context.call(this, type, ...args);
        };
    </script>` : '';
    const result = runPage(page.replace('<body>', '<body>' + setup).replace('</body>', `<script>
    try {
        ui.pause.click();
        function check(ok, message) { if (!ok) throw Error(message); }
        check(Boolean(liveLayers) === ${backend === 'WebGL'}, 'unexpected rendering backend');
        function pixels(layer, x, y, width = 1, height = 1) {
            const surface = liveLayers?.[layer].canvas;
            if (!surface || surface.hidden) {
                return (layer ? animalCtx : ctx).getImageData(x, y, width, height).data;
            }
            const gl = surface.getContext('webgl2');
            const buffer = new Uint8Array(4 * width * height);
            gl.readPixels(x, surface.height - height - y, width, height, gl.RGBA, gl.UNSIGNED_BYTE, buffer);
            return buffer;
        }
        function resize(width) {
            ui.mapSize.value = width;
            ui.mapSize.dispatchEvent(new Event('change'));
            ui.applyMapSize.click();
            check(world.width === width && canvas.width === width, 'map size');
            if (liveLayers) check(liveLayers[0].canvas.width === width && liveLayers[1].canvas.width === width * 3, 'GPU size');
        }
        const corner = { x: 0, y: 0 };
        const bottom = { x: 299, y: 149 };
        const click = (cell, tool) => canvasControls.trigger('click.canvas', cell, tool);
        const edit = (cell, blocked) => canvasControls.trigger('edit.canvas', [cell], blocked);
        const alpha = (x, y) => pixels(1, x * 3 + 1, y * 3 + 1)[3];
        click(corner, 'animal');
        click(bottom, 'predator');
        check(alpha(0, 0) && alpha(299, 149), 'edge stamps');
        document.querySelector('[name=showRabbits]').click();
        check(!alpha(0, 0) && alpha(299, 149), 'rabbit visibility');
        document.querySelector('[name=showRabbits]').click();
        selectedLineageId = 1;
        renderWorld();
        check(alpha(0, 0) === 52 && alpha(299, 149) === 89, 'lineage fading');
        selectedLineageId = 0;
        click(corner, 'inspect');
        check(pixels(1, 0, 0, 9, 9).includes(255) && !ui.inspection.hidden, 'inspection');
        if (liveLayers) check(liveLayers.every(layer => layer.canvas.hidden), 'inspection overlay');
        edit(corner, true);
        click(corner, 'animal');
        click(corner, 'inspect');
        check(!world.rabbits.length && ui.inspection.textContent === 'Barrier', 'barrier');
        check(!alpha(0, 0) && alpha(299, 149), 'old animal disappeared');
        document.querySelector('[name=showWolves]').click();
        check(!pixels(1, 0, 0, 900, 450).some(Boolean), 'stale marker or inspection ring');
        resize(600);
        check(world.grass[0][0] === grassBarrier && world.grass[599][299] === 1, 'expanded terrain');
        for (let i = 0; i < 10; i++) step();
        const sample = stats.frames.at(-1);
        check(sample.tick === 10 && sample.terrain[0] === barrierTone, 'sampled wall');
        resize(150);
        check(!world.wolves.length, 'cropped fox');
        edit(corner, false);
        check(world.grass[0][0] === 0, 'erased wall');
        showFrame(sample);
        check(canvas.width === 600 && pixels(0, 0, 0)[0] === 106, 'replay');
        ui.live.click();
        check(canvas.width === 150 && pixels(0, 0, 0)[0] === 19, 'live');
        if (liveLayers) {
            check(liveLayers.every(layer => !layer.canvas.hidden), 'GPU active after replay');
            liveLayers[0].canvas.dispatchEvent(new Event('webglcontextlost'));
            check(!liveLayers && pixels(0, 0, 0)[0] === 19, 'redrawn after context loss');
            click(corner, 'animal');
            check(alpha(0, 0) === 255, 'interactive after context loss');
        }
        document.body.textContent = JSON.stringify({ ok: true });
    } catch (error) {
        document.body.textContent = JSON.stringify({ error: error.stack });
    }
    </script></body>`));
    assert.equal(result.ok, true);
}

test('checkpoint preserves shared ancestry, animal order, scent and future evolution', () => {
    const { evolve, advanceTo, capture, restore } = new Function('Math', simulation() +
        '\nreturn { evolve, advanceTo, capture, restore };')(Object.create(Math));
    const world = evolve(60, 12345);
    advanceTo(world, 100);
    assert.ok(world.rabbits.length > 1);
    world.waste.active.push({ x: 0, y: 0, id: 100, species: 'fox', energy: 0.001 });
    world.waste.rebuildScent(world.grass);
    const saved = JSON.stringify(capture(world));
    advanceTo(world, 120);
    const expected = JSON.stringify(capture(world));
    const resumed = restore(JSON.parse(saved));
    assert.equal(resumed.waste.foxScent.owners[0], 100);
    assert.ok(JSON.stringify(capture(resumed)) === saved);
    advanceTo(resumed, 120);
    assert.ok(JSON.stringify(capture(resumed)) === expected);
});

test('dense scent wraps, respects walls, distinguishes multiple owners and clears after resize', () => {
    const { freshWorld } = new Function('Math', simulation() + '\nreturn { freshWorld };')(Object.create(Math));
    const { waste, grass } = freshWorld(10, 123);
    const mark = { x: 0, y: 0, id: 15, species: 'fox' };
    waste.active = [mark, { ...mark, id: 9 }];
    grass[0][1] = grass[1][0] = -1;
    waste.rebuildScent(grass);
    assert.equal(waste.foxScent.counts[9], 2);
    assert.equal(waste.foxScent.counts[11], 0);
    assert.equal(waste.foxScent.owners[0], -1);
    waste.active = [mark];
    waste.rebuildScent(grass);
    assert.equal(waste.foxScent.owners[0], 15);
    waste.active = [];
    waste.rebuildScent(grass);
    assert.equal(waste.foxScent.size, 0);
    assert.ok(!waste.foxScent.counts.some(Boolean));
    assert.ok(!waste.foxScent.owners.some(Boolean));
    waste.terrainChanged(grass.slice(0, 5));
    assert.equal(waste.foxScent.counts.length, 25);
});
