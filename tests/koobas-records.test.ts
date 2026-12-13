import { expect, test } from 'bun:test'
import { createRun, takeTurn } from '../src/modules/games/koobas/game'
import { createJournal, dailySeed, resultFor, unlocked } from '../src/modules/games/koobas/records'
import { parseLaunch } from '../src/modules/games/koobas/replay'

function memoryStore(value: string | null = null) {
    return {
        getItem: () => value,
        setItem: (_: string, next: string) => { value = next },
    }
}

test('the plain command opens the start menu while a seed starts immediately', () => {
    expect(parseLaunch([])).toEqual({ seed: undefined, daily: false, choose: true })
    expect(parseLaunch(['--seed', '1337'])).toEqual({ seed: 1337, daily: false, choose: false })
})

test('daily games change at midnight UTC and always use the default start', () => {
    expect(dailySeed(new Date('2027-01-01T00:59:59+01:00'))).toBe(20261231)
    expect(dailySeed(new Date('2027-01-01T01:00:00+01:00'))).toBe(20270101)
    expect(parseLaunch(['--daily'])).toEqual({ seed: dailySeed(), daily: true, choose: false })
    expect(parseLaunch(['--seed', '0', '--start'])).toEqual({ seed: 0, daily: false, choose: true })
    expect(parseLaunch(['--start', '--seed', '4294967295'])).toMatchObject({ seed: 0xffffffff, choose: true })
    for (const args of [
        ['--daily', '--start'], ['--seed', '1', '--daily'], ['--seed', '4294967296'],
        ['--seed'], ['--seed', '-1'], ['--seed', '1', '--seed', '2'], ['--start', '--start'],
    ]) expect(parseLaunch(args)).toMatch(/^koobas: invalid/)
})

test('starts change the player, keep the same dungeon and reset gear, supplies and stats on retry', () => {
    const standard = createRun(1337)
    const scout = createRun(1337, 'scout')
    const miner = createRun(1337, 'miner')
    for (const run of [scout, miner]) {
        expect(run.cave).toEqual(standard.cave)
        expect(run.monsters).toEqual(standard.monsters)
        expect(run.ground).toEqual(standard.ground)
    }
    expect(standard.player.weapon).toBeUndefined()
    expect(scout.player).toMatchObject({ health: 8, maxHealth: 8, weapon: 'dagger', inventory: { stone: 2 } })
    expect(miner.player).toMatchObject({ health: 10, visibility: 6, weapon: 'hammer', inventory: { oil: 1 } })
    takeTurn(miner, { type: 'use', item: 'oil' })
    expect(miner.player.inventory.oil).toBe(0)
    expect(createRun(1337, 'miner').player.inventory.oil).toBe(1)
})

test('sightings, kill totals and separate character unlocks persist beyond the run', () => {
    const store = memoryStore()
    const book = createJournal(store)
    const seen = new Set<'rat' | 'bat'>(['rat', 'bat'])
    expect(unlocked('wanderer', book.records)).toBe(true)
    expect(unlocked('scout', book.records)).toBe(false)
    book.observe(seen, 2, [{ type: 'kill', target: 'rat', gold: 2, apples: 0 }])
    book.observe(seen, 3, [])
    seen.clear()
    const next = createJournal(store)
    expect(next.records.bestiary).toEqual({ rat: 1, bat: 0 })
    expect(unlocked('scout', next.records)).toBe(true)
    expect(unlocked('miner', next.records)).toBe(false)
    const run = createRun(8, 'scout')
    Object.assign(run, { escaped: true, floor: 5, turn: 123, kills: 12, chests: 2 })
    next.finish(resultFor(run, false))
    const { records } = createJournal(store)
    expect(unlocked('miner', records)).toBe(true)
    expect(records.wins).toBe(1)
    expect(records.scores[0]).toMatchObject({ outcome: 'escaped', score: 1010, gear: ['dagger'] })
})

test('history and high scores are bounded independently, with quits only in history', () => {
    const store = memoryStore()
    const book = createJournal(store)
    const run = createRun(1)
    book.finish(resultFor(run, false))
    expect(book.records.history).toHaveLength(0)
    for (let turn = 1; turn <= 20; turn++) {
        Object.assign(run, { seed: turn, turn, kills: 20 - turn })
        book.finish(resultFor(run, false, 'rat'))
    }
    Object.assign(run, { turn: 21, escaped: true, floor: 5 })
    book.finish(resultFor(run, false))
    run.escaped = false
    book.finish(resultFor(run, false))
    const { history, scores } = createJournal(store).records
    expect(history).toHaveLength(15)
    expect(history[0].outcome).toBe('quit')
    expect(history[1].outcome).toBe('escaped')
    expect(scores.map(s => s.turn)).toEqual([21, 1, 2, 3, 4])
})

test('the daily record prefers higher scores, then fewer turns, and rolls over independently', () => {
    const book = createJournal(memoryStore())
    const run = createRun(20261213)
    for (const [turn, kills] of [[100, 8], [90, 8], [10, 1]]) {
        Object.assign(run, { turn, kills })
        book.finish(resultFor(run, true, 'goblin'))
    }
    expect(book.records.daily?.turn).toBe(90)
    expect(book.records.history).toHaveLength(3)
    expect(book.records.scores.map(s => s.turn)).toEqual([90])
    run.seed++
    book.finish(resultFor(run, false, 'poison'))
    expect(book.records.daily?.seed).toBe(20261213)
    book.finish(resultFor(run, true, 'trap'))
    expect(book.records.daily).toMatchObject({ seed: 20261214, outcome: 'trap' })
})

test('broken, incomplete or unavailable storage leaves a playable in-memory journal', () => {
    const denied = () => { throw Error('unavailable') }
    for (const store of [memoryStore('{'), memoryStore('{"history":[null,{}],"bestiary":{"rat":-1}}'),
        { getItem: denied, setItem: denied }]) {
        const book = createJournal(store)
        expect(book.records.history).toEqual([])
        expect(book.records.bestiary).toEqual({})
        const run = createRun(5)
        takeTurn(run, 'wait')
        book.finish(resultFor(run, false))
        expect(book.records.history[0].seed).toBe(5)
    }
})
