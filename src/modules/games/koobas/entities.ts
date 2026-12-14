import { type Layer, getValueAt } from './layers'
import { CAVE } from './enums'
import { itemNames, type ItemName, type Weapon, type Armour, type Relic, type Shortcuts } from './items'

export type Inventory = Record<ItemName, number>
export type Position = { x: number, y: number }

function emptyInventory() {
    return Object.fromEntries(itemNames.map(key => [key, 0])) as Inventory
}

type StartingKit = {
    name: string, health: number, visibility: number, weapon?: Weapon, supplies: Partial<Inventory>
}

export const characters: Record<'wanderer' | 'scout' | 'miner', StartingKit> = {
    wanderer: { name: 'Wanderer', health: 10, visibility: 8, supplies: {} },
    scout: { name: 'Scout', health: 8, visibility: 8, weapon: 'dagger', supplies: { stone: 2 } },
    miner: { name: 'Miner', health: 10, visibility: 6, weapon: 'hammer', supplies: { oil: 1 } },
}
export type Character = keyof typeof characters
export const characterIds = Object.keys(characters) as Character[]

export function createPlayer(character: Character = 'wanderer') {
    const { health, weapon, visibility, supplies } = characters[character]
    return {
        position: { x: 0, y: 0 },
        health,
        maxHealth: health,
        damage: 1,
        weapon,
        armour: undefined as Armour | undefined,
        relics: [] as Relic[],
        armourHits: 0,
        fangKills: 0,
        oil: 0,
        lantern: true,
        visibility,
        packSize: 7,
        inventory: Object.assign(emptyInventory(), supplies),
        shortcuts: {} as Shortcuts,
        poison: 0,
        webbed: false,
    }
}
export type Player = ReturnType<typeof createPlayer>

export const species = {
    beast: { damage: 1, name: 'Cave beast', glyph: 'Ψ', health: 3, visibility: 7 },
    rat: { damage: 1, name: 'Rat', glyph: 'r', health: 1, visibility: 6 },
    bat: { damage: 1, name: 'Bat', glyph: 'b', health: 2, visibility: 8 },
    spider: { damage: 1, name: 'Spider', glyph: 's', health: 2, visibility: 6 },
    goblin: { damage: 1, name: 'Goblin', glyph: 'g', health: 2, visibility: 7 },
    wolf: { damage: 2, name: 'Root wolf', glyph: 'w', health: 3, visibility: 8 },
    seer: { damage: 3, name: 'Glass seer', glyph: 'e', health: 3, visibility: 7 },
    knight: { damage: 3, name: 'Ash knight', glyph: 'K', health: 5, visibility: 7 },
    wraith: { damage: 3, name: 'Sun wraith', glyph: 'W', health: 4, visibility: 8 },
    golem: { damage: 3, name: 'Golem', glyph: 'G', health: 20, visibility: 10 },
}
export type Kind = keyof typeof species

export function createMonster(random: () => number, kind: Kind) {
    const { health, visibility, damage } = species[kind]
    const inventory = { 'gold-coin': 0, apple: 0 }
    inventory['gold-coin'] = 1 + Math.floor(random() * 4)
    const appleChance = kind === 'rat' ? 0.1 : damage > 1 ? 0.15 : 0.35
    inventory.apple = random() < appleChance ? 1 : 0
    return {
        kind, health, maxHealth: health, visibility, inventory, damage,
        warning: [] as number[],
        position: { x: 0, y: 0 },
        lastSeen: undefined as Position | undefined,
        fleeing: 0,
        recovering: false,
        hasStolen: false,
        webCooldown: 0,
        distracted: 0,
        stunned: false,
    }
}
export type Monster = ReturnType<typeof createMonster>
export type Entity = Player | Monster

export function sameTile(a: Position, b: Position) {
    return a.x === b.x && a.y === b.y
}

export function distance(a: Position, b: Position) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

export function canEntitySeeTarget(entity: Entity, target: Entity, layer: Layer, range = entity.visibility) {
    const dx = target.position.x - entity.position.x
    const dy = target.position.y - entity.position.y
    if (dx * dx + dy * dy > range ** 2) return false

    // Trace between tile centres, in the same coordinate system as the lantern.
    const steps = 10 * Math.max(Math.abs(dx), Math.abs(dy))
    for (let i = 1; i < steps; i++) {
        const x = Math.floor(entity.position.x + 0.5 + dx * i / steps)
        const y = Math.floor(entity.position.y + 0.5 + dy * i / steps)
        if (getValueAt(layer, x, y) !== CAVE) return false
    }
    return true
}

export function seesPlayer(monster: Monster, player: Player, layer: Layer) {
    const nightVision = monster.kind === 'bat' || monster.kind === 'wraith'
    const range = player.lantern || nightVision ? monster.visibility : Math.min(2, monster.visibility)
    return canEntitySeeTarget(monster, player, layer, range)
}
