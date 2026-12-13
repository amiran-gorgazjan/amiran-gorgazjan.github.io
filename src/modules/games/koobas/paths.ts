import { CAVE, WIDTH } from './enums'
import { type Position, sameTile } from './entities'
import { getValueAt, type Layer } from './layers'

export const directions = {
    left: { x: -1, y: 0 },
    right: { x: 1, y: 0 },
    up: { x: 0, y: -1 },
    down: { x: 0, y: 1 },
}
export const steps = Object.values(directions)

export function indexOf({ x, y }: Position) {
    return y * WIDTH + x
}

type WalkOptions = { blocked?: Set<number>, stop?: Position, radius?: number }

// A breadth-first walk from the destination also gives each pursuer a shortest route.
export function walk(layer: Layer, start: Position, { blocked, stop, radius = Infinity }: WalkOptions = {}) {
    const queue = [start]
    const distances = new Int16Array(layer.length).fill(-1)
    distances[indexOf(start)] = 0
    for (const tile of queue) {
        if (stop && sameTile(tile, stop)) break
        if (distances[indexOf(tile)] >= radius) continue
        for (const step of steps) {
            const x = tile.x + step.x
            const y = tile.y + step.y
            const index = y * WIDTH + x
            if (getValueAt(layer, x, y) !== CAVE || distances[index] !== -1 || blocked?.has(index)) continue
            distances[index] = distances[indexOf(tile)] + 1
            queue.push({ x, y })
        }
    }
    const end = queue[queue.length - 1]
    return { end, distances }
}
