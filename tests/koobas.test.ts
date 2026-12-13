import { expect, test } from 'bun:test'
import { CAVE, MOUNTAIN, WIDTH } from '../src/modules/games/koobas/enums'
import { createMonster, type Kind, type Position } from '../src/modules/games/koobas/entities'
import { createRun, takeTurn } from '../src/modules/games/koobas/game'
import { createCaveLayer, createMonsters, floorRandom, type Cave } from '../src/modules/games/koobas/procedural'
import { itemNames, items, pack, sight, type ItemName } from '../src/modules/games/koobas/items'
import { inventoryPage, merchantPage } from '../src/modules/games/koobas/inventory'
import { placeLoot } from '../src/modules/games/koobas/loot'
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
        const header = lines.slice(0, columns === 80 ? 1 : 2).join(' ')
        expect(header).toContain(columns >= 28 ? '[h] Help' : '[h]')
        expect(header).not.toContain('Move or attack')
        expect(header).not.toContain('Seed')
        expect(header).not.toContain('4294967295')
        const map = lines.slice(columns === 80 ? 1 : 2).join('')
        expect(map.replaceAll('r', '')).not.toMatch(/[a-z]/i)
    }
    expect(logEntry([{ type: 'step' }], run)).toBe('')
    expect(logEntry([{ type: 'wait' }], run)).toBe('')
})

