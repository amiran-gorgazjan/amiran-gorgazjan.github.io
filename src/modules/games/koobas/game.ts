import { hitMonster, resolveCombat, strike } from './combat'
import { createPlayer, sameTile, type Character, type Kind } from './entities'
import { CAVE } from './enums'
import { cannotCarry, emberHealth, equipped, isGear, items, offers, salePrice, swapGear, type ItemName, type Offer } from './items'
import { getValueAt } from './layers'
import { directions, indexOf, walk } from './paths'
import { createFloor } from './world'
import { lastFloor } from './progression'
import { totalThreat } from './encounters'

export type Direction = keyof typeof directions
export type DamageSource = Kind | 'poison' | 'trap'
export type Action = Direction | 'lantern' | 'eat' | 'wait' | 'take'
    | { type: 'use' | 'drop', item: ItemName }
    | { type: 'buy', item: Offer }
    | { type: 'sell', item: ItemName }
    | { type: 'throw', direction: Direction }
export type GameEvent =
    | { type: 'step' | 'wait' | 'ascend' | 'poison' | 'web' | 'struggle' | 'unlock' | 'locked' }
    | { type: 'victory' | 'warning' | 'slam' | 'lantern' }
    | { type: 'noise', direction: Direction }
    | { type: 'recoil', target: Kind }
    | { type: 'spikes', target: Kind, damage: number }
    | { type: 'attack', target: Kind, damage: number }
    | { type: 'hit', source: DamageSource, damage: number }
    | { type: 'block' | 'reflect', source: Kind }
    | { type: 'death', source: DamageSource }
    | { type: 'steal', gold: number }
    | { type: 'eat' | 'drink' | 'fang', healed: number }
    | { type: 'kill', target: Kind, gold: number, apples: number }
    | { type: 'throw', target?: Kind }
    | { type: 'pickup', item: ItemName, count: number }
    | { type: 'equip' | 'remove' | 'drop' | 'use', item: ItemName }
    | { type: 'buy', item: Offer }
    | { type: 'sell', item: ItemName }
    | { type: 'left', item: ItemName, reason: string }

export function createRun(seed: number, character: Character = 'wanderer') {
    const first = createFloor(seed, 1)
    const player = createPlayer(character)
    player.position = { ...first.cave.start }
    return { seed, character, openingThreat: totalThreat(first.monsters), escaped: false, turn: 0, kills: 0, chests: 0, player, ...first }
}
export type Run = ReturnType<typeof createRun>

export function stairsSealed(run: Run) {
    return run.monsters.some(m => m.kind === 'golem')
}

export function atMerchant(run: Run) {
    return run.merchant?.tile === indexOf(run.player.position)
}

export function canDrop(run: Run, item: ItemName) {
    const here = indexOf(run.player.position)
    return run.player.inventory[item] > 0 && !run.ground.has(here) && !atMerchant(run) && run.chest?.tile !== here
}

export function cannotSell(run: Run, item: ItemName) {
    const { player } = run
    if (!atMerchant(run) || item === 'gold-coin') return 'Unavailable'
    if (equipped(player).includes(item)) return 'Equipped'
    if (!player.inventory[item]) return 'Unavailable'
    // Selling the last unit frees its slot for the first gold coin.
    if (player.inventory[item] > 1) return cannotCarry(player, 'gold-coin')
}

export function cannotBuy(run: Run, item: Offer) {
    if (!atMerchant(run) || !run.merchant?.stock.includes(item)) return 'Unavailable'
    const { player } = run
    const { price } = offers[item]
    if (item === 'backpack') {
        if (player.packSize >= offers.backpack.capacity) return 'Already owned'
    } else if (item !== 'ember') {
        const reason = cannotCarry(player, item, price)
        if (reason) return reason
    }
    if (player.inventory['gold-coin'] < price) return 'Insufficient gold'
}

export function canUseItem(run: Run, item: ItemName) {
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
        run.chests++
        player.inventory.key--
        ground.set(here, { item: chest.relic, count: 1 })
        run.chest = undefined
        events.push({ type: 'unlock' })
    }
    const stack = ground.get(here)
    if (!stack) return
    const { item, count } = stack
    const reason = cannotCarry(player, item)
    if (reason) {
        if (events.length) events.push({ type: 'left', item, reason })
        return
    }
    player.inventory[item] += count
    ground.delete(here)
    events.push({ type: 'pickup', item, count })
}

