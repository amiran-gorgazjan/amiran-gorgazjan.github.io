import { expect, test } from 'bun:test'
import { CAVE, MOUNTAIN, WIDTH } from '../src/modules/games/koobas/enums'
import type { Position } from '../src/modules/games/koobas/entities'
import { createRun, takeTurn } from '../src/modules/games/koobas/game'
import { createCaveLayer, type Cave } from '../src/modules/games/koobas/procedural'
import { createView, logEntry } from '../src/modules/games/koobas/view'

const index = (p: Position) => p.y * WIDTH + p.x
const distance = (a: Position, b: Position) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y)

function walkingDistances({ layer, start }: Cave) {
    const distances = new Int16Array(layer.length).fill(-1)
    const queue = [index(start)]
    distances[queue[0]] = 0
    for (const tile of queue) {
        for (const next of [tile - WIDTH, tile + WIDTH, tile - 1, tile + 1]) {
            if (layer[next] !== CAVE || distances[next] !== -1) continue
            distances[next] = distances[tile] + 1
            queue.push(next)
        }
    }
    return distances
}

test('stairs and monsters are reachable, with a clear entrance and distinct spawns', () => {
    for (let seed = 1; seed <= 5000; seed++) {
        const { cave, monsters, player } = createRun(seed)
        const steps = walkingDistances(cave)
        expect(player.position).toEqual(cave.start)
        expect(cave.layer[index(cave.start)]).toBe(CAVE)
        expect(steps[index(cave.end)]).toBeGreaterThanOrEqual(30)
        expect(monsters.length).toBeGreaterThan(0)
        for (const [i, { position }] of monsters.entries()) {
            expect(steps[index(position)]).toBeGreaterThan(0)
            expect(distance(position, cave.start)).toBeGreaterThanOrEqual(10)
            expect(position).not.toEqual(cave.end)
            for (let j = 0; j < i; j++) {
                expect(distance(position, monsters[j].position)).toBeGreaterThanOrEqual(5)
            }
        }
    }
}, 30000)

test('a stuck random stream still produces a playable cave in bounded work', () => {
    let draws = 0
    const cave = createCaveLayer(() => {
        if (++draws > 10000) throw new Error('Exceeded generation budget')
        return 0
    })
    expect(walkingDistances(cave)[index(cave.end)]).toBeGreaterThanOrEqual(30)
})

function corridor() {
    const run = createRun(1337)
    run.cave.layer.fill(MOUNTAIN)
    run.cave.layer.fill(CAVE, WIDTH + 1, WIDTH + 6)
    run.cave.start = { x: 1, y: 1 }
    run.cave.end = { x: 5, y: 1 }
    run.player.position = { ...run.cave.start }
    run.monsters.length = 1
    run.monsters[0].position = { x: 2, y: 1 }
    return run
}

test('a blocked step and empty inventory are free, waiting costs one turn', () => {
    const run = corridor()
    expect(takeTurn(run, 'left')).toEqual([])
    expect(takeTurn(run, 'eat')).toEqual([])
    run.player.inventory.apple = 1
    expect(takeTurn(run, 'eat')).toEqual([])
    expect(run.player.inventory.apple).toBe(1)
    expect(run.turn).toBe(0)
    expect(run.player.health).toBe(10)
    expect(takeTurn(run, 'wait').map(e => e.type)).toEqual(['wait', 'hit'])
    expect(run.turn).toBe(1)
    expect(run.player.health).toBe(9)
})

test('pursuit cannot stack monsters in a passage', () => {
    const run = corridor()
    run.monsters.push({ ...run.monsters[0], position: { x: 3, y: 1 } })
    takeTurn(run, 'wait')
    expect(run.monsters.map(m => m.position.x)).toEqual([2, 3])
    expect(run.player.health).toBe(9)
})

test('a killing blow prevents retaliation and awards loot exactly once', () => {
    const run = corridor()
    run.monsters[0].inventory.apple = 1
    const gold = run.monsters[0].inventory['gold-coin']
    takeTurn(run, 'right')
    takeTurn(run, 'right')
    expect(takeTurn(run, 'right').map(e => e.type)).toContain('kill')
    expect(run.monsters).toHaveLength(0)
    expect(run.player.health).toBe(8)
    expect(run.player.inventory['gold-coin']).toBe(gold)
    expect(run.player.inventory.apple).toBe(1)
    takeTurn(run, 'eat')
    expect(run.player.health).toBe(10)
    expect(run.player.inventory.apple).toBe(0)
    expect(run.turn).toBe(4)
})

test('replaying the same actions preserves events, loot, health and the next floor', () => {
    function replay() {
        const run = corridor()
        // Three blows, then four steps to the stairs.
        const events = Array.from({ length: 7 }, () => takeTurn(run, 'right')).flat()
        return { run, events }
    }
    const result = replay()
    expect(result).toEqual(replay())
    expect(result.run.turn).toBe(7)
    expect(result.run.floor).toBe(2)
    expect(result.run.player.health).toBe(8)
    expect(result.run.player.inventory['gold-coin']).toBeGreaterThan(0)
    expect(result.run.player.position).toEqual(result.run.cave.start)
    expect(result.events.at(-1)?.type).toBe('ascend')
    expect(createRun(0)).toEqual(createRun(0))
    expect(createRun(0).cave.layer).not.toEqual(createRun(1).cave.layer)
})

test('lethal damage ends the turn with a death event', () => {
    const run = corridor()
    run.player.health = 1
    expect(takeTurn(run, 'wait').at(-1)?.type).toBe('death')
    expect(run.player.health).toBe(0)
    expect(takeTurn(run, 'right')).toEqual([])
    expect(run.turn).toBe(1)
})

test('the opening frame keeps the help shortcut in the header and the player in view', () => {
    const run = createRun(4294967295)
    const view = createView(run.cave)
    for (const [columns, rows] of [[80, 27], [40, 16], [28, 8], [12, 3]]) {
        const lines = view(run, [], columns, rows).map(line => line.replace(/<[^>]+>/g, ''))
        expect(lines.length).toBeLessThanOrEqual(rows)
        expect(lines.every(line => line.length <= columns)).toBe(true)
        expect(lines.join('').match(/☺/g)).toHaveLength(1)
        const header = lines.slice(0, columns === 80 ? 1 : 2).join(' ')
        expect(header).toContain(columns >= 28 ? '[h] Help' : '[h]')
        expect(header).not.toContain('Move or attack')
        if (header.includes('Seed')) expect(header).toContain('Seed 4294967295')
        expect(lines.slice(columns === 80 ? 1 : 2).join('')).not.toMatch(/[a-z]/i)
    }
    expect(logEntry([{ type: 'step' }], run)).toBe('')
    expect(logEntry([{ type: 'wait' }], run)).toBe('')
})