test('deeper encounters add rat packs, bats, spiders and goblins at safe, distinct positions', () => {
    const seen = [new Set<Kind>(), new Set<Kind>(), new Set<Kind>()]
    let pairs = 0
    for (let seed = 1; seed <= 100; seed++) {
        for (const [i, kinds] of seen.entries()) {
            const random = floorRandom(seed, i + 1)
            const cave = createCaveLayer(random)
            const monsters = createMonsters(cave, i + 1, random)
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
    expect(frame.slice(-2).join(' ')).toBe(entry)
})

test('creature entries reveal only sightings and survive changing floors', () => {
    const run = corridor('spider')
    run.monsters[0].position.x = 4
    const encountered = new Set<Kind>()
    const view = createView(run.cave, encountered)
    const unknown: [string, string] = ['?', 'Unencountered creature']
    run.player.visibility = 1
    view(run, [], 80, 27)
    expect(creatureRows(encountered)).toEqual(Array(5).fill(unknown))
    run.player.visibility = 8
    view(run, [], 4, 8)
    expect(encountered.size).toBe(0)
    view(run, [], 80, 27)
    expect(creatureRows(encountered)).toEqual([unknown, unknown, unknown, ['s', 'Spider'], unknown])
    run.monsters = []
    run.player.position.x = 4
    takeTurn(run, 'right')
    createView(run.cave, encountered)(run, [], 80, 27)
    expect(creatureRows(encountered)[3]).toEqual(['s', 'Spider'])
})

test('loot, merchants and locked chests use distinct reachable tiles with a key before the chest', () => {
    const found = new Set<ItemName>()
    for (let seed = 1; seed <= 250; seed++) {
        for (const floor of [1, 2, 3, 4]) {
            const random = floorRandom(seed, floor)
            const cave = createCaveLayer(random)
            const monsters = createMonsters(cave, floor, random)
            const { ground, merchant, chest } = placeLoot(cave, monsters, floor, seed, random)
            const steps = walkingDistances(cave)
            const reserved = new Set([index(cave.start), index(cave.end), ...monsters.map(m => index(m.position))])
            const check = (tile: number) => {
                expect(steps[tile]).toBeGreaterThan(0)
                expect(reserved.has(tile)).toBe(false)
                reserved.add(tile)
            }
            for (const [tile, id] of ground) {
                check(tile)
                found.add(id)
            }
            expect([...ground.keys()].some(t => steps[t] <= 2)).toBe(true)
            if (floor === 2) {
                const weapons = [...ground.values()].filter(id => items[id].kind === 'weapon')
                expect(new Set(weapons).size).toBe(2)
            }
            expect(!!merchant).toBe(floor === 3)
            if (merchant) {
                check(merchant.tile)
                expect(steps[merchant.tile]).toBeLessThan(10)
                expect(new Set(merchant.stock).size).toBe(merchant.stock.length)
            }
            expect(!!chest).toBe(floor >= 3)
            if (chest) {
                check(chest.tile)
                const key = [...ground].find(([, id]) => id === 'key')![0]
                expect(steps[key]).toBeLessThan(steps[chest.tile])
                found.add(chest.relic)
            }
        }
    }
    expect(found).toEqual(new Set(itemNames))
})

function emptyCorridor() {
    const run = corridor()
    run.monsters = []
    return run
}

test('full packs accept stacks, leave other finds and swap equipment without losing an item', () => {
    const run = emptyCorridor()
    const { player } = run
    Object.assign(player.inventory, { dagger: 1, spear: 1, apple: 1, key: 1, stone: 1, oil: 1 })
    player.weapon = 'hammer'
    run.ground.set(WIDTH + 2, 'apple')
    run.ground.set(WIDTH + 3, 'sword')
    takeTurn(run, 'right')
    expect(player.inventory.apple).toBe(2)
    expect(takeTurn(run, 'right').at(-1)).toMatchObject({ type: 'left', reason: 'Pack full' })
    expect(takeTurn(run, 'take')).toEqual([])
    expect(takeTurn(run, { type: 'drop', item: 'key' })).toEqual([])
    expect(takeTurn(run, { type: 'use', item: 'hammer' })).toEqual([])
    const preview = inventoryPage(run, () => {}, () => {}).menu?.find(entry => entry.label.includes('Spear'))
    expect(preview?.detail).toContain('Hammer')
    expect(preview?.detail).toContain('Reach 2')
    expect(run.turn).toBe(2)
    takeTurn(run, { type: 'use', item: 'spear' })
    expect(player.inventory.hammer).toBe(1)
    expect(run.player.weapon).toBe('spear')
    expect(pack(player)).toHaveLength(6)
    takeTurn(run, 'left')
    takeTurn(run, { type: 'drop', item: 'key' })
    expect(run.ground.get(WIDTH + 2)).toBe('key')
    takeTurn(run, 'right')
    expect(player.inventory.sword).toBe(1)
    expect(run.ground.has(WIDTH + 3)).toBe(false)
    takeTurn(run, 'right')
    takeTurn(run, 'right')
    expect(run.floor).toBe(2)
    expect(run.player.weapon).toBe('spear')
    expect(pack(run.player)).toHaveLength(6)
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
    expect(player.oil).toBe(30)
    for (let i = 0; i < items.oil.turns; i++) takeTurn(run, 'wait')
    expect(sight(player)).toBe(8)
    expect(pack(player)).toEqual([])
    expect(run.turn).toBe(33)
})

test('a stone pulls a pursuer away and opens a dagger ambush', () => {
    const run = corridor()
    run.player.inventory.stone = 1
    run.player.weapon = 'dagger'
    const beast = run.monsters[0]
    takeTurn(run, 'wait')
    expect(takeTurn(run, { type: 'throw', direction: 'left' })).toEqual([])
    expect(run.player.inventory.stone).toBe(1)
    expect(takeTurn(run, { type: 'throw', direction: 'right' })[0]).toMatchObject({ target: 'beast' })
    expect(beast.position.x).toBe(3)
    expect(run.player.inventory.stone).toBe(0)
    takeTurn(run, 'right')
    takeTurn(run, 'right')
    expect(takeTurn(run, 'right')[0].type).toBe('kill')
    const alerted = corridor()
    alerted.player.weapon = 'dagger'
    takeTurn(alerted, 'wait')
    expect(takeTurn(alerted, 'right')[0]).toMatchObject({ type: 'attack', damage: 1 })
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
    player.inventory['gold-coin']++
    Object.assign(player.inventory, { dagger: 1, spear: 1, apple: 1, key: 1, stone: 1, oil: 1 })
    expect(takeTurn(run, buy)).toEqual([])
    expect(run.turn).toBe(1)
    expect(player.inventory['gold-coin']).toBe(items.sword.price)
    player.inventory.oil = 0
    expect(takeTurn(run, buy)).toEqual([buy])
    expect(run.merchant.stock).toEqual(['oil'])
    expect(player.inventory['gold-coin']).toBe(0)
    expect(player.inventory.sword).toBe(1)
    player.inventory['gold-coin'] = 99
    expect(takeTurn(run, buy)).toEqual([])
    expect(run.turn).toBe(2)
})
