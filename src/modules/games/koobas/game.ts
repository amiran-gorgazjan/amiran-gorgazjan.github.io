import { resolveCombat, strike } from './combat'
import { createPlayer, sameTile, type Kind } from './entities'
import { CAVE } from './enums'
import { cannotCarry, equipped, items, swapGear, type ItemName } from './items'
import { getValueAt } from './layers'
import { placeLoot } from './loot'
import { directions, indexOf, walk } from './paths'
import { createCaveLayer, createMonsters, floorRandom } from './procedural'

export type Direction = keyof typeof directions
export type Action = Direction | 'eat' | 'wait' | 'take'
    | { type: 'use' | 'drop' | 'buy', item: ItemName }
    | { type: 'throw', direction: Direction }
export type GameEvent =
    | { type: 'step' | 'wait' | 'ascend' | 'poison' | 'web' | 'struggle' | 'unlock' | 'locked' }
    | { type: 'attack', target: Kind, damage: number }
    | { type: 'hit', source: Kind | 'poison', damage: number }
    | { type: 'block' | 'reflect', source: Kind }
    | { type: 'death', source: Kind | 'poison' }
    | { type: 'steal', gold: number }
    | { type: 'eat' | 'drink' | 'fang', healed: number }
    | { type: 'kill', target: Kind, gold: number, apples: number }
    | { type: 'throw', target?: Kind }
    | { type: 'pickup' | 'equip' | 'remove' | 'drop' | 'buy' | 'use', item: ItemName }
    | { type: 'left', item: ItemName, reason: string }

function createFloor(seed: number, floor: number) {
    const random = floorRandom(seed, floor)
    const cave = createCaveLayer(random)
    const monsters = createMonsters(cave, floor, random)
    return { floor, cave, webs: new Set<number>(), monsters, ...placeLoot(cave, monsters, floor, seed, random) }
}

export function createRun(seed: number) {
    const first = createFloor(seed, 1)
    const player = createPlayer()
    player.position = { ...first.cave.start }
    return { seed, turn: 0, kills: 0, player, ...first }
}
export type Run = ReturnType<typeof createRun>

export function atMerchant(run: Run) {
    return run.merchant?.tile === indexOf(run.player.position)
}

export function canDrop(run: Run, item: ItemName) {
    const here = indexOf(run.player.position)
    return run.player.inventory[item] > 0 && !run.ground.has(here) && !atMerchant(run) && run.chest?.tile !== here
}

export function cannotBuy(run: Run, item: ItemName) {
    if (!atMerchant(run) || !run.merchant?.stock.includes(item)) return 'Unavailable'
    return cannotCarry(run.player, item) ??
        (run.player.inventory['gold-coin'] < items[item].price ? 'Insufficient gold' : undefined)
}

export function canUseSupply(run: Run, item: ItemName) {
    const { player } = run
    if (!player.inventory[item]) return false
    switch (item) {
        case 'apple':
        case 'health-potion': return player.health < player.maxHealth
        case 'antidote': return player.poison > 0
        case 'key': return run.chest?.tile === indexOf(player.position)
        case 'stone':
        case 'oil': return true
        default: return false
    }
}

function collect(run: Run, events: GameEvent[]) {
    const { player, chest, ground } = run
    const here = indexOf(player.position)
    if (chest?.tile === here) {
        if (!player.inventory.key) {
            if (events.length) events.push({ type: 'locked' })
            return
        }
        player.inventory.key--
        ground.set(here, chest.relic)
        run.chest = undefined
        events.push({ type: 'unlock' })
    }
    const item = ground.get(here)
    if (!item) return
    const reason = cannotCarry(player, item)
    if (reason) {
        if (events.length) events.push({ type: 'left', item, reason })
        return
    }
    player.inventory[item]++
    ground.delete(here)
    events.push({ type: 'pickup', item })
}

function use(run: Run, item: ItemName, events: GameEvent[]) {
    const { player } = run
    if (items[item].kind !== 'supply') {
        const remove = equipped(player).includes(item)
        if (swapGear(player, item)) events.push({ type: remove ? 'remove' : 'equip', item })
        return
    }
    if (!canUseSupply(run, item)) return
    if (item === 'key') return collect(run, events)
    if (item === 'apple' || item === 'health-potion') {
        const healed = Math.min(items[item].heal, player.maxHealth - player.health)
        player.health += healed
        events.push({ type: item === 'apple' ? 'eat' : 'drink', healed })
    } else if (item === 'antidote') {
        player.poison = 0
        events.push({ type: 'use', item })
    } else if (item === 'oil') {
        player.oil += items.oil.turns
        events.push({ type: 'use', item })
    } else return
    player.inventory[item]--
}

function throwStone(run: Run, direction: Direction, events: GameEvent[]) {
    const { player, monsters, cave } = run
    if (!canUseSupply(run, 'stone')) return
    const step = directions[direction]
    const tile = { ...player.position }
    for (let i = 0; i < items.stone.range; i++) {
        if (getValueAt(cave.layer, tile.x + step.x, tile.y + step.y) !== CAVE) break
        tile.x += step.x
        tile.y += step.y
    }
    if (sameTile(tile, player.position)) return
    const { distances } = walk(cave.layer, tile)
    let nearest = items.stone.noise + 1
    let target
    for (const monster of monsters) {
        const steps = distances[indexOf(monster.position)]
        if (steps > 0 && steps < nearest) {
            nearest = steps
            target = monster
        }
    }
    if (target) {
        target.lastSeen = tile
        target.distracted = items.stone.turns
    }
    player.inventory.stone--
    events.push({ type: 'throw', target: target?.kind })
}

function act(run: Run, action: Action, events: GameEvent[]) {
    const { player, cave, merchant, ground } = run
    if (action === 'wait') return events.push({ type: 'wait' })
    if (action === 'eat') return use(run, 'apple', events)
    if (action === 'take') return collect(run, events)
    if (typeof action === 'object') {
        if (action.type === 'throw') return throwStone(run, action.direction, events)
        const { item } = action
        if (action.type === 'use') return use(run, item, events)
        if (action.type === 'drop') {
            if (!canDrop(run, item)) return
            player.inventory[item]--
            ground.set(indexOf(player.position), item)
            events.push({ type: 'drop', item })
        } else if (merchant && !cannotBuy(run, item)) {
            player.inventory['gold-coin'] -= items[item].price
            player.inventory[item]++
            merchant.stock.splice(merchant.stock.indexOf(item), 1)
            events.push({ type: 'buy', item })
        }
        return
    }

    const direction = directions[action]
    const tile = { x: player.position.x + direction.x, y: player.position.y + direction.y }
    if (getValueAt(cave.layer, tile.x, tile.y) !== CAVE) return
    if (strike(run, direction, events)) return
    if (player.webbed) return events.push({ type: 'struggle' })
    player.position = tile
    events.push({ type: 'step' })
    collect(run, events)
}

export function takeTurn(run: Run, action: Action): GameEvent[] {
    const { player } = run
    if (!player.health) return []
    const events: GameEvent[] = []
    act(run, action, events)
    if (!events.length) return []
    run.turn++
    const first = events[0]
    if (player.oil && !(first.type === 'use' && first.item === 'oil')) player.oil--
    player.webbed = first.type === 'step' && run.webs.delete(indexOf(player.position))
    if (player.webbed) events.push({ type: 'web' })

    resolveCombat(run, events)
    if (player.health && sameTile(player.position, run.cave.end)) {
        events[0] = { type: 'ascend' }
        Object.assign(run, createFloor(run.seed, run.floor + 1))
        player.position = { ...run.cave.start }
    }
    return events
}
