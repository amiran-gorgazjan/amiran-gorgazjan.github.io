import { expect, test } from 'bun:test'
import { CAVE, MOUNTAIN, WIDTH } from '../src/modules/games/koobas/enums'
import { createMonster, species, type Kind, type Position } from '../src/modules/games/koobas/entities'
import { createRun, takeTurn } from '../src/modules/games/koobas/game'
import { createCaveLayer, type Cave } from '../src/modules/games/koobas/procedural'
import { itemNames, items, pack, sight, type ItemName } from '../src/modules/games/koobas/items'
import { inventoryPage, merchantPage } from '../src/modules/games/koobas/inventory'
import { floorsPerBiome, lastFloor } from '../src/modules/games/koobas/progression'
import { createFloor } from '../src/modules/games/koobas/world'
import { walk } from '../src/modules/games/koobas/paths'
import { healthState, redEdges } from '../src/modules/games/koobas/health'
import { renderGrid, textCells } from '../src/modules/games/koobas/text-grid'
import { openingScene } from '../src/modules/games/koobas/graphics'
import { createView, creatureRows, logEntry } from '../src/modules/games/koobas/view'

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

function corridor(kind: Kind = 'beast') {
    const run = createRun(1337)
    run.ground.clear()
    run.cave.layer.fill(MOUNTAIN)
    run.cave.layer.fill(CAVE, WIDTH + 1, WIDTH + 6)
    run.cave.start = { x: 1, y: 1 }
    run.cave.end = { x: 5, y: 1 }
    run.player.position = { ...run.cave.start }
    run.monsters = [createMonster(() => 0.5, kind)]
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
        const headerRows = 2
        const header = lines.slice(0, headerRows).join(' ')
        expect(header).toContain(columns >= 28 ? '[h] Help' : '[h]')
        expect(header).not.toMatch(/Apples|Gold|\$/)
        if (columns >= 40) expect(lines[1]).toMatch(/\[1\] ·.*\[5\] ·/)
        expect(header).not.toContain('Move or attack')
        expect(header).not.toContain('Seed')
        expect(header).not.toContain('4294967295')
        const map = lines.slice(headerRows).join('')
        expect(map.replaceAll('r', '')).not.toMatch(/[a-z]/i)
    }
    expect(logEntry([{ type: 'step' }], run)).toBe('')
    expect(logEntry([{ type: 'wait' }], run)).toBe('')
})

test('HP and its meter change colour at 3 and 6, even with a reduced health cap', () => {
    const run = createRun(1337)
    const view = createView(run.cave)
    for (const health of [0, 2, 3, 5, 6, 10]) {
        run.player.health = health
        run.player.maxHealth = health <= 5 ? 5 : 10
        const color = health <= 2 ? '#f65' : health <= 5 ? '#ff0' : '#9e9'
        const line = view(run, [], 80, 27)[0]
        const meter = '▰'.repeat(health) + '▱'.repeat(run.player.maxHealth - health)
        expect(line.replace(/<[^>]+>/g, '')).toStartWith(`HP ${health}/${run.player.maxHealth}  ${meter}`)
        expect(line).toContain(`color:${color}`)
    }
})

test('the hero frowns through low and critical health and smiles again after healing', () => {
    const run = corridor()
    const view = createView(run.cave)
    const { player } = run
    player.inventory.apple = 1
    player.health = 4
    function check(state: string, face: string) {
        expect(healthState(player)).toBe(state)
        for (const width of [32, 80]) {
            expect(view(run, [], width, 18).join('').match(/[☺☹]/g)).toEqual([face])
        }
    }
    check('healthy', '☺')
    takeTurn(run, 'wait')
    check('low', '☹')
    takeTurn(run, 'wait')
    check('critical', '☹')
    takeTurn(run, 'eat')
    check('healthy', '☺')
    player.maxHealth = 14
    check('low', '☹')
})

test('cell backgrounds preserve text, foreground styling and empty columns', () => {
    const cells = textCells('a b', 'glint', '#abc')
    const lines = renderGrid([cells], 3, 5, 3, x => x < 0 ? '#123' : undefined)
    expect(lines.map(line => line.replace(/<[^>]+>/g, ''))).toEqual(['     ', ' a b ', '     '])
    expect(lines[0]).toContain('width:2ch;background-color:#123">  </span>')
    expect(lines[1]).toContain('color:#abc;background-color:#123')
    expect(lines[1].match(/glint/g)).toHaveLength(2)
    expect(renderGrid([cells], 3, 3, 1)[0]).not.toContain('background-color')
})

test('low health shades the edges of one full terminal grid with a clear centre', () => {
    const run = corridor()
    const view = createView(run.cave)
    for (const [columns, rows] of [[37, 17], [80, 30], [141, 45]]) {
        run.player.health = 3
        const low = view(run, ['Rat'], columns, rows)
        expect(low).toHaveLength(rows)
        for (const line of low) {
            expect(line.replace(/<[^>]+>/g, '')).toHaveLength(columns)
            expect(line).toContain('background-color:')
            expect(line).not.toContain('gradient')
        }
        run.player.health = 4
        const healthy = view(run, ['Rat'], columns, rows)
        expect(healthy.join('')).not.toContain('background-color:')
        const plain = (line: string) => line.replace(/<[^>]+>/g, '').trimEnd().replace('☹', '☺').replace(/HP .*/, 'HP')
        expect(low.map(plain)).toEqual(healthy.map(plain))
    }
    expect(redEdges(0, 0)).toBeUndefined()
    expect(redEdges(.3, 0)).toBeUndefined()
    const edge = redEdges(1, 0)
    expect(edge).toBeDefined()
    expect(redEdges(0, -1) === edge).toBe(true)
    expect(redEdges(.7, 0)).not.toBe(edge)
    run.player.health = 0
    expect(view(run, [], 80, 30).join('')).not.toContain('background-color:')
})

test('deeper encounters add rat packs, bats, spiders and goblins at safe, distinct positions', () => {
    const seen = [new Set<Kind>(), new Set<Kind>(), new Set<Kind>()]
    let pairs = 0
    for (let seed = 1; seed <= 100; seed++) {
        for (const [i, kinds] of seen.entries()) {
            const { cave, monsters } = createFloor(seed, i + 1)
            const occupied = new Set<number>()
            for (const m of monsters) {
                kinds.add(m.kind)
                expect(distance(m.position, cave.start)).toBeGreaterThanOrEqual(10)
                expect(m.position).not.toEqual(cave.end)
                expect(occupied.has(index(m.position))).toBe(false)
                occupied.add(index(m.position))
                if (m.kind === 'rat' && monsters.some(other =>
                    other.kind === 'rat' && distance(m.position, other.position) === 1)) pairs++
            }
        }
    }
    expect(seen[0]).toEqual(new Set(['beast', 'rat']))
    expect(seen[1]).toEqual(new Set(['beast', 'rat', 'bat']))
    expect(seen[2]).toEqual(new Set(['beast', 'rat', 'bat', 'spider', 'goblin']))
    expect(pairs).toBeGreaterThan(0)
})

test('pursuit goes around obstructions and stops at the last sighting', () => {
    const run = corridor()
    const monster = run.monsters[0]
    monster.position.x = 4
    run.cave.layer[WIDTH + 3] = MOUNTAIN
    run.cave.layer.fill(CAVE, WIDTH * 2 + 2, WIDTH * 2 + 5)
    monster.lastSeen = { x: 2, y: 1 }
    monster.visibility = 1
    for (const [x, y] of [[4, 2], [3, 2], [2, 2], [2, 1]]) {
        takeTurn(run, 'wait')
        expect(monster.position).toEqual({ x, y })
    }
    expect(monster.lastSeen).toBeUndefined()
    expect(run.player.health).toBe(10)
})

