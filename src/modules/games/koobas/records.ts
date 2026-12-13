import { characters, species, type Character, type Kind } from './entities'
import type { DamageSource, GameEvent, Run } from './game'
import { equipped, itemNames, type ItemName } from './items'

export function dailySeed(date = new Date()) {
    return Number(date.toISOString().slice(0, 10).replaceAll('-', ''))
}

export type Result = {
    seed: number
    daily: boolean
    character: Character
    outcome: DamageSource | 'escaped' | 'quit'
    floor: number
    turn: number
    kills: number
    gold: number
    chests: number
    gear: ItemName[]
    score: number
}

export function resultFor(run: Run, daily: boolean, source?: DamageSource): Result {
    const { seed, character, floor, turn, kills, chests, escaped, player } = run
    return {
        seed, daily, character, floor, turn, kills, chests,
        outcome: escaped ? 'escaped' : source ?? 'quit',
        gold: player.inventory['gold-coin'], gear: equipped(player),
        score: (floor - 1) * 100 + kills * 5 + chests * 25 + (escaped ? 500 : 0),
    }
}

export function unlocked(character: Character, records: Records) {
    switch (character) {
        case 'wanderer': return true
        case 'scout': return records.floor >= 3
        case 'miner': return records.wins > 0
    }
}

type Records = {
    floor: number
    wins: number
    bestiary: Partial<Record<Kind, number>>
    history: Result[]
    scores: Result[]
    daily?: Result
}

const key = 'koobas.records.v1'
const historyLimit = 15
const scoreLimit = 5
type StorageAdapter = Pick<Storage, 'getItem' | 'setItem'>

function count(value: unknown): value is number {
    return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function valid(result: Result) {
    return result && typeof result.character === 'string' && Object.hasOwn(characters, result.character) &&
        ['escaped', 'quit', 'trap', 'poison', ...Object.keys(species)].includes(result.outcome) &&
        typeof result.daily === 'boolean' && Array.isArray(result.gear) && result.gear.every(id => itemNames.includes(id)) &&
        [result.seed, result.floor, result.turn, result.kills, result.gold, result.chests, result.score].every(count)
}

function read(storage: StorageAdapter): Records {
    const data = JSON.parse(storage.getItem(key) ?? '{}')
    const bestiary: Records['bestiary'] = {}
    for (const kind of Object.keys(species) as Kind[]) {
        if (count(data?.bestiary?.[kind])) bestiary[kind] = data.bestiary[kind]
    }
    return {
        floor: count(data?.floor) ? data.floor : 0,
        wins: count(data?.wins) ? data.wins : 0,
        bestiary,
        history: Array.isArray(data?.history) ? data.history.filter(valid).slice(0, historyLimit) : [],
        scores: Array.isArray(data?.scores) ? data.scores.filter(valid).slice(0, scoreLimit) : [],
        daily: valid(data?.daily) ? data.daily : undefined,
    }
}

function rank(a: Result, b: Result) {
    return b.score - a.score || a.turn - b.turn
}

export function createJournal(storage: StorageAdapter) {
    let records: Records
    try {
        records = read(storage)
    } catch {
        records = { floor: 0, wins: 0, bestiary: {}, history: [], scores: [] }
    }

    function save() {
        try {
            storage.setItem(key, JSON.stringify(records))
        } catch {
            // Private browsing or a full store can leave only session records.
        }
    }

    return {
        records,
        observe(encountered: ReadonlySet<Kind>, floor: number, events: GameEvent[]) {
            let changed = floor > records.floor
            records.floor = Math.max(floor, records.floor)
            const { bestiary } = records
            for (const kind of encountered) {
                if (bestiary[kind] === undefined) {
                    bestiary[kind] = 0
                    changed = true
                }
            }
            for (const event of events) {
                if (event.type !== 'kill') continue
                bestiary[event.target] = (bestiary[event.target] ?? 0) + 1
                changed = true
            }
            if (changed) save()
        },
        finish(result: Result) {
            if (!result.turn) return
            records.floor = Math.max(result.floor, records.floor)
            records.history = [result, ...records.history].slice(0, historyLimit)
            if (result.outcome === 'escaped') records.wins++
            if (result.outcome !== 'quit') {
                // Keep retries in history without letting one dungeon fill the leaderboard.
                const previous = records.scores.find(r => r.seed === result.seed && r.character === result.character)
                if (!previous || rank(result, previous) < 0) {
                    const others = records.scores.filter(r => r !== previous)
                    records.scores = [result, ...others].sort(rank).slice(0, scoreLimit)
                }
                const best = records.daily
                if (result.daily && (!best || result.seed > best.seed || (result.seed === best.seed && rank(result, best) < 0))) {
                    records.daily = result
                }
            }
            save()
        },
    }
}

// Access localStorage lazily because even its getter can throw in a sandboxed page.
export const journal = createJournal({
    getItem: key => localStorage.getItem(key),
    setItem: (key, value) => localStorage.setItem(key, value),
})
