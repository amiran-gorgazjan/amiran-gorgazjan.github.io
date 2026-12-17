import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
        const { pathname } = new URL(route.request().url());
        const path = 'docs' + pathname + (pathname.endsWith('/') ? 'index.html' : '');
        try {
            await route.fulfill({ path });
        } catch {
            errors.push(path);
            await route.abort();
        }
    });
    await page.goto('http://localhost/pages/side-projects/');
    await page.getByText('Play Caverite').click();
    const panel = page.getByRole('dialog', { name: 'Caverite' });
    const canvas = panel.frameLocator('iframe').locator('canvas');
    await canvas.waitFor();
    await page.waitForLoadState('networkidle');
    assert.deepEqual(errors, []);
    assert.equal(await page.evaluate(() => document.activeElement.title), 'Caverite');
    const menu = await canvas.screenshot();
    await page.keyboard.press('Enter', { delay: 150 });
    await page.waitForTimeout(600);
    assert.ok(!menu.equals(await canvas.screenshot()), 'Enter starts the level');
    const original = await panel.boundingBox();
    async function drag(x, y, dx, dy) {
        await page.mouse.move(x, y);
        await page.mouse.down();
        await page.mouse.move(x + dx, y + dy, { steps: 5 });
        await page.mouse.up();
    }
    await drag(original.x + 200, original.y + 16, -80, -60);
    const moved = await panel.boundingBox();
    assert.equal(moved.x, original.x - 80);
    await drag(moved.x + moved.width - 1, moved.y + moved.height - 1, -100, -50);
    const resized = await panel.boundingBox();
    assert.equal(resized.width, moved.width - 100);
    await panel.getByTitle('Zoom').click();
    assert.equal((await panel.boundingBox()).width, 1280);
    await panel.getByTitle('Restore size').click();
    assert.deepEqual(await panel.boundingBox(), resized);
    const game = await canvas.elementHandle();
    await panel.getByTitle('Minimize').click();
    await page.getByRole('button', { name: 'Restore Caverite' }).click();
    assert.ok(await game.evaluate(node => node.isConnected));
    await page.locator('.activity [data-action="run"]').click();
    await page.keyboard.press('Enter');
    assert.equal(await page.locator('.app-window').count(), 1);
    await page.locator('.activity [data-action="run"]').click();
    await page.getByText('Molecular dynamics prototype', {exact:true}).click();
    assert.equal(await page.locator('.app-window').count(), 2);
    await page.mouse.click(resized.x + 30, resized.y + 100);
    assert.equal(await page.locator('.app-window.front').getAttribute('aria-label'), 'Caverite');
    await page.setViewportSize({ width: 390, height: 700 });
    await page.waitForFunction(() => document.querySelector('.front').offsetWidth === 390);
    await panel.getByTitle('Close').click();
    assert.equal(await page.locator('.app-window').count(), 1);
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
