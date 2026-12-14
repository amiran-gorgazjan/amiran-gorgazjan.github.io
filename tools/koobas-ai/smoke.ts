// Run separately from unit tests. Uses real Chromium and no Ollama or personal notes.
import { strict as assert } from 'node:assert'
import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { launch } from './main'
import { readMemory } from './memory'

const cwd = process.cwd()
const temp = mkdtempSync(join(tmpdir(), 'koobas-smoke-'))
process.chdir(temp)
const keys = ['ArrowDown', 'ArrowLeft', 'i', '1', 'Space', 'ArrowRight', 'Escape']
let historyLength = -1
let release: (() => void) | undefined
const { page, player, close } = await launch(true, async ({ memory, screen, onPrompt, activity }) => {
    historyLength = activity.length
    onPrompt(screen)
    const key = keys.shift()
    // Simulate an inference finishing after cancellation.
    if (!key) await new Promise<void>(resolve => { release = resolve })
    return { key: key ?? 'w', reason: 'smoke', nextMemory: memory + '.', input: 1, output: 1 }
})
try {
    const { state } = player
    page.setDefaultTimeout(10000)
    await page.click('#new')
    await page.fill('#custom', '48291')
    await page.click('#launch .primary')
    await page.click('#step')
    await page.waitForSelector('#history tr')
    assert.equal(state.decisions, 1)
    assert.equal(readMemory(), '.')
    await page.click('#options')
    await page.fill('#max', '7')
    await page.click('#settings .primary')
    await page.click('#start')
    await page.waitForFunction(() => document.querySelectorAll('#history tr').length === 7 ||
        !!document.querySelector('#error')?.textContent)
    assert.equal(state.error, '')
    assert.equal(historyLength, 6)
    assert.equal(state.status, 'Paused')
    assert.match(state.screen, /Turn 3/)
    assert.equal(readMemory(), '.......')
    const records = readFileSync('.local/koobas-ai/runs/' + state.run + '.jsonl', 'utf8').trim().split('\n')
    assert.equal(records.length, 7)
    assert.match(JSON.parse(records[3]).before.screen, /Inventory/)
    assert.match(JSON.parse(records[5]).before.screen, /Stone/)
    await page.click('#retry')
    await page.waitForFunction(() => !document.querySelector('#history tr'))
    assert.equal(state.seed, 48291)
    await page.click('#start')
    for (let i = 0; i < 100 && !release; i++) await Bun.sleep(50)
    assert.ok(release)
    assert.equal(historyLength, 0)
    await page.click('#stop')
    await page.waitForFunction(() => document.querySelector('#phase')?.textContent === 'Stopped')
    release()
    await Bun.sleep(100)
    assert.equal(state.decisions, 0)
    assert.equal(readMemory(), '.......')
    await page.click('#clear')
    await page.click('#wipe .primary')
    await page.waitForFunction(() => !document.querySelector('#notes')?.textContent)
    assert.equal(readMemory(), '')
    keys.push('h', 'Escape', 'h', 'Escape', 'h')
    await page.click('#start')
    await page.waitForFunction(() => document.querySelector('#error')?.textContent?.includes('Possible loop'))
    await page.click('#pause')
    await page.waitForFunction(() => document.querySelector('#phase')?.textContent === 'Paused')
    keys.length = 0
    await page.click('#new')
    await page.fill('#custom', '1')
    await page.click('#launch .primary')
    await page.click('#options')
    await page.fill('#max', '40')
    await page.check('#auto')
    await page.click('#settings .primary')
    const first = state.run
    keys.push(...Array(6).fill('ArrowRight'), ...Array(24).fill('w'))
    await page.click('#start')
    await page.waitForFunction(() => document.querySelector('#phase')?.textContent === 'Restarting')
    keys.length = 0
    assert.match(state.screen, /Death/)
    await page.waitForFunction(() => document.querySelector('#phase')?.textContent === 'Thinking')
    assert.notEqual(state.run, first)
    assert.equal(state.decisions, 0)
    await page.click('#stop')
    console.log('Koobas browser smoke passed.')
} finally {
    await close()
    process.chdir(cwd)
    rmSync(temp, { recursive: true, force: true })
}
