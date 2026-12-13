import type { Monster } from './entities'
import type { ItemName, Relic, Weapon, Armour } from './items'
import { indexOf, walk } from './paths'
import type { Cave } from './procedural'

const weapons: Weapon[] = ['dagger', 'sword', 'spear', 'hammer']
const armour: Armour[] = ['leather', 'heavy']
const relics: Relic[] = ['fang', 'crown', 'heart']

export type Merchant = { tile: number, stock: ItemName[] }
export type Chest = { tile: number, relic: Relic }

export function placeLoot(cave: Cave, monsters: Monster[], floor: number, seed: number, random: () => number) {
    const fromStart = walk(cave.layer, cave.start).distances
    const fromEnd = walk(cave.layer, cave.end).distances
    const length = fromStart[indexOf(cave.end)]
    const occupied = new Set(monsters.map(m => indexOf(m.position)))
    const free: number[] = []
    fromStart.forEach((steps, tile) => {
        if (steps > 0 && fromEnd[tile] > 0 && !occupied.has(tile)) free.push(tile)
    })

    const pick = <T>(options: T[]) => options[Math.floor(random() * options.length)]
    const onRoute = (tile: number) => fromStart[tile] + fromEnd[tile] === length
    function reserve(prefer: (tile: number) => boolean) {
        const candidates = free.filter(prefer)
        const tile = pick(candidates.length ? candidates : free)
        free.splice(free.indexOf(tile), 1)
        return tile
    }

    const ground = new Map<number, ItemName>()
    let merchant: Merchant | undefined
    let chest: Chest | undefined
    if (floor % 3 === 0) {
        const tile = reserve(t => onRoute(t) && fromStart[t] >= 5 && fromStart[t] <= 9)
        merchant = { tile, stock: ['health-potion', 'antidote', 'oil', pick(weapons), pick(armour), pick(relics)] }
    }
    if (floor >= 3) {
        ground.set(reserve(t => onRoute(t) && fromStart[t] <= length / 3), 'key')
        const tile = reserve(t => !onRoute(t) && fromStart[t] >= length / 2)
        chest = { tile, relic: relics[(seed + floor) % relics.length] }
    }

    const weapon = pick(weapons)
    ground.set(reserve(t => fromStart[t] <= 2), floor === 1 ? 'stone' : 'apple')
    ground.set(reserve(t => onRoute(t) && fromStart[t] >= 10 && fromStart[t] <= length / 2), weapon)
    if (floor === 2) {
        ground.set(reserve(t => !onRoute(t) && fromStart[t] <= length / 2), pick(weapons.filter(id => id !== weapon)))
    }
    if (floor >= 2) ground.set(reserve(t => !onRoute(t) && fromStart[t] >= 8), pick(armour))
    const supplies: ItemName[] = ['health-potion', 'apple', 'oil', 'stone']
    if (floor >= 3) supplies.push('antidote')
    ground.set(reserve(t => !onRoute(t) && fromStart[t] >= 10), pick(supplies))
    ground.set(reserve(t => fromStart[t] > length / 2), floor === 1 ? 'apple' : pick(supplies))
    return { ground, merchant, chest }
}