test('breaking sight leaves a fixed destination until the player is spotted again', () => {
    const run = corridor()
    const monster = run.monsters[0]
    monster.position.x = 4
    run.cave.layer[WIDTH * 2 + 1] = CAVE
    run.cave.layer[WIDTH * 3 + 1] = CAVE
    takeTurn(run, 'wait')
    expect(monster.lastSeen).toEqual({ x: 1, y: 1 })
    takeTurn(run, 'down')
    expect(monster.lastSeen).toEqual({ x: 1, y: 1 })
    takeTurn(run, 'down')
    expect(monster.lastSeen).toBeUndefined()
    takeTurn(run, 'wait')
    expect(monster.lastSeen).toEqual(run.player.position)
})

test('a rat pack queues in a passage and only the front rat can bite', () => {
    const run = corridor('rat')
    run.monsters.push({ ...createMonster(() => 0, 'rat'), position: { x: 4, y: 1 } })
    takeTurn(run, 'wait')
    expect(run.monsters.map(m => m.position.x)).toEqual([2, 3])
    expect(run.player.health).toBe(9)
    expect(takeTurn(run, 'right')[0]).toMatchObject({ type: 'kill', target: 'rat' })
    expect(run.monsters[0].position.x).toBe(2)
    expect(run.player.health).toBe(9)
})

test('a bat closes two squares, strikes and retreats, then leaves an opening', () => {
    const run = corridor('bat')
    const bat = run.monsters[0]
    bat.position.x = 4
    takeTurn(run, 'wait')
    expect(bat.position.x).toBe(2)
    expect(run.player.health).toBe(10)
    takeTurn(run, 'right')
    expect(bat.position.x).toBe(3)
    expect(run.player.health).toBe(9)
    takeTurn(run, 'right')
    expect(bat.position.x).toBe(3)
    expect(takeTurn(run, 'right')[0].type).toBe('kill')
    expect(run.player.health).toBe(9)
})

test('a goblin steals once, flees, then drops the stolen coins with its own loot', () => {
    const run = corridor('goblin')
    const goblin = run.monsters[0]
    const loot = goblin.inventory['gold-coin']
    run.player.inventory['gold-coin'] = 5
    expect(takeTurn(run, 'wait').at(-1)).toEqual({ type: 'steal', gold: 3 })
    expect(goblin.position.x).toBe(3)
    expect(run.player.inventory['gold-coin']).toBe(2)
    for (let i = 0; i < 6; i++) takeTurn(run, 'wait')
    expect(goblin.position.x).toBe(2)
    expect(takeTurn(run, 'right').at(-1)).toMatchObject({ type: 'hit', source: 'goblin' })
    takeTurn(run, 'right')
    expect(run.player.inventory['gold-coin']).toBe(5 + loot)
    expect(run.kills).toBe(1)
})

test('spider webs cost one move, and expire on other deliberate actions too', () => {
    const run = corridor('spider')
    run.monsters[0].position.x = 3
    takeTurn(run, 'wait')
    expect(run.webs.has(WIDTH + 3)).toBe(true)
    run.player.damage = 2
    takeTurn(run, 'right')
    takeTurn(run, 'right')
    expect(takeTurn(run, 'right').at(-1)?.type).toBe('web')
    expect(run.webs.size).toBe(0)
    expect(takeTurn(run, 'up')).toEqual([])
    expect(run.player.webbed).toBe(true)
    expect(takeTurn(run, 'right')[0].type).toBe('struggle')
    expect(run.player.position.x).toBe(3)
    run.webs.add(WIDTH + 4)
    takeTurn(run, 'right')
    takeTurn(run, 'wait')
    expect(run.player.webbed).toBe(false)
    run.webs.add(WIDTH + 1)
    takeTurn(run, 'right')
    expect(run.floor).toBe(2)
    expect(run.kills).toBe(1)
    expect(run.webs.size).toBe(0)
})

test('poison counts only deliberate actions, outlasts the spider and can end a run', () => {
    const run = corridor('spider')
    run.player.health = 2
    takeTurn(run, 'right')
    expect(run.player.poison).toBe(2)
    takeTurn(run, 'left')
    expect(run.player.poison).toBe(2)
    takeTurn(run, 'right')
    expect(run.kills).toBe(1)
    expect(run.player.poison).toBe(1)
    expect(takeTurn(run, 'wait').at(-1)).toEqual({ type: 'death', source: 'poison' })
    expect(run.turn).toBe(3)
    expect(takeTurn(run, 'eat')).toEqual([])
})

test('a last apple can save a poisoned player before the damage lands', () => {
    const run = corridor()
    run.monsters = []
    run.player.health = 1
    run.player.poison = 1
    run.player.inventory.apple = 1
    expect(takeTurn(run, 'eat').map(e => e.type)).toEqual(['eat', 'hit'])
    expect(run.player.health).toBe(3)
    expect(run.player.poison).toBe(0)
})

