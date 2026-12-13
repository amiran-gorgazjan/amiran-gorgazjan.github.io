import { indexOf, steps, walk } from './paths'
import { createMonster, distance, type Kind, type Monster, type Position } from './entities'
import { createLayer, setValueAt, getValueAt, type Layer } from './layers'
import { MOUNTAIN, WIDTH, HEIGHT, CAVE } from './enums'
import { randomAt } from './random'

export type Cave = { layer: Layer, start: Position, end: Position }

export function floorRandom(seed: number, floor: number) {
    const floorSeed = seed + Math.imul(floor - 1, 0x9e3779b9)
    let draw = 0
    return () => randomAt(floorSeed, draw++)
}

function carve(random: () => number) {
    const layer = createLayer(MOUNTAIN)
    const start = {
        x: 1 + Math.floor(random() * (WIDTH - 2)),
        y: 1 + Math.floor(random() * (HEIGHT - 2)),
    }
    let { x, y } = start
    let previous: Position | undefined
    const straightness = 0.2 + random() * 0.6
    setValueAt(layer, x, y, CAVE)

    for (let i = 0; i < 1000; i++) {
        const choices = steps.filter(d =>
            x + d.x > 0 && x + d.x < WIDTH - 1 &&
            y + d.y > 0 && y + d.y < HEIGHT - 1
        )
        const direction: Position = previous && choices.includes(previous) && random() < straightness
            ? previous
            : choices[Math.floor(random() * choices.length)]
        x += direction.x
        y += direction.y
        previous = direction
        setValueAt(layer, x, y, CAVE)
        if (Math.abs(x - start.x) >= WIDTH * 0.8) break
    }

    // Each pass either opens at least one tile or terminates.
    let changed
    do {
        changed = false
        for (let x = 1; x < WIDTH - 1; x++) {
            for (let y = 1; y < HEIGHT - 1; y++) {
                if (getValueAt(layer, x, y) !== MOUNTAIN) continue
                const open = steps.filter(d => getValueAt(layer, x + d.x, y + d.y) === CAVE)
                if (open.length >= 3) {
                    setValueAt(layer, x, y, CAVE)
                    changed = true
                }
            }
        }
    } while (changed)
    return { layer, start }
}

export function createCaveLayer(random: () => number): Cave {
    for (let attempt = 0; attempt < 4; attempt++) {
        const { layer, start } = carve(random)
        const { end, distances } = walk(layer, start)
        if (distances[indexOf(end)] >= 30) return { layer, start, end }
    }

    return corridor()
}

// A guaranteed corridor even for a degenerate random stream.
export function corridor(): Cave {
    const layer = createLayer(MOUNTAIN)
    const y = Math.floor(HEIGHT / 2)
    for (let x = 1; x < WIDTH - 1; x++) {
        for (let row = y - 1; row <= y + 1; row++) setValueAt(layer, x, row, CAVE)
    }
    return { layer, start: { x: 1, y }, end: { x: WIDTH - 2, y: y + 1 } }
}

// Cut a side chamber through a short neck. A solid rim keeps the original route intact.
export function addChamber(cave: Cave, random: () => number) {
    const { layer, start, end } = cave
    const { distances } = walk(layer, start)
    const length = distances[indexOf(end)]
    const mouths: Position[] = []
    distances.forEach((d, tile) => {
        if (d < length / 3 || tile === indexOf(end)) return
        const point = { x: tile % WIDTH, y: Math.floor(tile / WIDTH) }
        if (distance(point, start) >= 12) mouths.push(point)
    })
    const offset = Math.floor(random() * mouths.length)
    for (let i = 0; i < mouths.length; i++) {
        const mouth = mouths[(i + offset) % mouths.length]
        for (const dir of steps) {
            const at = (depth: number, side = 0) => ({
                x: mouth.x + dir.x * depth - dir.y * side,
                y: mouth.y + dir.y * depth + dir.x * side,
            })
            const carve: Position[] = []
            let clear = true
            for (let depth = 1; depth <= 6 && clear; depth++) {
                const span = depth === 1 ? 1 : 3
                for (let side = -span; side <= span; side++) {
                    const p = at(depth, side)
                    if (getValueAt(layer, p.x, p.y) !== MOUNTAIN) {
                        clear = false
                        break
                    }
                    if (depth <= 2 ? !side : depth < 6 && Math.abs(side) < 3) carve.push(p)
                }
            }
            if (!clear || distance(at(3), start) < 11) continue
            for (const { x, y } of carve) setValueAt(layer, x, y, CAVE)
            return { guards: [at(3), at(3, 1)], treasure: indexOf(at(5)) }
        }
    }
}

export function createMonsters(cave: Cave, floor: number, random: () => number) {
    const candidates: Position[] = []
    cave.layer.forEach((value, index) => {
        if (value !== CAVE) return
        const tile = { x: index % WIDTH, y: Math.floor(index / WIDTH) }
        if (distance(tile, cave.start) >= 10 && distance(tile, cave.end) > 0) candidates.push(tile)
    })

    const roster: Kind[] = ['beast', 'rat']
    if (floor >= 2) roster.push('bat')
    if (floor >= 3) roster.push('spider', 'goblin')
    const bag: Kind[] = []
    const monsters: Monster[] = []
    function spawn(kind: Kind, tile: Position) {
        const monster = createMonster(random, kind)
        monster.position = tile
        monsters.push(monster)
    }

    const target = Math.max(1, Math.round(candidates.length / 55)) + Math.min(3, Math.floor((floor - 1) / 3))
    while (candidates.length && monsters.length < target) {
        const index = Math.floor(random() * candidates.length)
        const tile = candidates[index]
        candidates[index] = candidates[candidates.length - 1]
        candidates.pop()
        if (monsters.some(m => distance(m.position, tile) < 5)) continue
        if (!bag.length) bag.push(...roster)
        const [kind] = bag.splice(Math.floor(random() * bag.length), 1)
        spawn(kind, tile)
        if (floor >= 2 && kind === 'rat' && monsters.length < target) {
            const partner = candidates.findIndex(p => distance(p, tile) === 1 &&
                monsters.every(m => m.position === tile || distance(m.position, p) >= 5))
            if (partner !== -1) spawn('rat', candidates.splice(partner, 1)[0])
        }
    }
    return monsters
}
