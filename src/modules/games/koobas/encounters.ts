import { createMonster, distance, species, type Kind, type Monster, type Position } from './entities'
import { indexOf, steps, walk } from './paths'
import { spawnTiles, type Cave } from './procedural'
import { biomeIndex, biomes } from './progression'

const native = {
    Limestone: undefined, Glowroot: 'wolf', Amethyst: 'seer', Foundry: 'knight', Sunspire: 'wraith',
} satisfies Record<typeof biomes[number], Kind | undefined>

function cost(kind: Kind) {
    return species[kind].health * species[kind].damage
}

export function totalThreat(monsters: Monster[]) {
    return monsters.reduce((total, m) => total + cost(m.kind), 0)
}

// Place the local hunter on a way to the stairs, then distribute the rest
// through the cave. Room guards already count against the same budget.
export function populate(cave: Cave, floor: number, monsters: Monster[], budget: number,
    reserved: Set<number>, random: () => number) {
    const fromStart = walk(cave.layer, cave.start).distances
    const fromEnd = walk(cave.layer, cave.end).distances
    const length = fromStart[indexOf(cave.end)]
    const guards = new Set(monsters.map(m => indexOf(m.position)))
    const candidates = spawnTiles(cave).filter(p => !reserved.has(indexOf(p)) && !guards.has(indexOf(p)))

    const biome = biomeIndex(floor)
    const hunter = native[biomes[biome]]
    const roster: Kind[] = ['beast', 'rat', 'bat']
    if (floor >= 3) roster.push('spider', 'goblin')
    for (const name of biomes.slice(0, biome + 1)) {
        const kind = native[name]
        if (kind) roster.push(kind, kind)
    }
    const pick = <T>(options: T[]) => options[Math.floor(random() * options.length)]
    let remaining = budget - totalThreat(monsters)
    function place(kind: Kind, position: Position) {
        monsters.push({ ...createMonster(random, kind), position })
        candidates.splice(candidates.indexOf(position), 1)
        remaining -= cost(kind)
    }

    let placed = 0
    while (remaining > 0) {
        // A seer needs a free square directly behind its melee escort.
        const escorts = new Map<Position, Position>()
        if (roster.includes('seer') && remaining >= cost('seer') + cost('beast')) {
            const available = new Map(candidates.map(p => [indexOf(p), p]))
            for (const p of candidates) {
                for (const step of steps) {
                    const front = available.get(indexOf({ x: p.x + step.x, y: p.y + step.y }))
                    if (front && fromStart[indexOf(front)] < fromStart[indexOf(p)]) {
                        escorts.set(p, front)
                        break
                    }
                }
            }
        }
        // On cramped maps leave enough space to fill the rest with beasts (3),
        // bats (2) or rats (1), even if every subsequent draw is cheap.
        const minimum = remaining - (candidates.length - 1) * cost('beast')
        const options = roster.filter(kind => kind === 'seer' ? escorts.size > 0
            : cost(kind) <= remaining && cost(kind) >= minimum)
        const kind = placed === 0 && hunter && options.includes(hunter) ? hunter : pick(options)
        let pool = kind === 'seer' ? [...escorts.keys()] : candidates
        for (const gap of [5, 3]) {
            const spaced = pool.filter(p => monsters.every(m => distance(p, m.position) >= gap))
            if (spaced.length) {
                pool = spaced
                break
            }
        }
        if (placed < biome) {
            const route = pool.filter(p => fromStart[indexOf(p)] + fromEnd[indexOf(p)] === length)
            if (route.length) pool = route
        }
        const position = pick(pool)
        if (kind === 'seer') place('beast', escorts.get(position)!)
        place(kind, position)
        placed++
    }
}
