import { WIDTH } from './enums'
import { distance, type Monster } from './entities'
import type { ItemName, Offer, Relic, Weapon, Armour } from './items'
import { indexOf, walk } from './paths'
import { biomeIndex, biomes, endsBiome } from './progression'
import type { Cave } from './procedural'

const weapons: Weapon[] = ['dagger', 'sword', 'spear', 'hammer']
const armour: Armour[] = ['leather', 'heavy']
const relics: Relic[] = ['fang', 'crown', 'heart']

export type Merchant = { tile: number, stock: Offer[] }
export type Chest = { tile: number, relic: Relic }

export function shop(tile: number, random: () => number): Merchant {
    const pick = <T>(options: T[]) => options[Math.floor(random() * options.length)]
    return { tile, stock: ['health-potion', 'antidote', 'oil', pick(weapons), pick(armour), pick(relics), 'ember', 'backpack'] }
}

export function relicChest(tile: number, seed: number, floor: number): Chest {
    return { tile, relic: relics[(seed + floor) % relics.length] }
}

export function placeLoot(cave: Cave, monsters: Monster[], floor: number, seed: number, random: () => number, treasure?: number) {
    const fromStart = walk(cave.layer, cave.start).distances
    const fromEnd = walk(cave.layer, cave.end).distances
    const length = fromStart[indexOf(cave.end)]
    const occupied = new Set(monsters.map(m => indexOf(m.position)))
    const free: number[] = []
    fromStart.forEach((steps, tile) => {
        if (steps > 0 && fromEnd[tile] > 0 && tile !== treasure && !occupied.has(tile)) free.push(tile)
    })

    const pick = <T>(options: T[]) => options[Math.floor(random() * options.length)]
    const onRoute = (tile: number) => fromStart[tile] + fromEnd[tile] === length
    function reserve(prefer: (tile: number) => boolean) {
        const candidates = free.filter(prefer)
        const tile = pick(candidates.length ? candidates : free)
        free.splice(free.indexOf(tile), 1)
        return tile
    }

    const ground = new Map<number, { item: ItemName, count: number }>()
    function place(tile: number, item: ItemName) {
        ground.set(tile, { item, count: 1 })
    }
    let merchant: Merchant | undefined
    let chest: Chest | undefined
    if (endsBiome(floor)) {
        const tile = reserve(t => onRoute(t) && fromStart[t] >= 5 && fromStart[t] <= 9)
        merchant = shop(tile, random)
    }
    if (floor >= 3) {
        place(reserve(t => onRoute(t) && fromStart[t] <= length / 3), 'key')
        const tile = treasure ?? reserve(t => !onRoute(t) && fromStart[t] >= length / 2)
        chest = relicChest(tile, seed, floor)
    }

    const weapon = pick(weapons)
    place(reserve(t => fromStart[t] <= 2), floor === 1 ? 'stone' : 'apple')
    place(reserve(t => onRoute(t) && fromStart[t] >= 10 && fromStart[t] <= length / 2), weapon)
    if (floor === 2) {
        place(treasure ?? reserve(t => !onRoute(t) && fromStart[t] <= length / 2), pick(weapons.filter(id => id !== weapon)))
    }
    if (floor >= 2) place(reserve(t => !onRoute(t) && fromStart[t] >= 8), pick(armour))
    const supplies: ItemName[] = ['health-potion', 'apple', 'oil', 'stone']
    if (floor >= 3) supplies.push('antidote')
    place(reserve(t => !onRoute(t) && fromStart[t] >= 10), pick(supplies))
    place(reserve(t => fromStart[t] > length / 2), floor === 1 ? 'apple' : pick(supplies))
    const traps = new Set<number>()
    if (biomeIndex(floor) >= biomes.indexOf('Foundry')) {
        const tiles = free.filter(tile =>
            distance({ x: tile % WIDTH, y: Math.floor(tile / WIDTH) }, cave.start) >= 8)
        while (tiles.length && traps.size < 6) {
            traps.add(tiles.splice(Math.floor(random() * tiles.length), 1)[0])
        }
    }
    return { ground, merchant, chest, traps }
}
