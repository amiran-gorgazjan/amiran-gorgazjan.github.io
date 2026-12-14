import type { Player } from './entities'

export const relicSlots = 3

export const items = {
    apple: { glyph: 'ტ', name: 'Apple', kind: 'supply', heal: 3, price: 3 },
    'health-potion': { glyph: '!', name: 'Health potion', kind: 'supply', heal: 5, price: 5 },
    antidote: { glyph: '!', name: 'Antidote', kind: 'supply', effect: 'Cure poison', price: 2 },
    oil: { glyph: '¡', name: 'Lantern oil', kind: 'supply', sight: 4, turns: 100, price: 3 },
    stone: { glyph: '•', name: 'Stone', kind: 'resource', damage: 1, range: 5, noise: 6, turns: 3, price: 1 },
    'gold-coin': { glyph: '$', name: 'Gold', kind: 'resource', effect: 'Currency', price: 1 },
    key: { glyph: '¬', name: 'Key', kind: 'supply', effect: 'Locked chest', price: 4 },

    dagger: { glyph: '/', name: 'Dagger', kind: 'weapon', damage: 1, bonus: 2, price: 6 },
    sword: { glyph: '/', name: 'Sword', kind: 'weapon', damage: 2, price: 10 },
    spear: { glyph: '/', name: 'Spear', kind: 'weapon', damage: 1, reach: 2, price: 7 },
    hammer: { glyph: '/', name: 'Hammer', kind: 'weapon', damage: 1, knockback: 0.5, price: 8 },
    leather: { glyph: ']', name: 'Leather armour', kind: 'armour', blockEvery: 3, sight: 0, price: 7 },
    heavy: { glyph: ']', name: 'Heavy armour', kind: 'armour', blockEvery: 2, sight: -2, price: 9 },

    fang: { glyph: '♦', name: 'Vampire Fang', kind: 'relic', kills: 3, heal: 1, price: 12 },
    crown: { glyph: '♦', name: 'Thorn Crown', kind: 'relic', reflect: 1, price: 14 },
    heart: { glyph: '♦', name: 'Glass Heart', kind: 'relic', factor: 2, price: 12 },
} as const

export type ItemName = keyof typeof items
export function salePrice(item: ItemName) {
    return Math.ceil(items[item].price / 3)
}

export const offers = {
    ...items,
    ember: { glyph: '♥', name: 'Heart ember', kind: 'upgrade', health: 2, price: 25 },
    backpack: { glyph: ']', name: 'Bigger Backpack', kind: 'upgrade', capacity: 12, price: 50 },
} as const
export type Offer = keyof typeof offers
type OfKind<K extends string> = { [I in ItemName]: typeof items[I]['kind'] extends K ? I : never }[ItemName]
export type Weapon = OfKind<'weapon'>
export type Armour = OfKind<'armour'>
export type Relic = OfKind<'relic'>
export const itemNames = Object.keys(items) as ItemName[]

export const shortcutKeys = ['1', '2', '3', '4', '5'] as const
type ShortcutKey = typeof shortcutKeys[number]
export const shortcutNames = {
    apple: 'Apple', 'health-potion': 'Potion', antidote: 'Antidote', oil: 'Oil', stone: 'Stone',
} satisfies Partial<Record<OfKind<'supply' | 'resource'>, string>>
type Consumable = keyof typeof shortcutNames
export type Shortcuts = Partial<Record<ShortcutKey, Consumable>>

export function isShortcutKey(key: string): key is ShortcutKey {
    return shortcutKeys.some(slot => slot === key)
}

function isConsumable(item: ItemName): item is Consumable {
    return item in shortcutNames
}

export function shortcutFor(player: Player, item: ItemName) {
    return shortcutKeys.find(slot => player.shortcuts[slot] === item)
}

export function bindShortcut(player: Player, key: string, item: ItemName) {
    if (!isShortcutKey(key) || !isConsumable(item) || !player.inventory[item]) return false
    const previous = shortcutFor(player, item)
    if (previous) delete player.shortcuts[previous]
    if (previous !== key) player.shortcuts[key] = item
    return true
}

export function emberHealth(player: Player) {
    return offers.ember.health / (player.relics.includes('heart') ? items.heart.factor : 1)
}

export function pack(player: Player) {
    return itemNames.filter(id => player.inventory[id] > 0)
}

export function equipped(player: Player): ItemName[] {
    const worn: ItemName[] = []
    if (player.weapon) worn.push(player.weapon)
    if (player.armour) worn.push(player.armour)
    return worn.concat(player.relics)
}

export function isGear(id: ItemName) {
    const { kind } = items[id]
    return kind === 'weapon' || kind === 'armour' || kind === 'relic'
}

export function cannotCarry(player: Player, id: ItemName, spending = 0) {
    if (isGear(id) && (player.inventory[id] || equipped(player).includes(id))) return 'Already owned'
    const freesSlot = spending > 0 && spending === player.inventory['gold-coin']
    if (!freesSlot && !player.inventory[id] && pack(player).length >= player.packSize) return 'Pack full'
}

export function sight(player: Player) {
    if (!player.lantern) return 3
    return player.visibility + (player.armour ? items[player.armour].sight : 0) + (player.oil ? items.oil.sight : 0)
}

export function swapGear(player: Player, id: ItemName) {
    const remove = equipped(player).includes(id)
    if (remove ? pack(player).length >= player.packSize : !player.inventory[id]) return false

    const kind = items[id].kind
    if (kind === 'supply' || kind === 'resource') return false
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
