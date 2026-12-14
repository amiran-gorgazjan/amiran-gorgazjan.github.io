import { createMonster, species, type Monster } from './entities'
import { CAVE, MOUNTAIN, WIDTH } from './enums'
import { createLayer } from './layers'
import { placeLoot, relicChest, shop, type Merchant, type Chest } from './loot'
import { indexOf } from './paths'
import { createCaveLayer, addChamber, corridor, openingMonsters, floorRandom, type Cave } from './procedural'
import type { ItemName } from './items'
import { floorsPerBiome, lastFloor, threatBudget } from './progression'
import { populate, totalThreat } from './encounters'

export { lastFloor }

function emptyFloor(floor: number, cave: Cave) {
    return {
        floor, cave, monsters: [] as Monster[],
        webs: new Set<number>(), traps: new Set<number>(),
        ground: new Map<number, { item: ItemName, count: number }>(),
        chest: undefined as Chest | undefined,
        merchant: undefined as Merchant | undefined,
    }
}

function opening(random: () => number) {
    const result = emptyFloor(1, createCaveLayer(random))
    result.monsters = openingMonsters(result.cave, random)
    return result
}

function caves(seed: number, floor: number, random: () => number, budget: number) {
    const minSpawns = Math.ceil(budget / species.beast.health)
    let cave = createCaveLayer(random, minSpawns)
    let room = addChamber(cave, random)
    // Crowded caves occasionally have no space for an isolated chamber.
    for (let retry = 0; !room && retry < 3; retry++) {
        cave = retry === 2 ? corridor() : createCaveLayer(random, minSpawns)
        room = addChamber(cave, random)
    }
    const result = emptyFloor(floor, cave)
    const reserved = new Set<number>()
    if (room) {
        reserved.add(room.treasure)
        const guards = room.guards.slice(0, floor === 2 ? Math.min(2, budget) : 1)
        for (const position of guards) {
            const guard = createMonster(random, floor === 2 || budget < species.beast.health ? 'rat' : 'beast')
            if (floor === 2) guard.inventory['gold-coin'] += 4
            result.monsters.push({ ...guard, position })
        }
    }
    populate(cave, floor, result.monsters, budget, reserved, random)
    return Object.assign(result, placeLoot(cave, result.monsters, floor, seed, random, room?.treasure))
}

// Build the mine and the summit in local coordinates so either approach can be mirrored.
function upperFloor(seed: number, floor: number, random: () => number, budget: number) {
    const layer = createLayer(MOUNTAIN)
    const forward = random() < 0.5 ? 1 : -1
    const across = random() < 0.5 ? 1 : -1
    const origin = forward === 1 ? 8 : WIDTH - 9
    const point = (x: number, y = 0) => ({ x: origin + forward * x, y: 12 + across * y })
    const tile = (x: number, y = 0) => indexOf(point(x, y))
    function room(x: number, y: number, width: number, height: number) {
        for (let dx = 0; dx < width; dx++) {
            for (let dy = 0; dy < height; dy++) layer[tile(x + dx, y + dy)] = CAVE
        }
    }
    const length = 32 + Math.floor(random() * 9)
    const result = emptyFloor(floor, { layer, start: point(0), end: point(length) })
    function place(item: ItemName, x: number, y = 0) {
        result.ground.set(tile(x, y), { item, count: 1 })
    }
    room(-2, -2, 6, 5)
    place('apple', 2)
    if (floor === lastFloor) {
        room(4, -1, 8, 3)
        room(12, -7, length - 14, 15)
        room(length - 2, -1, 4, 3)
        for (const x of [16, length - 7]) {
            for (const y of [-4, 4]) layer[tile(x, y)] = MOUNTAIN
        }
        result.monsters.push({ ...createMonster(random, 'golem'), position: point(Math.floor((length + 10) / 2)) })
        return result
    }

    // One tunnel cuts through spikes and a cache, the other opens into a den.
    const fork = 9 + Math.floor(random() * 4)
    const join = length - 7
    const middle = Math.floor((fork + join) / 2)
    room(4, 0, fork - 3, 1)
    room(fork - 2, -2, 5, 5)
    room(fork, -5, 1, 12)
    room(fork, -5, join - fork, 1)
    room(middle - 2, -8, 5, 4)
    room(fork, 6, join - fork, 1)
    room(middle - 5, 3, 11, 7)
    room(join, -5, 1, 12)
    room(join, 0, length - join + 1, 1)
    room(join - 1, -2, 4, 5)
    room(length - 2, -2, 5, 5)
    result.traps.add(tile(fork + 2, -5))
    result.traps.add(tile(join - 2, -5))
    place('health-potion', middle, -7)
    place('key', 6)
    place('stone', fork)
    place(random() < 0.5 ? 'heavy' : 'leather', middle + 2, 8)
    place(random() < 0.5 ? 'sword' : 'hammer', middle - 2, 4)
    result.chest = relicChest(tile(middle, 9), seed, floor)
    result.merchant = shop(tile(4), random)
    result.monsters.push({ ...createMonster(random, 'spider'), position: point(middle - 3, 6) })
    const reserved = new Set([...result.ground.keys(), ...result.traps, result.chest.tile, result.merchant.tile])
    populate(result.cave, floor, result.monsters, budget, reserved, random)
    return result
}

export function createFloor(seed: number, floor: number, openingThreat?: number) {
    const random = floorRandom(seed, floor)
    if (floor === 1) {
        const first = opening(random)
        return Object.assign(first, placeLoot(first.cave, first.monsters, floor, seed, random))
    }
    if (floor === lastFloor) return upperFloor(seed, floor, random, 0)
    const baseline = openingThreat ?? totalThreat(opening(floorRandom(seed, 1)).monsters)
    const budget = threatBudget(baseline, floor)
    return floor === lastFloor - floorsPerBiome
        ? upperFloor(seed, floor, random, budget)
        : caves(seed, floor, random, budget)
}