test('terrain memory hides unseen monsters and webs while status remains visible', () => {
    const run = corridor('spider')
    run.monsters[0].position.x = 4
    run.webs.add(WIDTH + 3)
    const view = createView(run.cave)
    const frame = () => view(run, [], 40, 12).map(l => l.replace(/<[^>]+>/g, ''))
    expect(frame().join('')).toContain('#s')
    run.player.visibility = 1
    run.player.poison = 2
    run.player.webbed = true
    const lines = frame()
    expect(lines.slice(2).join('')).not.toMatch(/[#s]/)
    expect(lines.join('')).toContain('Poison 2  Web')
    expect(lines.every(l => l.length <= 40)).toBe(true)
})

test('lethal poison at the stairs ends the run without announcing another floor', () => {
    const run = corridor()
    run.player.position.x = 4
    run.player.health = 1
    run.player.poison = 1
    const events = takeTurn(run, 'right')
    expect(events.at(-1)).toEqual({ type: 'death', source: 'poison' })
    expect(events.some(e => e.type === 'ascend')).toBe(false)
    expect(run.floor).toBe(1)
})

test('combat names the attacker once in an exchange and distinguishes other sources', () => {
    const run = corridor('goblin')
    expect(logEntry(takeTurn(run, 'right'), run)).toBe('g Goblin: HP −1  g −1')
    expect(logEntry(takeTurn(run, 'right'), run)).toContain('g Goblin †')
    expect(logEntry([{ type: 'steal', gold: 2 }], run)).toBe('g Goblin: −2 gold')
    const entry = logEntry([
        { type: 'hit', source: 'rat', damage: 1 },
        { type: 'hit', source: 'bat', damage: 1 },
        { type: 'hit', source: 'rat', damage: 1 },
    ], run)
    expect(entry).toBe('r Rat: HP −2  b Bat: HP −1')
    const frame = createView(run.cave)(run, ['older', entry], 18, 8)
    expect(frame.slice(-2).join(' ').replace(/<[^>]*>/g, '')).toBe(entry)
})

test('creature entries reveal only sightings and survive changing floors', () => {
    const run = corridor('spider')
    run.monsters[0].position.x = 4
    const encountered = new Set<Kind>()
    const view = createView(run.cave, encountered)
    const unknown: [string, string] = ['?', 'Unencountered creature']
    run.player.visibility = 1
    view(run, [], 80, 27)
    expect(creatureRows(encountered)).toEqual(Array(Object.keys(species).length).fill(unknown))
    run.player.visibility = 8
    view(run, [], 4, 8)
    expect(encountered.size).toBe(0)
    view(run, [], 80, 27)
    expect(creatureRows(encountered).filter(([glyph]) => glyph !== '?')).toEqual([['s', 'Spider']])
    run.monsters = []
    run.player.position.x = 4
    takeTurn(run, 'right')
    createView(run.cave, encountered)(run, [], 80, 27)
    expect(creatureRows(encountered)[3]).toEqual(['s', 'Spider'])
})

test('loot, merchants and locked chests use distinct reachable tiles with a key before the chest', () => {
    const found = new Set<ItemName>()
    for (let seed = 1; seed <= 250; seed++) {
        for (let floor = 1; floor <= lastFloor; floor++) {
            const { cave, monsters, ground, merchant, chest, traps } = createFloor(seed, floor)
            const steps = walkingDistances(cave)
            expect(steps[index(cave.end)]).toBeGreaterThanOrEqual(30)
            const reserved = new Set([index(cave.start), index(cave.end)])
            const check = (tile: number) => {
                expect(steps[tile]).toBeGreaterThan(0)
                expect(reserved.has(tile)).toBe(false)
                reserved.add(tile)
            }
            for (const m of monsters) {
                check(index(m.position))
                expect(distance(m.position, cave.start)).toBeGreaterThanOrEqual(10)
            }
            for (const tile of traps) check(tile)
            if (floor === lastFloor - floorsPerBiome) {
                expect(traps.size).toBe(2)
                const detour = walk(cave.layer, cave.start, { blocked: traps }).distances
                expect(detour[index(cave.end)]).toBeGreaterThan(steps[index(cave.end)])
            }
            if (floor === lastFloor) expect(monsters.map(m => m.kind)).toEqual(['golem'])
            for (const [tile, { item: id }] of ground) {
                check(tile)
                found.add(id)
            }
            expect([...ground.keys()].some(t => steps[t] <= 2)).toBe(true)
            if (floor === 2) {
                const weapons = [...ground.values()].map(stack => stack.item).filter(id => items[id].kind === 'weapon')
                expect(new Set(weapons).size).toBe(2)
                const rats = monsters.filter(m => m.kind === 'rat')
                expect(rats.some(a => rats.some(b => distance(a.position, b.position) === 1))).toBe(true)
            }
            expect(!!merchant).toBe(floor < lastFloor && floor % floorsPerBiome === 0)
            if (merchant) {
                check(merchant.tile)
                expect(steps[merchant.tile]).toBeLessThan(10)
                expect(new Set(merchant.stock).size).toBe(merchant.stock.length)
                expect(merchant.stock).toContain('backpack')
            }
            expect(!!chest).toBe(floor >= 3 && floor < lastFloor)
            if (chest) {
                check(chest.tile)
                if (floor === 3) {
                    const guard = monsters.some(m => m.kind === 'beast' &&
                        [2, WIDTH * 2].includes(Math.abs(index(m.position) - chest.tile)))
                    expect(guard).toBe(true)
                }
                const key = [...ground].find(([, stack]) => stack.item === 'key')![0]
                expect(steps[key]).toBeLessThan(steps[chest.tile])
                found.add(chest.relic)
            }
        }
    }
    expect(found).toEqual(new Set(itemNames.filter(id => id !== 'gold-coin')))
}, 30000)

function emptyCorridor() {
    const run = corridor()
    run.monsters = []
    return run
}

test('inventory shortcuts move, replace and toggle without using an item or taking a turn', () => {
    const run = emptyCorridor()
    Object.assign(run.player.inventory, { apple: 2, oil: 1, key: 1, sword: 1, leather: 1, fang: 1 })
    const unexpected = () => { throw new Error('Unexpected action') }
    let renders = 0
    const entries = inventoryPage(run, unexpected, unexpected, () => renders++).menu!
    const [apple, oil, ...others] = entries
    expect(apple.actions[0].disabled).toBe(true)
    expect(apple.onKey?.('1')).toBe(true)
    expect(apple.value).toBe('[1] ×2')
    for (const entry of others) expect(entry.onKey?.('1')).toBe(false)
    for (const key of ['0', '6', 'a']) expect(oil.onKey?.(key)).toBe(false)
    expect(run.player.shortcuts).toEqual({ 1: 'apple' })
    apple.onKey?.('5')
    expect(run.player.shortcuts).toEqual({ 5: 'apple' })
    oil.onKey?.('5')
    expect(apple.value).toBe('×2')
    expect(oil.value).toBe('[5]')
    oil.onKey?.('5')
    expect(run.player.shortcuts).toEqual({})
    expect(renders).toBe(4)
    expect(run.turn).toBe(0)
    expect(run.player.inventory.apple).toBe(2)
})

test('all five slots track stock, fit the HUD and persist across floors within one run', () => {
    const run = emptyCorridor()
    Object.assign(run.player.inventory, { apple: 1, 'health-potion': 1, antidote: 1, oil: 1, stone: 12 })
    const menu = inventoryPage(run, () => {}, () => {}, () => {}).menu!
    menu.forEach((entry, i) => entry.onKey?.(String(i + 1)))
    const view = createView(run.cave)
    const bar = () => view(run, [], 80, 12)[1]
    expect(bar()).toMatch(/\[1\] Apple ×1.*\[2\] Potion ×1.*\[3\] Antidote ×1.*\[4\] Oil ×1.*\[5\] Stone ×12/)
    for (const width of [12, 28, 40, 65, 80]) {
        const lines = view(run, [], width, 10)
        expect(lines.every(line => line.replace(/<[^>]*>/g, '').length <= width)).toBe(true)
    }
    takeTurn(run, { type: 'use', item: run.player.shortcuts[4]! })
    expect(bar()).toContain('[4] Oil ×0')
    expect(takeTurn(run, { type: 'use', item: run.player.shortcuts[4]! })).toEqual([])
    run.ground.set(WIDTH + 2, { item: 'oil', count: 1 })
    takeTurn(run, 'right')
    expect(bar()).toContain('[4] Oil ×1')
    for (let i = 0; i < 3; i++) takeTurn(run, 'right')
    expect(run.floor).toBe(2)
    expect(run.player.shortcuts[4]).toBe('oil')
    expect(createRun(run.seed).player.shortcuts).toEqual({})
})

test('gold and stone stack as resources, but only stones can be assigned and used', () => {
    const run = emptyCorridor()
    const { player } = run
    Object.assign(player.inventory, { 'gold-coin': 5, stone: 1 })
    const page = inventoryPage(run, () => {}, () => {}, () => {})
    expect(page.title).toBe('Pack 2/7')
    const [stone, gold] = page.menu!
    expect(items.stone.kind).toBe('resource')
    expect(items['gold-coin'].kind).toBe('resource')
    expect(stone.value).toBe('×1')
    expect(stone.onKey?.('1')).toBe(true)
    expect(gold.label).toBe('$ Gold')
    expect(gold.value).toBe('×5')
    expect(gold.onKey?.('1')).toBe(false)
    expect(gold.actions.map(action => action.key)).toEqual(['d'])
    expect(takeTurn(run, { type: 'use', item: 'gold-coin' })).toEqual([])
    expect(player.shortcuts[1]).toBe('stone')
    takeTurn(run, { type: 'drop', item: 'gold-coin' })
    expect(player.inventory['gold-coin']).toBe(4)
    takeTurn(run, 'take')
    expect(player.inventory['gold-coin']).toBe(5)
})

test('a full pack leaves the entire coin stack for later without overwriting another find', () => {
    const run = corridor('rat')
    const { player } = run
    Object.assign(player.inventory, { sword: 1, dagger: 1, spear: 1, key: 1, stone: 1, oil: 1, apple: 1 })
    run.monsters[0].inventory['gold-coin'] = 4
    run.ground.set(WIDTH + 2, { item: 'hammer', count: 1 })
    const events = takeTurn(run, 'right')
    expect(events[0]).toMatchObject({ type: 'kill', gold: 0 })
    expect(logEntry(events, run)).not.toContain('+0 gold')
    expect(pack(player)).toHaveLength(7)
    expect(run.ground.get(WIDTH + 2)?.item).toBe('hammer')
    expect(run.ground.get(WIDTH + 3)).toEqual({ item: 'gold-coin', count: 4 })
    takeTurn(run, 'right')
    takeTurn(run, { type: 'use', item: 'oil' })
    expect(logEntry(takeTurn(run, 'right'), run)).toBe('+4 gold')
    expect(player.inventory['gold-coin']).toBe(4)
    expect(pack(player)).toHaveLength(7)
})

test('equipment comparisons distinguish unchanged stats, gains, losses and penalties', () => {
    const run = emptyCorridor()
    const { player } = run
    player.weapon = 'hammer'
    player.armour = 'leather'
    Object.assign(player.inventory, { dagger: 1, sword: 1, heavy: 1, heart: 1 })
    const preview = (item: ItemName) => inventoryPage(run, () => {}, () => {}, () => {}).menu!
        .find(entry => entry.id === item)!.detail
    expect(preview('dagger')).toEqual([
        { text: 'ATK 1' }, { text: '+2 Unaware', tone: 'gain' }, { text: 'Knockback 50%', tone: 'loss' },
    ])
    expect(preview('hammer')).toEqual([{ text: 'ATK 1' }, { text: 'Knockback 50%' }])
    expect(preview('sword')[0]).toEqual({ text: 'ATK 2', tone: 'gain' })
    expect(preview('heavy')).toEqual([
        { text: 'Block 1 in 2', tone: 'gain' }, { text: 'Sight -2', tone: 'loss' },
    ])
    expect(preview('heart')).toEqual([
        { text: 'ATK ×2', tone: 'gain' }, { text: 'Max HP ÷2', tone: 'loss' },
    ])
    takeTurn(run, { type: 'use', item: 'heavy' })
    takeTurn(run, { type: 'use', item: 'sword' })
    expect(preview('leather')).toEqual([
        { text: 'Block 1 in 3', tone: 'loss' }, { text: 'Sight 0', tone: 'gain' },
    ])
    expect(preview('dagger')[0]).toEqual({ text: 'ATK 1', tone: 'loss' })
})

test('full packs accept stacks, leave other finds and swap equipment without losing an item', () => {
    const run = emptyCorridor()
    const { player } = run
    Object.assign(player.inventory, { dagger: 1, spear: 1, apple: 1, key: 1, stone: 1, oil: 1, 'gold-coin': 5 })
    player.weapon = 'hammer'
    run.ground.set(WIDTH + 2, { item: 'apple', count: 1 })
    run.ground.set(WIDTH + 3, { item: 'sword', count: 1 })
    takeTurn(run, 'right')
    expect(player.inventory.apple).toBe(2)
    expect(takeTurn(run, 'right').at(-1)).toMatchObject({ type: 'left', reason: 'Pack full' })
    expect(takeTurn(run, 'take')).toEqual([])
    expect(takeTurn(run, { type: 'drop', item: 'key' })).toEqual([])
    expect(takeTurn(run, { type: 'use', item: 'hammer' })).toEqual([])
    const preview = inventoryPage(run, () => {}, () => {}, () => {}).menu?.find(entry => entry.label.includes('Spear'))
    expect(preview?.detail).toEqual([
        { text: 'ATK 1' }, { text: 'Reach 2', tone: 'gain' }, { text: 'Knockback 50%', tone: 'loss' },
    ])
    expect(run.turn).toBe(2)
    takeTurn(run, { type: 'use', item: 'spear' })
    expect(player.inventory.hammer).toBe(1)
    expect(run.player.weapon).toBe('spear')
    expect(pack(player)).toHaveLength(7)
    takeTurn(run, 'left')
    takeTurn(run, { type: 'drop', item: 'key' })
    expect(run.ground.get(WIDTH + 2)).toEqual({ item: 'key', count: 1 })
    takeTurn(run, 'right')
    expect(player.inventory.sword).toBe(1)
    expect(run.ground.has(WIDTH + 3)).toBe(false)
    takeTurn(run, 'right')
    takeTurn(run, 'right')
    expect(run.floor).toBe(2)
    expect(run.player.weapon).toBe('spear')
    expect(pack(run.player)).toHaveLength(7)
    expect(createRun(run.seed).player.weapon).toBeUndefined()
})

test('potions, antidote and oil only take effect on committed turns', () => {
    const run = emptyCorridor()
    const { player } = run
    Object.assign(player.inventory, { 'health-potion': 1, antidote: 1, oil: 1 })
    expect(takeTurn(run, { type: 'use', item: 'health-potion' })).toEqual([])
    expect(takeTurn(run, { type: 'use', item: 'antidote' })).toEqual([])
    player.health = 1
    player.poison = 1
    takeTurn(run, { type: 'use', item: 'antidote' })
    expect(player.poison).toBe(0)
    takeTurn(run, { type: 'use', item: 'health-potion' })
    expect(player.health).toBe(6)
    takeTurn(run, { type: 'use', item: 'oil' })
    expect(sight(player)).toBe(12)
    takeTurn(run, 'left')
    expect(player.oil).toBe(100)
    for (let i = 0; i < 99; i++) takeTurn(run, 'wait')
    expect(player.oil).toBe(1)
    expect(sight(player)).toBe(12)
    takeTurn(run, 'wait')
    expect(player.oil).toBe(0)
    expect(sight(player)).toBe(8)
    expect(pack(player)).toEqual([])
    expect(run.turn).toBe(103)
})

test('apples and potions stay usable until the current HP cap and return after a slam', () => {
    for (const heart of [false, true]) {
        const run = emptyCorridor()
        const { player } = run
        Object.assign(player.inventory, { apple: 3, 'health-potion': 2 })
        if (heart) {
            player.inventory.heart = 1
            takeTurn(run, { type: 'use', item: 'heart' })
        }
        const healing = () => inventoryPage(run, () => {}, () => {}, () => {}).menu!.slice(0, 2)
        player.health = player.maxHealth - 4
        takeTurn(run, 'eat')
        expect(healing().every(entry => !entry.actions[0].disabled)).toBe(true)
        const golem = createMonster(() => 0.5, 'golem')
        golem.position = { x: 3, y: 1 }
        run.monsters.push(golem)
        takeTurn(run, { type: 'use', item: 'apple' })
        for (const entry of healing()) {
            expect(entry.actions[0].disabled).toBe(true)
            expect(entry.note).toBe(heart ? 'Full HP 5/5 · Glass Heart' : 'Full HP 10/10')
        }
        expect(takeTurn(run, 'eat')).toEqual([])
        expect(takeTurn(run, { type: 'use', item: 'health-potion' })).toEqual([])
        expect(takeTurn(run, 'wait').at(-1)?.type).toBe('hit')
        expect(healing().every(entry => !entry.actions[0].disabled && !entry.note)).toBe(true)
        expect(takeTurn(run, { type: 'use', item: 'health-potion' })[0]).toEqual({ type: 'drink', healed: 3 })
        expect(player.health).toBe(player.maxHealth)
    }
})

test('a missed stone distracts a nearby pursuer and opens a dagger ambush', () => {
    const run = corridor()
    run.player.inventory.stone = 1
    run.player.weapon = 'dagger'
    const beast = run.monsters[0]
    run.cave.layer[2 * WIDTH + 2] = CAVE
    beast.position.y = 2
    beast.lastSeen = { ...run.player.position }
    expect(takeTurn(run, { type: 'throw', direction: 'left' })).toEqual([])
    expect(run.player.inventory.stone).toBe(1)
    expect(takeTurn(run, { type: 'throw', direction: 'right' })[0]).toEqual({ type: 'throw', target: 'beast' })
    expect(beast.position).toEqual({ x: 2, y: 1 })
    expect(beast.distracted).toBe(2)
    expect(run.player.inventory.stone).toBe(0)
    expect(takeTurn(run, 'right')[0].type).toBe('kill')
    const alerted = corridor()
    alerted.player.weapon = 'dagger'
    takeTurn(alerted, 'wait')
    expect(takeTurn(alerted, 'right')[0]).toMatchObject({ type: 'attack', damage: 1 })
})

test('direct stone hits stop at the first creature, break distraction and deal exactly one damage', () => {
    const run = corridor()
    const beast = run.monsters[0]
    beast.position.x = 3
    beast.distracted = 2
    const rat = createMonster(() => 0.5, 'rat')
    rat.position = { x: 4, y: 1 }
    run.monsters.push(rat)
    run.player.relics.push('heart')
    run.player.weapon = 'hammer'
    run.player.inventory.stone = 1
    expect(takeTurn(run, { type: 'throw', direction: 'right' })[0]).toEqual({ type: 'attack', target: 'beast', damage: 1 })
    expect(beast.health).toBe(2)
    expect(beast.position.x).toBe(2)
    expect(beast.distracted).toBe(0)
    expect(rat.health).toBe(1)
    expect(rat.distracted).toBe(0)
    expect(run.player.inventory.stone).toBe(0)
    expect(run.turn).toBe(1)
})

test('a lethal stone grants loot and prevents retaliation, even on a pending slam', () => {
    const run = corridor('golem')
    const boss = run.monsters[0]
    boss.health = 1
    run.player.inventory.stone = 1
    takeTurn(run, 'wait')
    expect(takeTurn(run, { type: 'throw', direction: 'right' }).map(e => e.type)).toEqual(['kill'])
    expect(run.player.health).toBe(10)
    expect(run.player.inventory['gold-coin']).toBe(boss.inventory['gold-coin'])
    expect(run.kills).toBe(1)
})

test('hammer knockback is reproducible and a failed roll allows retaliation', () => {
    const strike = (seed: number) => {
        const run = corridor()
        run.seed = seed
        run.player.weapon = 'hammer'
        expect(takeTurn(run, 'left')).toEqual([])
        takeTurn(run, 'right')
        return [run.monsters[0].position.x, run.player.health]
    }
    expect(strike(1)).toEqual([3, 10])
    expect(strike(2)).toEqual([2, 9])
    expect(strike(1)).toEqual([3, 10])
})

test('spear reaches through open space, hammer needs room, and sword deals steady damage', () => {
    const run = corridor()
    const beast = run.monsters[0]
    beast.position.x = 3
    run.player.weapon = 'spear'
    run.cave.layer[WIDTH + 2] = MOUNTAIN
    expect(takeTurn(run, 'right')).toEqual([])
    run.cave.layer[WIDTH + 2] = CAVE
    takeTurn(run, 'right')
    expect(run.player.position.x).toBe(1)
    expect(beast.health).toBe(2)
    expect(beast.position.x).toBe(2)
    run.player.weapon = 'hammer'
    takeTurn(run, 'right')
    expect(beast.position.x).toBe(3)
    expect(run.player.health).toBe(10)
    const blocked = corridor()
    blocked.player.weapon = 'hammer'
    blocked.monsters.push({ ...createMonster(() => 0, 'rat'), position: { x: 3, y: 1 } })
    takeTurn(blocked, 'right')
    expect(blocked.monsters[0].position.x).toBe(2)
    expect(blocked.player.health).toBe(9)
    blocked.player.weapon = 'sword'
    expect(takeTurn(blocked, 'right')[0].type).toBe('kill')
})

test('armour blocks physical blows on a cadence and heavy armour limits sight', () => {
    for (const armour of ['heavy', 'leather'] as const) {
        const run = corridor()
        run.player.armour = armour
        expect(sight(run.player)).toBe(armour === 'heavy' ? 6 : 8)
        const hits = armour === 'heavy' ? 2 : 3
        for (let i = 1; i < hits; i++) takeTurn(run, 'wait')
        run.player.poison = 1
        expect(takeTurn(run, 'wait').map(e => e.type)).toEqual(['wait', 'hit', 'block'])
        expect(run.player.health).toBe(10 - hits)
    }
})

test('chests require a key, award one relic and stay open', () => {
    const run = emptyCorridor()
    run.chest = { tile: WIDTH + 2, relic: 'heart' }
    expect(takeTurn(run, 'right').at(-1)?.type).toBe('locked')
    expect(takeTurn(run, 'take')).toEqual([])
    run.player.inventory.key = 1
    expect(takeTurn(run, 'take').map(e => e.type)).toEqual(['unlock', 'pickup'])
    expect(run.player.inventory.key).toBe(0)
    expect(run.player.inventory.heart).toBe(1)
    expect(run.chest).toBeUndefined()
    expect(takeTurn(run, 'take')).toEqual([])
    expect(run.chests).toBe(1)
})

test('Glass Heart changes the health cap and doubles damage without healing on removal', () => {
    const run = emptyCorridor()
    run.player.inventory.heart = 1
    takeTurn(run, { type: 'use', item: 'heart' })
    expect(run.player.health).toBe(5)
    expect(run.player.maxHealth).toBe(5)
    run.monsters = corridor('bat').monsters
    expect(takeTurn(run, 'right')[0].type).toBe('kill')
    takeTurn(run, { type: 'use', item: 'heart' })
    expect(run.player.maxHealth).toBe(10)
    expect(run.player.health).toBe(5)
})

test('reflected kills grant loot and Fang healing without skipping the next attacker', () => {
    const run = corridor('rat')
    run.player.relics = ['crown', 'fang']
    run.cave.layer[WIDTH * 2 + 1] = CAVE
    run.monsters.push({ ...createMonster(() => 0, 'rat'), position: { x: 1, y: 2 } })
    takeTurn(run, 'wait')
    expect(run.monsters).toHaveLength(0)
    expect(run.player.health).toBe(8)
    expect(run.player.inventory['gold-coin']).toBe(4)
    run.monsters = corridor('rat').monsters
    expect(takeTurn(run, 'right').at(-1)).toEqual({ type: 'fang', healed: 1 })
    expect(run.kills).toBe(3)
    expect(run.player.health).toBe(9)
})

test('merchant purchases require proximity, room, gold and remaining stock', () => {
    const run = emptyCorridor()
    const { player } = run
    run.merchant = { tile: WIDTH + 2, stock: ['sword', 'oil'] }
    const buy = { type: 'buy', item: 'sword' } as const
    player.inventory['gold-coin'] = items.sword.price
    expect(takeTurn(run, buy)).toEqual([])
    takeTurn(run, 'right')
    player.inventory['gold-coin']--
    expect(merchantPage(run, () => {}).menu?.[0].actions[0].disabled).toBe(true)
    expect(takeTurn(run, buy)).toEqual([])
    player.inventory['gold-coin'] += 2
    Object.assign(player.inventory, { dagger: 1, spear: 1, apple: 1, key: 1, stone: 1, oil: 1 })
    expect(takeTurn(run, buy)).toEqual([])
    expect(run.turn).toBe(1)
    expect(player.inventory['gold-coin']).toBe(items.sword.price + 1)
    player.inventory['gold-coin']--
    expect(takeTurn(run, buy)).toEqual([buy])
    expect(run.merchant.stock).toEqual(['oil'])
    expect(player.inventory['gold-coin']).toBe(0)
    expect(player.inventory.sword).toBe(1)
    player.inventory['gold-coin'] = 99
    expect(takeTurn(run, buy)).toEqual([])
    expect(run.turn).toBe(2)
})

test('merchants pay one third rounded up per unit and restock at full price', () => {
    const run = emptyCorridor()
    const { player } = run
    const merchant = { tile: WIDTH + 2, stock: ['health-potion'] as ItemName[] }
    run.merchant = merchant
    Object.assign(player.inventory, { 'health-potion': 2, 'gold-coin': 5 })
    player.shortcuts[1] = 'health-potion'
    const sell = { type: 'sell', item: 'health-potion' } as const
    expect(takeTurn(run, sell)).toEqual([])
    takeTurn(run, 'right')
    const page = () => merchantPage(run, action => { takeTurn(run, action) })
    expect(page().menu![1].value).toBe('2 gold')
    page().menu![1].actions[0].run()
    expect(player.inventory['health-potion']).toBe(1)
    expect(player.inventory['gold-coin']).toBe(7)
    expect(page().menu![0].label).toContain('×2')
    const events = takeTurn(run, sell)
    expect(logEntry(events, run)).toBe('− Health potion  +2 gold')
    expect(player.inventory['gold-coin']).toBe(9)
    expect(page().menu).toHaveLength(1)
    expect(takeTurn(run, sell)).toEqual([])
    expect(takeTurn(run, { type: 'sell', item: 'gold-coin' })).toEqual([])
    expect(run.turn).toBe(3)
    page().menu![0].actions[0].run()
    expect(player.inventory['gold-coin']).toBe(4)
    expect(player.inventory['health-potion']).toBe(1)
    expect(player.shortcuts[1]).toBe('health-potion')
    expect(merchant.stock).toHaveLength(2)
})

test('selling protects worn gear and reserves a slot for the first gold coin', () => {
    const run = emptyCorridor()
    const { player } = run
    run.merchant = { tile: index(player.position), stock: [] }
    player.weapon = 'hammer'
    Object.assign(player.inventory, { apple: 2, stone: 1, key: 1, oil: 1, dagger: 1, sword: 1, antidote: 1 })
    expect(takeTurn(run, { type: 'sell', item: 'hammer' })).toEqual([])
    expect(takeTurn(run, { type: 'sell', item: 'apple' })).toEqual([])
    expect(run.turn).toBe(0)
    expect(player.inventory.apple).toBe(2)
    expect(player.weapon).toBe('hammer')
    const sell = { type: 'sell', item: 'sword' } as const
    expect(takeTurn(run, sell)).toEqual([sell])
    expect(player.inventory['gold-coin']).toBe(4)
    expect(pack(player)).toHaveLength(7)
    expect(run.merchant.stock).toEqual(['sword'])
    takeTurn(run, { type: 'sell', item: 'apple' })
    expect(player.inventory['gold-coin']).toBe(5)
    expect(pack(player)).toHaveLength(7)
})

test('Bigger Backpack expands a full pack to twelve slots for this run only', () => {
    const run = emptyCorridor()
    const { player } = run
    run.merchant = { tile: index(player.position), stock: ['backpack'] }
    Object.assign(player.inventory, { apple: 1, stone: 1, key: 1, oil: 1, antidote: 1, dagger: 1, 'gold-coin': 49 })
    const buy = { type: 'buy', item: 'backpack' } as const
    const offer = () => merchantPage(run, () => {}).menu![0]
    expect(offer().value).toBe('50 gold')
    expect(offer().note).toBe('Insufficient gold')
    expect(takeTurn(run, buy)).toEqual([])
    player.inventory['gold-coin'] = 51
    expect(offer().actions[0]).toMatchObject({ key: ' ', disabled: false })
    expect(takeTurn(run, buy)).toEqual([buy])
    expect(run.merchant.stock).toEqual([])
    expect(player.inventory['gold-coin']).toBe(1)
    expect(inventoryPage(run, () => {}, () => {}, () => {}).title).toBe('Pack 7/12')
    Object.assign(player.inventory, { spear: 1, hammer: 1, heavy: 1, leather: 1 })
    run.ground.set(WIDTH + 2, { item: 'sword', count: 1 })
    run.ground.set(WIDTH + 3, { item: 'fang', count: 1 })
    expect(takeTurn(run, 'right').at(-1)?.type).toBe('pickup')
    expect(takeTurn(run, 'right').at(-1)?.type).toBe('left')
    expect(pack(player)).toHaveLength(12)
    takeTurn(run, 'right')
    takeTurn(run, 'right')
    expect(run.floor).toBe(2)
    expect(run.player.packSize).toBe(12)
    expect(createRun(run.seed).player.packSize).toBe(7)
})

test('extinguishing the lantern saves oil and conceals the player, but bats still hunt', () => {
    const run = corridor()
    const { player } = run
    const beast = run.monsters[0]
    beast.position.x = 4
    player.oil = 5
    expect(takeTurn(run, 'lantern')).toEqual([{ type: 'lantern' }])
    expect(sight(player)).toBe(3)
    takeTurn(run, 'wait')
    expect(player.oil).toBe(5)
    expect(beast.lastSeen).toBeUndefined()
    takeTurn(run, 'lantern')
    expect(beast.position.x).toBe(3)
    expect(sight(player)).toBe(12)
    expect(player.oil).toBe(4)

    const bat = corridor('bat')
    bat.monsters[0].position.x = 4
    takeTurn(bat, 'lantern')
    expect(bat.monsters[0].position.x).toBe(2)
    bat.player.oil = 10
    expect(takeTurn(bat, 'lantern').at(-1)).toEqual({ type: 'recoil', target: 'bat' })
    expect(bat.monsters[0].position.x).toBe(3)
})

test('noise travels around corners and unseen movement has a directional cue', () => {
    function bend() {
        const run = corridor('rat')
        run.cave.layer.fill(CAVE, WIDTH * 2 + 3, WIDTH * 2 + 5)
        run.cave.layer[WIDTH * 3 + 3] = CAVE
        run.monsters[0].position = { x: 3, y: 3 }
        run.player.lantern = false
        return run
    }
    const quiet = bend()
    takeTurn(quiet, 'right')
    expect(quiet.monsters[0].lastSeen).toBeUndefined()
    const noisy = bend()
    noisy.player.armour = 'heavy'
    expect(logEntry(takeTurn(noisy, 'right'), noisy)).toBe('Footsteps ↓')
    expect(noisy.monsters[0].position).toEqual({ x: 3, y: 2 })
    expect(noisy.monsters[0].lastSeen).toEqual({ x: 2, y: 1 })

    const fight = bend()
    fight.monsters.push({ ...createMonster(() => 0.5, 'rat'), position: { x: 2, y: 1 } })
    takeTurn(fight, 'right')
    expect(fight.monsters[0].lastSeen).toEqual(fight.player.position)
})

test('spikes fire once on steps, knockback and intermediate bat movement', () => {
    const run = emptyCorridor()
    run.traps.add(WIDTH + 2)
    expect(logEntry(takeTurn(run, 'right'), run)).toBe('Spikes: HP −2')
    takeTurn(run, 'left')
    takeTurn(run, 'right')
    expect(run.player.health).toBe(8)
    run.traps.add(WIDTH + 3)
    run.player.health = 1
    expect(takeTurn(run, 'right').at(-1)).toEqual({ type: 'death', source: 'trap' })

    const hammer = corridor()
    hammer.player.weapon = 'hammer'
    hammer.traps.add(WIDTH + 3)
    expect(takeTurn(hammer, 'right').map(e => e.type)).toEqual(['attack', 'spikes', 'kill'])
    expect(hammer.traps.size).toBe(0)
    expect(hammer.kills).toBe(1)
    expect(hammer.player.health).toBe(10)

    const bat = corridor('bat')
    bat.monsters[0].position.x = 4
    bat.traps.add(WIDTH + 3)
    takeTurn(bat, 'wait')
    expect(bat.monsters).toHaveLength(0)
    expect(bat.kills).toBe(1)
})

test('the golem marks a fixed line, allows a sidestep and recovers after the slam', () => {
    const run = corridor('golem')
    const boss = run.monsters[0]
    run.cave.layer[WIDTH * 2 + 1] = CAVE
    boss.position.x = 4
    const seen = new Set<Kind>()
    const view = createView(run.cave, seen)
    expect(takeTurn(run, 'wait').at(-1)).toEqual({ type: 'warning' })
    expect(boss.warning).toEqual([WIDTH + 3, WIDTH + 2, WIDTH + 1])
    expect(takeTurn(run, 'left')).toEqual([])
    expect(takeTurn(run, 'eat')).toEqual([])
    const frame = view(run, [], 40, 12).join('').replace(/<[^>]+>/g, '')
    expect(frame).toContain('☺××G')
    expect(frame).toContain('× Slam  G Golem 20/20')
    expect(seen.has('golem')).toBe(true)
    expect(run.turn).toBe(1)
    expect(takeTurn(run, 'down').at(-1)).toEqual({ type: 'slam' })
    expect(run.player.health).toBe(10)
    expect(boss.warning).toHaveLength(0)
    expect(takeTurn(run, 'up')).toEqual([{ type: 'step' }])
    takeTurn(run, 'wait')
    expect(takeTurn(run, 'right').at(-1)).toEqual({ type: 'hit', source: 'golem', damage: 3 })
})

test('only defeating the golem opens the surface, and escaping freezes the run', () => {
    const run = corridor('golem')
    run.floor = lastFloor
    run.player.position.x = 4
    const view = createView(run.cave)
    expect(view(run, [], 40, 12).join('')).toContain('+')
    expect(takeTurn(run, 'right')).toEqual([])
    expect(run.turn).toBe(0)
    run.monsters[0].position.x = 3
    run.monsters[0].health = 1
    takeTurn(run, 'wait')
    expect(takeTurn(run, 'left').map(e => e.type)).toEqual(['kill'])
    expect(run.player.health).toBe(10)
    expect(run.escaped).toBe(false)
    expect(view(run, [], 40, 12).join('')).toContain('↑')
    expect(takeTurn(run, 'right').at(-1)).toEqual({ type: 'victory' })
    expect(run.escaped).toBe(true)
    expect(run.floor).toBe(lastFloor)
    expect(takeTurn(run, 'left')).toEqual([])
    expect(run.turn).toBe(3)

    const poisoned = emptyCorridor()
    poisoned.floor = lastFloor
    poisoned.player.position.x = 4
    poisoned.player.health = poisoned.player.poison = 1
    expect(takeTurn(poisoned, 'right').at(-1)).toEqual({ type: 'death', source: 'poison' })
    expect(poisoned.escaped).toBe(false)
})

test('the two guards in the second chamber carry a bonus without changing ordinary rat loot', () => {
    for (let seed = 1; seed <= 100; seed++) {
        const rats = createFloor(seed, 2).monsters.filter(m => m.kind === 'rat')
        expect(rats.filter(m => m.inventory['gold-coin'] > 4)).toHaveLength(2)
    }
})

test('each floor fits one text grid, with the player centred even next to the map boundary', () => {
    for (let floor = 1; floor <= lastFloor; floor++) {
        const run = Object.assign(createRun(78), createFloor(78, floor))
        run.player.position = { ...run.cave.start }
        const original = structuredClone(run)
        const view = createView(run.cave)
        for (const [columns, rows] of [[80, 30], [65, 24], [49, 21], [44, 18], [43, 14], [28, 21], [28, 8], [12, 3], [1, 1]]) {
            const lines = view(run, [], columns, rows).map(l => l.replace(/<[^>]*>/g, ''))
            expect(lines.length).toBeLessThanOrEqual(rows)
            expect(lines.every(l => l.length <= columns)).toBe(true)
            expect(lines.join('').match(/☺/g)).toHaveLength(1)
            const center = lines.find(l => l.includes('☺'))!
            expect(Math.abs(center.indexOf('☺') - Math.floor(columns / 2))).toBeLessThanOrEqual(1)
        }
        expect(run).toEqual(original)
    }
})

test('fog reveals neither unseen loot nor creatures, and impacts preserve the same glyphs', () => {
    const run = corridor()
    run.player.lantern = false
    const seen = new Set<Kind>()
    const view = createView(run.cave, seen)
    run.monsters = []
    const before = view(run, [], 80, 30)
    run.monsters.push({ ...createMonster(() => 0.5, 'golem'), position: { x: 5, y: 1 } })
    run.ground.set(WIDTH + 5, { item: 'apple', count: 1 })
    expect(view(run, [], 80, 30)).toEqual(before)
    expect(seen.size).toBe(0)
    run.player.lantern = true
    run.turn++
    const after = view(run, [], 80, 30).join('\n')
    expect(after).toContain('G Golem')
    expect(seen.has('golem')).toBe(true)
    const impact = view(run, [], 80, 30, [{ type: 'slam' }]).join('\n')
    expect(impact).toContain('quake')
    expect(impact.replace(/<[^>]*>/g, '')).toBe(after.replace(/<[^>]*>/g, ''))
})

test('the illustrated menu has staggered lights and the floors have no backdrop or biome label', () => {
    const menu = openingScene(80, 24).join('')
    expect(new Set(menu.match(/lamp wick-\d/g)).size).toBe(8)
    expect(menu).toContain('◈')
    for (let floor = 1; floor <= lastFloor; floor++) {
        const run = Object.assign(createRun(78), createFloor(78, floor))
        run.player.position = { ...run.cave.start }
        const frame = createView(run.cave)(run, [], 80, 30)
        expect(frame[0]).not.toMatch(/Limestone|Glowroot|Amethyst|Foundry|Sunspire/)
        expect(frame.join('')).not.toMatch(/lamp|glint|dust|chain/)
    }
})

test('wide tiles join horizontal strokes and leave both vertical walls equally clear', () => {
    const run = emptyCorridor()
    for (let y = 1; y <= 5; y++) run.cave.layer.fill(CAVE, y * WIDTH + 1, y * WIDTH + 6)
    run.player.position = { x: 3, y: 3 }
    run.cave.start = { ...run.player.position }
    const rows = createView(run.cave)(run, [], 80, 15).map(l => l.replace(/<[^>]*>/g, '').trim())
    expect(rows).toContain('╔═══════════╗')
    expect(rows).toContain('╚═══════════╝')
    expect(rows.find(l => l.includes('☺'))).toMatch(/^║ ....☺.... ║$/)
    expect(rows.join('')).not.toContain('▓')
})

test('only active oil lights the terrain with a flickering warm glow', () => {
    const run = emptyCorridor()
    const view = createView(run.cave)
    const frame = () => view(run, [], 80, 30).join('')
    expect(frame()).not.toContain('flame')
    run.player.inventory.oil = 1
    takeTurn(run, { type: 'use', item: 'oil' })
    expect(frame()).toContain('flame')
    expect(frame()).toContain('Light 100')
    takeTurn(run, 'lantern')
    expect(frame()).not.toContain('flame')
    takeTurn(run, 'lantern')
    expect(frame()).toContain('flame')
    run.player.oil = 1
    takeTurn(run, 'wait')
    expect(frame()).not.toContain('flame')
})

test('each seed scales its own opening encounter to exactly four times the threat before the summit', () => {
    expect(lastFloor).toBe(15)
    const threat = (floor: ReturnType<typeof createFloor>) =>
        floor.monsters.reduce((sum, m) => sum + m.health * m.damage, 0)
    expect(threat(createFloor(1337, 1))).toBe(16)
    for (const seed of [0, 1, 5, 89, 1337, 2576, 0xffffffff]) {
        const run = createRun(seed)
        const opening = threat(run)
        let previous = opening
        for (let floor = 2; floor < lastFloor; floor++) {
            const level = createFloor(seed, floor, run.openingThreat)
            const actual = threat(level)
            expect(actual).toBeGreaterThanOrEqual(previous)
            expect(actual).toBe(Math.round(opening * (1 + 3 * (floor - 1) / (lastFloor - 2))))
            expect(level).toEqual(createFloor(seed, floor))
            previous = actual
        }
        expect(previous).toBe(4 * opening)
    }
})

test('the first encounter with each hunter belongs to its own biome', () => {
    const hunters: Kind[] = ['wolf', 'seer', 'knight', 'wraith']
    for (let floor = 1; floor < lastFloor; floor++) {
        const kinds = createFloor(1337, floor).monsters.map(m => m.kind)
        for (const [i, hunter] of hunters.entries()) {
            const debut = (i + 1) * floorsPerBiome + 1
            if (floor < debut) expect(kinds).not.toContain(hunter)
            if (floor >= debut && floor < debut + floorsPerBiome) expect(kinds).toContain(hunter)
        }
    }
})

test('every seer starts directly behind a distinct melee escort', () => {
    let pairs = 0
    for (const seed of [0, 1, 5, 89, 1337, 2576]) {
        for (let floor = 2 * floorsPerBiome + 1; floor < lastFloor; floor++) {
            const { cave, monsters } = createFloor(seed, floor)
            const distances = walkingDistances(cave)
            const escorts = new Set<number>()
            for (const [i, seer] of monsters.entries()) {
                if (seer.kind !== 'seer') continue
                const guard = monsters[i - 1]
                expect(guard.kind).toBe('beast')
                expect(distance(guard.position, seer.position)).toBe(1)
                const tile = index(guard.position)
                expect(distances[tile]).toBe(distances[index(seer.position)] - 1)
                expect(escorts.has(tile)).toBe(false)
                escorts.add(tile)
                pairs++
            }
        }
    }
    expect(pairs).toBeGreaterThan(0)
})

test('wolves pounce on sight, wraiths hunt in the dark and oil slows them', () => {
    for (const kind of ['wolf', 'wraith'] as const) {
        const run = corridor(kind)
        const hunter = run.monsters[0]
        hunter.position.x = 4
        run.player.lantern = false
        takeTurn(run, 'wait')
        if (kind === 'wolf') {
            expect(hunter.position.x).toBe(4)
            takeTurn(run, 'lantern')
        }
        expect(hunter.position.x).toBe(2)
        expect(takeTurn(run, 'wait').at(-1)).toEqual({ type: 'hit', source: kind, damage: kind === 'wolf' ? 2 : 3 })
    }
    const lit = corridor('wraith')
    lit.player.oil = 10
    lit.monsters[0].position.x = 4
    takeTurn(lit, 'wait')
    expect(lit.monsters[0].position.x).toBe(3)
})

test('a seer marks one fixed tile for a turn, then rests. A stone can break the cast', () => {
    for (const response of ['wait', 'right', 'stone'] as const) {
        const run = corridor('seer')
        const seer = run.monsters[0]
        seer.position.x = 4
        run.player.inventory.stone = 1
        takeTurn(run, 'wait')
        expect(seer.warning).toEqual([index(run.player.position)])
        expect(createView(run.cave)(run, [], 40, 12).join('')).toContain('× Shatter')
        takeTurn(run, response === 'stone' ? { type: 'throw', direction: 'right' } : response)
        expect(run.player.health).toBe(response === 'wait' ? 7 : 10)
        expect(seer.warning).toHaveLength(0)
        if (response === 'stone') expect(seer.health).toBe(2)
        else {
            takeTurn(run, 'wait')
            expect(seer.warning).toHaveLength(0)
        }
        takeTurn(run, 'wait')
        expect(seer.warning).toHaveLength(1)
    }
})

test('knight sweeps leave an opening to retreat and never erase other creatures in the warning', () => {
    const run = corridor('knight')
    run.cave.layer[2 * WIDTH + 1] = CAVE
    run.monsters.push({ ...createMonster(() => .5, 'rat'), position: { x: 3, y: 1 } })
    takeTurn(run, 'wait')
    expect(run.monsters[0].warning).toEqual([WIDTH + 1, WIDTH + 3])
    const frame = createView(run.cave)(run, [], 40, 12).join('').replace(/<[^>]+>/g, '')
    expect(frame).toContain('× Sweep')
    expect(frame).toContain('☺Kr')
    takeTurn(run, 'down')
    expect(run.player.health).toBe(10)
    takeTurn(run, 'up')
    takeTurn(run, 'wait')
    expect(run.player.health).toBe(7)
})

test('the Golem at half health can wind up immediately after a slam', () => {
    const run = corridor('golem')
    const boss = run.monsters[0]
    boss.health = boss.maxHealth / 2
    takeTurn(run, 'wait')
    takeTurn(run, 'wait')
    expect(run.player.health).toBe(7)
    expect(takeTurn(run, 'wait').at(-1)).toEqual({ type: 'warning' })
})

test('a Heart ember increases the run health cap once per shop, including under Glass Heart', () => {
    const run = emptyCorridor()
    const { player } = run
    player.inventory.heart = 1
    player.inventory['gold-coin'] = 50
    takeTurn(run, { type: 'use', item: 'heart' })
    run.merchant = { tile: index(player.position), stock: ['ember'] }
    expect(merchantPage(run, () => {}).menu![0].detail[0].text).toBe('Max HP +1')
    const buy = { type: 'buy', item: 'ember' } as const
    takeTurn(run, buy)
    expect(player.health).toBe(6)
    expect(takeTurn(run, buy)).toEqual([])
    takeTurn(run, { type: 'use', item: 'heart' })
    expect(player.maxHealth).toBe(12)
    run.merchant = { tile: index(player.position), stock: ['ember'] }
    takeTurn(run, buy)
    expect(player.maxHealth).toBe(14)
    expect(player.inventory['gold-coin']).toBe(0)
    run.player.position.x = 4
    takeTurn(run, 'right')
    expect(run.player.maxHealth).toBe(14)
    expect(createRun(run.seed).player.maxHealth).toBe(10)
})
