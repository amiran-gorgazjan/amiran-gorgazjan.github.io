import { createMonster, type Monster, type Position } from './entities'
import { createLayer, setValueAt, getValueAt, type Layer } from './layers'
import { MOUNTAIN, WIDTH, HEIGHT, CAVE } from './enums'

export type Cave = { layer: Layer, start: Position, end: Position }

export const directions = {
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
}
const steps = Object.values(directions)

// Mulberry32, with an independent stream for each floor.
export function floorRandom(seed: number, floor: number) {
    let state = (seed + Math.imul(floor - 1, 0x9e3779b9)) >>> 0
    return () => {
        state = (state + 0x6d2b79f5) >>> 0
        let t = Math.imul(state ^ (state >>> 15), state | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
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

// Breadth-first order gives the longest shortest walk after wall cleanup.
function farthestTile(layer: Layer, start: Position) {
    const queue = [start]
    const distances = new Int16Array(layer.length).fill(-1)
    distances[start.y * WIDTH + start.x] = 0
    for (let i = 0; i < queue.length; i++) {
        const tile = queue[i]
        for (const step of steps) {
            const x = tile.x + step.x
            const y = tile.y + step.y
            const index = y * WIDTH + x
            if (getValueAt(layer, x, y) !== CAVE || distances[index] !== -1) continue
            distances[index] = distances[tile.y * WIDTH + tile.x] + 1
            queue.push({ x, y })
        }
    }
    const end = queue[queue.length - 1]
    return { end, distance: distances[end.y * WIDTH + end.x] }
}

export function createCaveLayer(random: () => number): Cave {
    for (let attempt = 0; attempt < 4; attempt++) {
        const { layer, start } = carve(random)
        const { end, distance } = farthestTile(layer, start)
        if (distance >= 30) return { layer, start, end }
    }

    // A guaranteed corridor even for a degenerate random stream.
    const layer = createLayer(MOUNTAIN)
    const y = Math.floor(HEIGHT / 2)
    for (let x = 1; x < WIDTH - 1; x++) {
        for (let row = y - 1; row <= y + 1; row++) setValueAt(layer, x, row, CAVE)
    }
    return { layer, start: { x: 1, y }, end: { x: WIDTH - 2, y: y + 1 } }
}

function distance(a: Position, b: Position) {
    return Math.abs(a.x - b.x) + Math.abs(a.y - b.y)
}

export function createMonsters(cave: Cave, floor: number, random: () => number) {
    const candidates: Position[] = []
    cave.layer.forEach((value, index) => {
        if (value !== CAVE) return
        const tile = { x: index % WIDTH, y: Math.floor(index / WIDTH) }
        if (distance(tile, cave.start) >= 10 && distance(tile, cave.end) > 0) candidates.push(tile)
    })

    const monsters: Monster[] = []
    const target = Math.max(1, Math.round(candidates.length / 55)) + Math.min(3, Math.floor((floor - 1) / 3))
    while (candidates.length && monsters.length < target) {
        const index = Math.floor(random() * candidates.length)
        const tile = candidates[index]
        candidates[index] = candidates[candidates.length - 1]
        candidates.pop()
        if (monsters.some(m => distance(m.position, tile) < 5)) continue
        const monster = createMonster(random)
        monster.position = tile
        monsters.push(monster)
    }
    return monsters
}
