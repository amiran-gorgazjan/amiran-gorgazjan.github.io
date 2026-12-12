import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { holm, paired } from './analysis.mjs';
import { runPage } from './chrome.mjs';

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

test('live page clears old stamps and preserves terrain through edits, resize and replay', () => {
    const read = path => readFileSync('src/sideprojects/predator-prey/' + path, 'utf8');
    const page = read('index.html')
        .replace('<link rel="stylesheet" href="style.css">', () => '<style>' + read('style.css') + '</style>')
        .replace(/<script src="(.*?)"><\/script>/g, (_, path) => '<script>' + read(path) + '</script>');
    const result = runPage(page.replace('</body>', `<script>
    try {
        ui.pause.click();
        function check(ok, message) { if (!ok) throw Error(message); }
        function resize(width) {
            ui.mapSize.value = width;
            ui.mapSize.dispatchEvent(new Event('change'));
            ui.applyMapSize.click();
            check(world.width === width && canvas.width === width, 'map size');
        }
        const corner = { x: 0, y: 0 };
        const bottom = { x: 299, y: 149 };
        const click = (cell, tool) => canvasControls.trigger('click.canvas', cell, tool);
        const edit = (cell, blocked) => canvasControls.trigger('edit.canvas', [cell], blocked);
        const alpha = (x, y) => animalCtx.getImageData(x * 3 + 1, y * 3 + 1, 1, 1).data[3];
        click(corner, 'animal');
        click(bottom, 'predator');
        check(alpha(0, 0) && alpha(299, 149), 'edge stamps');
        click(corner, 'inspect');
        edit(corner, true);
        click(corner, 'animal');
        click(corner, 'inspect');
        check(!world.rabbits.length && ui.inspection.textContent === 'Barrier', 'barrier');
        check(!alpha(0, 0) && alpha(299, 149), 'old animal disappeared');
        document.querySelector('[name=showWolves]').click();
        check(!animalCtx.getImageData(0, 0, 900, 450).data.some(Boolean), 'stale marker or inspection ring');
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
        check(canvas.width === 600 && ctx.getImageData(0, 0, 1, 1).data[0] === 106, 'replay');
        ui.live.click();
        check(canvas.width === 150 && ctx.getImageData(0, 0, 1, 1).data[0] === 19, 'live');
        document.body.textContent = JSON.stringify({ ok: true });
    } catch (error) {
        document.body.textContent = JSON.stringify({ error: error.stack });
    }
    </script></body>`));
    assert.equal(result.ok, true);
});