function use(run: Run, item: ItemName, events: GameEvent[]) {
    const { player } = run
    if (isGear(item)) {
        const remove = equipped(player).includes(item)
        if (swapGear(player, item)) events.push({ type: remove ? 'remove' : 'equip', item })
        return
    }
    if (!canUseItem(run, item)) return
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
    if (!canUseItem(run, 'stone')) return
    const step = directions[direction]
    const tile = { ...player.position }
    for (let i = 0; i < items.stone.range; i++) {
        if (getValueAt(cave.layer, tile.x + step.x, tile.y + step.y) !== CAVE) break
        tile.x += step.x
        tile.y += step.y
        const hit = monsters.find(monster => sameTile(monster.position, tile))
        if (hit) {
            player.inventory.stone--
            return hitMonster(run, hit, items.stone.damage, events)
        }
    }
    if (sameTile(tile, player.position)) return
    const { distances } = walk(cave.layer, tile, { radius: items.stone.noise })
    let nearest = items.stone.noise + 1
    let target
    for (const monster of monsters) {
        const steps = distances[indexOf(monster.position)]
        if (monster.kind !== 'golem' && steps > 0 && steps < nearest) {
            nearest = steps
            target = monster
        }
    }
    if (target) {
        target.warning.length = 0
        target.lastSeen = tile
        target.distracted = items.stone.turns
    }
    player.inventory.stone--
    events.push({ type: 'throw', target: target?.kind })
}

function act(run: Run, action: Action, events: GameEvent[]) {
    const { player, cave, merchant, ground } = run
    if (action === 'lantern') {
        player.lantern = !player.lantern
        return events.push({ type: 'lantern' })
    }
    if (action === 'wait') return events.push({ type: 'wait' })
    if (action === 'eat') return use(run, 'apple', events)
    if (action === 'take') return collect(run, events)
    if (typeof action === 'object') {
        if (action.type === 'throw') return throwStone(run, action.direction, events)
        if (action.type === 'use') return use(run, action.item, events)
        if (action.type === 'drop') {
            const { item } = action
            if (!canDrop(run, item)) return
            player.inventory[item]--
            ground.set(indexOf(player.position), { item, count: 1 })
            events.push({ type: 'drop', item })
        } else if (action.type === 'sell') {
            const { item } = action
            if (!merchant || cannotSell(run, item)) return
            player.inventory[item]--
            player.inventory['gold-coin'] += salePrice(item)
            merchant.stock.push(item)
            events.push({ type: 'sell', item })
        } else if (merchant && !cannotBuy(run, action.item)) {
            const { item } = action
            player.inventory['gold-coin'] -= offers[item].price
            if (item === 'backpack') player.packSize = offers.backpack.capacity
            else if (item === 'ember') {
                const gain = emberHealth(player)
                player.maxHealth += gain
                player.health += gain
            } else player.inventory[item]++
            merchant.stock.splice(merchant.stock.indexOf(item), 1)
            events.push({ type: 'buy', item })
        }
        return
    }

    const direction = directions[action]
    const tile = { x: player.position.x + direction.x, y: player.position.y + direction.y }
    if (getValueAt(cave.layer, tile.x, tile.y) !== CAVE) return
    if (strike(run, direction, events)) return
    if (sameTile(tile, cave.end) && stairsSealed(run)) return
    if (player.webbed) return events.push({ type: 'struggle' })
    player.position = tile
    events.push({ type: 'step' })
    collect(run, events)
}

export function takeTurn(run: Run, action: Action): GameEvent[] {
    const { player } = run
    if (!player.health || run.escaped) return []
    const events: GameEvent[] = []
    act(run, action, events)
    if (!events.length) return []
    run.turn++
    const first = events[0]
    if (player.oil && player.lantern && !(first.type === 'use' && first.item === 'oil')) player.oil--
    player.webbed = first.type === 'step' && run.webs.delete(indexOf(player.position))
    if (player.webbed) events.push({ type: 'web' })

    resolveCombat(run, events)
    if (player.health && sameTile(player.position, run.cave.end)) {
        if (run.floor === lastFloor) {
            run.escaped = true
            events.push({ type: 'victory' })
            return events
        }
        events[0] = { type: 'ascend' }
        Object.assign(run, createFloor(run.seed, run.floor + 1, run.openingThreat))
        player.position = { ...run.cave.start }
    }
    return events
}
