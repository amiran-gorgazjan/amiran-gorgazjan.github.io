import { type Layer, getValueAt } from './layers'
import { CAVE } from './enums'
import { items, type ItemName } from './items'

export type Inventory = Record<ItemName, number>
export type Position = { x: number, y: number }

export function createPlayer() {
    return {
        position: { x: 0, y: 0 },
        health: 10,
        maxHealth: 10,
        damage: 1,
        luck: 0.20,
        visibility: 8,
        inventory: Object.fromEntries(Object.keys(items).map(key => [key, 0])) as Inventory,
    }
}
export type Player = ReturnType<typeof createPlayer>

export function createMonster(random: () => number) {
    const monster = createPlayer()
    monster.inventory['gold-coin'] = 1 + Math.floor(random() * 4)
    monster.inventory.apple = Math.floor(random() * 3)
    return { ...monster, health: 3, maxHealth: 3, visibility: 7 }
}
export type Monster = ReturnType<typeof createMonster>
export type Entity = Player | Monster

export function sameTile(a: Position, b: Position) {
    return a.x === b.x && a.y === b.y
}

export function canEntitySeeTarget(entity: Entity, target: Entity, layer: Layer) {
    const dx = target.position.x - entity.position.x
    const dy = target.position.y - entity.position.y
    if (dx * dx + dy * dy > entity.visibility ** 2) return false

    // Trace between tile centres, in the same coordinate system as the lantern.
    const steps = 10 * Math.max(Math.abs(dx), Math.abs(dy))
    for (let i = 1; i < steps; i++) {
        const x = Math.floor(entity.position.x + 0.5 + dx * i / steps)
        const y = Math.floor(entity.position.y + 0.5 + dy * i / steps)
        if (getValueAt(layer, x, y) !== CAVE) return false
    }
    return true
}

export function stepTowards(from: Position, to: Position) {
    const dx = to.x - from.x
    const dy = to.y - from.y
    return Math.abs(dx) > Math.abs(dy)
        ? { x: from.x + Math.sign(dx), y: from.y }
        : { x: from.x, y: from.y + Math.sign(dy) }
}
