import { canEntitySeeTarget, createPlayer, sameTile, stepTowards } from './entities'
import { CAVE } from './enums'
import { items, isItemName } from './items'
import { getValueAt } from './layers'
import { createCaveLayer, createMonsters, directions, floorRandom } from './procedural'

export type Action = keyof typeof directions | 'eat' | 'wait'
export type GameEvent =
    | { type: 'step' | 'wait' | 'ascend' | 'death' }
    | { type: 'attack' | 'hit', damage: number }
    | { type: 'eat', healed: number }
    | { type: 'kill', gold: number, apples: number }

function createFloor(seed: number, floor: number) {
    const random = floorRandom(seed, floor)
    const cave = createCaveLayer(random)
    return { floor, cave, monsters: createMonsters(cave, floor, random) }
}

export function createRun(seed: number) {
    const first = createFloor(seed, 1)
    const player = createPlayer()
    player.position = { ...first.cave.start }
    return { seed, turn: 0, player, ...first }
}
export type Run = ReturnType<typeof createRun>

function act(run: Run, action: Action): GameEvent | undefined {
    const { player, cave, monsters } = run
    if (action === 'wait') return { type: 'wait' }
    if (action === 'eat') {
        if (!player.inventory.apple || player.health === player.maxHealth) return
        const healed = Math.min(items.apple.onUse!.hp, player.maxHealth - player.health)
        player.inventory.apple--
        player.health += healed
        return { type: 'eat', healed }
    }

    const direction = directions[action]
    const tile = { x: player.position.x + direction.x, y: player.position.y + direction.y }
    if (getValueAt(cave.layer, tile.x, tile.y) !== CAVE) return
    const target = monsters.find(m => sameTile(m.position, tile))
    if (target) {
        target.health = Math.max(0, target.health - player.damage)
        if (target.health) return { type: 'attack', damage: player.damage }

        monsters.splice(monsters.indexOf(target), 1)
        for (const [key, amount] of Object.entries(target.inventory)) {
            if (isItemName(key)) player.inventory[key] += amount
        }
        return { type: 'kill', gold: target.inventory['gold-coin'], apples: target.inventory.apple }
    }

    if (sameTile(tile, cave.end)) {
        Object.assign(run, createFloor(run.seed, run.floor + 1))
        player.position = { ...run.cave.start }
        return { type: 'ascend' }
    }

    player.position = tile
    return { type: 'step' }
}

export function takeTurn(run: Run, action: Action): GameEvent[] {
    const { player, monsters, cave } = run
    if (!player.health) return []
    const event = act(run, action)
    if (!event) return []
    run.turn++
    const events = [event]
    if (event.type === 'ascend') return events

    for (const monster of monsters) {
        if (!canEntitySeeTarget(monster, player, cave.layer)) continue
        const tile = stepTowards(monster.position, player.position)
        if (sameTile(tile, player.position)) {
            const damage = Math.min(monster.damage, player.health)
            player.health -= damage
            events.push({ type: 'hit', damage })
            if (!player.health) {
                events.push({ type: 'death' })
                break
            }
        } else if (getValueAt(cave.layer, tile.x, tile.y) === CAVE &&
            !monsters.some(m => sameTile(m.position, tile))) {
            monster.position = tile
        }
    }
    return events
}
