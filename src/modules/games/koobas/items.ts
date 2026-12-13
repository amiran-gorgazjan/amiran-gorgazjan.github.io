import type { Player } from './entities'

export const packSize = 6
export const relicSlots = 3

export const items = {
    apple: { glyph: 'ტ', name: 'Apple', kind: 'supply', heal: 3, price: 3 },
    'health-potion': { glyph: '!', name: 'Health potion', kind: 'supply', heal: 5, price: 5 },
    antidote: { glyph: '!', name: 'Antidote', kind: 'supply', effect: 'Cure poison', price: 2 },
    oil: { glyph: '¡', name: 'Lantern oil', kind: 'supply', sight: 4, turns: 30, price: 3 },
    stone: { glyph: '•', name: 'Stone', kind: 'supply', effect: 'Throw · distraction', range: 5, noise: 6, turns: 3, price: 1 },
    key: { glyph: '¬', name: 'Key', kind: 'supply', effect: 'Locked chest', price: 4 },

    dagger: { glyph: '/', name: 'Dagger', kind: 'weapon', damage: 1, bonus: 2, price: 6 },
    sword: { glyph: '/', name: 'Sword', kind: 'weapon', damage: 2, price: 10 },
    spear: { glyph: '/', name: 'Spear', kind: 'weapon', damage: 1, reach: 2, price: 7 },
    hammer: { glyph: '/', name: 'Hammer', kind: 'weapon', damage: 1, effect: 'Knockback', price: 8 },
    leather: { glyph: ']', name: 'Leather armour', kind: 'armour', blockEvery: 3, sight: 0, price: 7 },
    heavy: { glyph: ']', name: 'Heavy armour', kind: 'armour', blockEvery: 2, sight: -2, price: 9 },

    fang: { glyph: '♦', name: 'Vampire Fang', kind: 'relic', kills: 3, heal: 1, price: 12 },
    crown: { glyph: '♦', name: 'Thorn Crown', kind: 'relic', reflect: 1, price: 14 },
    heart: { glyph: '♦', name: 'Glass Heart', kind: 'relic', factor: 2, price: 12 },
} as const

export type ItemName = keyof typeof items
type OfKind<K extends string> = { [I in ItemName]: typeof items[I]['kind'] extends K ? I : never }[ItemName]
export type Weapon = OfKind<'weapon'>
export type Armour = OfKind<'armour'>
export type Relic = OfKind<'relic'>
export const itemNames = Object.keys(items) as ItemName[]

export function pack(player: Player) {
    return itemNames.filter(id => player.inventory[id] > 0)
}

export function equipped(player: Player): ItemName[] {
    const worn: ItemName[] = []
    if (player.weapon) worn.push(player.weapon)
    if (player.armour) worn.push(player.armour)
    return worn.concat(player.relics)
}

export function cannotCarry(player: Player, id: ItemName) {
    if (items[id].kind !== 'supply' && (player.inventory[id] || equipped(player).includes(id))) return 'Already owned'
    if (!player.inventory[id] && pack(player).length >= packSize) return 'Pack full'
}

export function sight(player: Player) {
    return player.visibility + (player.armour ? items[player.armour].sight : 0) + (player.oil ? items.oil.sight : 0)
}

export function swapGear(player: Player, id: ItemName) {
    const remove = equipped(player).includes(id)
    if (remove ? pack(player).length >= packSize : !player.inventory[id]) return false

    const kind = items[id].kind
    if (kind === 'supply') return false
    if (kind === 'relic') {
        if (remove) player.relics.splice(player.relics.indexOf(id as Relic), 1)
        else if (player.relics.length < relicSlots) player.relics.push(id as Relic)
        else return false
        if (id === 'heart') {
            player.maxHealth = remove ? player.maxHealth * items.heart.factor : Math.floor(player.maxHealth / items.heart.factor)
            player.health = Math.min(player.health, player.maxHealth)
        }
    } else {
        const old = player[kind]
        if (old && !remove) player.inventory[old]++
        if (kind === 'weapon') player.weapon = remove ? undefined : id as Weapon
        else player.armour = remove ? undefined : id as Armour
    }
    player.inventory[id] += remove ? 1 : -1
    return true
}

export function effect(id: ItemName): string {
    const item = items[id]
    if (item.kind === 'weapon') {
        const extra = 'bonus' in item ? ` · +${item.bonus} unaware`
            : 'reach' in item ? ` · Reach ${item.reach}`
            : 'effect' in item ? ` · ${item.effect}` : ''
        return `ATK ${item.damage}${extra}`
    }
    if (item.kind === 'armour') return `Block 1 in ${item.blockEvery}` + (item.sight ? ` · Sight ${item.sight}` : '')
    if ('effect' in item) return item.effect
    if ('sight' in item) return `Sight +${item.sight} · ${item.turns} turns`
    if ('kills' in item) return `HP +${item.heal} / ${item.kills} kills`
    if ('reflect' in item) return `Reflect ${item.reflect} damage`
    if ('factor' in item) return `ATK ×${item.factor} · Max HP ÷${item.factor}`
    return `HP +${item.heal}`
}
