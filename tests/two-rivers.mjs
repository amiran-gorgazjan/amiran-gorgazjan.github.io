import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const browser = await chromium.launch();
try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.setDefaultTimeout(6000);
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.route('**/*', async (route) => {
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
    await page.getByText('Play Two Rivers').click();
    const panel = page.getByRole('dialog', { name: 'Two Rivers' });
    const game = panel.frameLocator('iframe');
    const canvas = game.locator('canvas');
    await game.locator('#pause').click();
    assert.equal(await game.locator('#people').textContent(), '120');
    await game.locator('#earth').click();
    await canvas.click({ position: { x: 550, y: 310 } });
    await game.getByText(/Holding one layer/).waitFor();
    await canvas.click({ position: { x: 601, y: 290 } });
    await game.getByText(/Pick up soil/).waitFor();
    await game.locator('#undo').click();
    await game.getByText(/Holding one layer/).waitFor();
    await panel.getByTitle('Close').click();
    await page.locator('.activity [data-action="run"]').click();
    await page.getByRole('link', { name: 'Two Rivers', exact: true }).filter({ visible: true }).click();
    await game.getByText(/Holding one layer/).waitFor();
    await panel.getByTitle('Zoom').click();
    await page.setViewportSize({ width: 390, height: 700 });
    await game.locator('#report').click();
    await game.getByText('Grid & growth').waitFor();
    await game.locator('#close').click();
    await panel.getByTitle('Close').click();
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
