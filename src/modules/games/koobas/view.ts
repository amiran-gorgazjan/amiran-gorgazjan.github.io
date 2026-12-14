import { seesPlayer, species, type Kind } from './entities'
import { FOG, HEIGHT, TRANSPARENT, WIDTH } from './enums'
import { stairsSealed, type DamageSource, type GameEvent, type Run } from './game'
import { camera, createLandscape, illuminate } from './graphics'
import { caveToWalls } from './graphics-cave-to-walls'
import { items, offers, salePrice, shortcutKeys, shortcutNames, sight } from './items'
import { indexOf } from './paths'
import { createLayer } from './layers'
import { replaceDeepWallsWithPathTiles } from './procedural-cleanup'
import { biomes, floorsPerBiome } from './progression'
import { healthState, redEdges } from './health'
import { renderGrid, textCells, type Cell } from './text-grid'
import type { Cave } from './procedural'

function status({ player, floor, turn }: Run, width: number, health: string) {
    const effects = [player.poison && `Poison ${player.poison}`, player.webbed && 'Web', !player.lantern ? 'Dark' : player.oil && `Light ${player.oil}`].filter(Boolean).join('  ')
    const stats = effects ? `${health}  ${effects}` : health
    const progress = `Floor ${floor}  Turn ${turn}`
    const hint = width >= 65 ? '[i] Pack  [h] Help' : '[h] Help'
    const fits = (line: string) => line.length + 2 + hint.length <= width
    const withHelp = (line: string) => line.padEnd(width - hint.length) + hint
    const full = `${stats}    ${progress}`
    if (fits(full)) return [withHelp(full)]
    const compact = `↑${floor} T${turn}`
    if (fits(`${stats}  ${compact}`)) return [withHelp(`${stats}  ${compact}`)]
    if (fits(stats)) return [withHelp(stats), progress]
    if (stats.length <= width && fits(progress)) return [stats, withHelp(progress)]
    return [
        fits(health) ? withHelp(health) : `${health} [h]`.slice(0, width),
        [effects, compact].filter(Boolean).join('  ').slice(0, width),
    ]
}

function shortcutBar({ player }: Run, width: number) {
    const size = Math.floor(width / shortcutKeys.length)
    if (size < 2) return textCells(shortcutKeys.join('').slice(0, width), 'slots')
    return shortcutKeys.flatMap(key => {
        const item = player.shortcuts[key]
        if (!item) return textCells((size >= 6 ? `[${key}] ·` : `${key}·`).padEnd(size), 'slots')
        const name = shortcutNames[item]
        const short = name.slice(0, 2)
        const count = player.inventory[item]
        const labels = [
            `[${key}] ${name} ×${count}`, `[${key}] ${name.slice(0, 3)}×${count}`,
            `[${key}]${short}×${count}`, `[${key}]${short}${count}`, `${key}${short}${count}`, `${key}${short}`,
        ]
        const slot = labels.find(label => label.length < size) ?? key + items[item].glyph
        return textCells(slot.padEnd(size), count ? 'bound' : 'slots')
    })
}

function hud(run: Run, width: number) {
    const { health, maxHealth } = run.player
    const hp = `HP ${health}/${maxHealth}`
    const critical = healthState(run.player) === 'critical'
    const color = critical ? '#f65' : health < 6 ? '#ff0' : '#9e9'
    const bar = width >= 74 ? '  ' + '▰'.repeat(health) + '▱'.repeat(maxHealth - health) : ''
    const lines = status(run, width, hp + bar)
    const hpClass = critical ? 'critical' : 'vital'
    const header = lines.map((line, i) => {
        const meter = i === 0 && line.startsWith(hp + bar) ? hp + bar : ''
        const cells = textCells(meter, hpClass, color)
        for (const part of line.slice(meter.length).split(/(\[[ih]\])/)) {
            cells.push(...textCells(part, part.startsWith('[') ? 'key' : undefined))
        }
        return cells
    })
    header.push(shortcutBar(run, width))
    return header
}

function creatureLabel(kind: Kind) {
    const { glyph, name } = species[kind]
    return `${glyph} ${name}`
}

export function sourceName(source: DamageSource) {
    return source === 'poison' ? 'Poison' : source === 'trap' ? 'Spikes' : species[source].name
}

export function logEntry(events: GameEvent[], run: Run) {
    const hits = new Map<DamageSource, number>()
    for (const event of events) {
        if (event.type === 'hit') hits.set(event.source, (hits.get(event.source) ?? 0) + event.damage)
    }

    const parts: string[] = []
    for (const [source, damage] of hits) {
        const label = source === 'poison' || source === 'trap' ? sourceName(source) : creatureLabel(source)
        parts.push(`${label}: HP −${damage}`)
    }
    for (const event of events) {
        switch (event.type) {
            case 'attack': {
                const label = hits.has(event.target) ? species[event.target].glyph : creatureLabel(event.target)
                parts.push(`${label} −${event.damage}`)
                break
            }
            case 'lantern': parts.push(run.player.lantern ? 'Lantern lit' : 'Lantern out'); break
            case 'noise': parts.push(`Footsteps ${{ up: '↑', down: '↓', left: '←', right: '→' }[event.direction]}`); break
            case 'recoil': parts.push(`${creatureLabel(event.target)}: Recoils`); break
            case 'spikes': parts.push(`^ ${creatureLabel(event.target)} −${event.damage}`); break
            case 'slam': if (!hits.has('golem')) parts.push('G Golem: Slam'); break
            case 'victory': parts.push('↑ Surface'); break
            case 'poison': parts.push('Poison'); break
            case 'web': parts.push('Web'); break
            case 'struggle': parts.push('Web torn'); break
            case 'steal': parts.push(`${creatureLabel('goblin')}: −${event.gold} gold`); break
            case 'block': parts.push(`${creatureLabel(event.source)}: Block`); break
            case 'reflect': parts.push(`${creatureLabel(event.source)} −${items.crown.reflect} ♦`); break
            case 'throw': parts.push(event.target ? `${creatureLabel(event.target)}: Distracted` : 'Stone'); break
            case 'pickup': parts.push(event.item === 'gold-coin' ? `+${event.count} gold` : `+ ${items[event.item].name}`); break
            case 'left': parts.push(`${items[event.item].name} · ${event.reason}`); break
            case 'drop': parts.push(`− ${items[event.item].name}`); break
            case 'equip': parts.push(`Equipped · ${items[event.item].name}`); break
            case 'remove': parts.push(`Removed · ${items[event.item].name}`); break
            case 'sell': parts.push(`− ${items[event.item].name}  +${salePrice(event.item)} gold`); break
            case 'buy': parts.push(`+ ${offers[event.item].name}  −${offers[event.item].price} gold`); break
            case 'use': parts.push(items[event.item].name); break
            case 'locked': parts.push('Locked chest'); break
            case 'unlock': parts.push('− Key'); break
            case 'fang': parts.push(`♦ HP +${event.healed}`); break
            case 'drink':
            case 'eat': parts.push(`HP +${event.healed}`); break
            case 'kill':
                parts.push(`${creatureLabel(event.target)} †`)
                if (event.gold) parts.push(`+${event.gold} gold`)
                if (event.apples) parts.push(`+${event.apples} apple${event.apples === 1 ? '' : 's'}`)
                break
            case 'ascend': parts.push(`↑ Floor ${run.floor}`); break
            case 'death': parts.push(`†  Floor ${run.floor}  Turn ${run.turn}`); break
        }
    }
    return parts.join('  ')
}

export function creatureRows(encountered: ReadonlySet<Kind>): [string, string][] {
    return (Object.keys(species) as Kind[]).map(kind => encountered.has(kind)
        ? [species[kind].glyph, species[kind].name]
        : ['?', 'Unencountered creature'])
}

function rule(width: number, floor: number, top: boolean, boss = '') {
    const progress = biomes.map((_, i) => {
        const filled = Math.max(0, Math.min(floorsPerBiome, floor - i * floorsPerBiome))
        return '◆'.repeat(filled) + '◇'.repeat(floorsPerBiome - filled)
    }).join(' ')
    const center = top ? '╴ ◈ ╶' : boss ? ` ${boss} ` : progress
    const left = Math.floor((width - center.length) / 2) - 1
    const right = width - center.length - left - 2
    return [
        ...textCells((top ? '╭' : '╰') + '─'.repeat(left), 'frieze'),
        ...textCells(center, boss ? 'boss' : 'ornament'),
        ...textCells('─'.repeat(right) + (top ? '╮' : '╯'), 'frieze'),
    ]
}

function logLine(text: string, last: boolean) {
    const tone = !last ? 'past' : /Slam|HP −|Poison|Spikes/.test(text) ? 'danger'
        : text.includes('HP +') ? 'healing' : /gold|^\+/.test(text) ? 'treasure' : 'recent'
    return textCells(text || ' ', tone)
}

export function createView(cave: Cave, encountered = new Set<Kind>()) {
    const { layer, start, end } = cave
    const walls = caveToWalls(replaceDeepWallsWithPathTiles(layer, start.x, start.y))
    const memory = createLayer(FOG)
    const landscape = createLandscape(walls, memory)

    return (run: Run, log: string[], columns: number, rows: number, events: GameEvent[] = []) => {
        const { player, monsters } = run
        const visible = createLayer(FOG)
        illuminate(visible, layer, player.position, sight(player))
        for (let i = 0; i < visible.length; i++) {
            if (visible[i] === TRANSPARENT) memory[i] = TRANSPARENT
        }

        const width = Math.min(WIDTH, Math.max(1, columns))
        const header = hud(run, width).slice(0, Math.max(0, rows - 1))
        const logRows = Math.min(2, Math.max(0, rows - header.length - 1))
        const frame = rows >= 21 && width >= Math.max(28, biomes.length * (floorsPerBiome + 1) + 1)
        const height = Math.min(HEIGHT, Math.max(1, rows - header.length - logRows - (frame ? 2 : 0)))
        const view = camera(player.position, width, height)
        const objects = new Map<number, Cell>()
        objects.set(indexOf(start), { glyph: '↓', color: '#b7c9da' })
        for (const [tile, { item: id }] of run.ground) {
            const item = items[id]
            const color = id === 'gold-coin' || id === 'key' ? '#ffd478' : item.kind === 'relic' ? '#ec9cff'
                : item.kind === 'supply' ? '#8effaa' : item.kind === 'resource' ? '#deeeff' : '#72daff'
            objects.set(tile, { glyph: item.glyph, color, effect: 'loot' })
        }
        objects.set(indexOf(end), { glyph: stairsSealed(run) ? '+' : '↑', color: '#ffde82', effect: 'beacon' })
        for (const tile of run.traps) objects.set(tile, { glyph: '^', color: '#ff8664', effect: 'rim' })
        if (run.merchant) objects.set(run.merchant.tile, { glyph: 'S', color: '#64ffda', effect: 'beacon' })
        if (run.chest) objects.set(run.chest.tile, { glyph: '▣', color: '#ffcc61', effect: 'beacon' })
        for (const index of run.webs) {
            if (visible[index] !== FOG) objects.set(index, { glyph: '#', color: '#e8bdf5' })
        }
        let boss = ''
        let danger = false
        for (const monster of monsters) {
            if (monster.warning.length) {
                for (const tile of monster.warning) {
                    if (visible[tile] !== FOG) objects.set(tile, { glyph: '×', color: '#ff6154', effect: 'warning' })
                }
                if (monster.warning.includes(indexOf(player.position))) {
                    danger = true
                    boss = monster.kind === 'seer' ? '× Shatter' : monster.kind === 'knight' ? '× Sweep' : '× Slam'
                }
            }
        }
        for (const monster of monsters) {
            const { x, y } = monster.position
            if (x < view.x || x >= view.x + view.width || y < view.y || y >= view.y + view.height) continue
            const tile = indexOf(monster.position)
            if (visible[tile] === FOG) continue
            encountered.add(monster.kind)
            const golem = monster.kind === 'golem'
            if (golem) {
                const warning = monster.warning.length ? '× Slam  ' : ''
                boss = `${warning}${creatureLabel(monster.kind)} ${monster.health}/${monster.maxHealth}`
            }
            const alert = monster.lastSeen || seesPlayer(monster, player, layer)
            const color = monster.distracted ? '#c1aa91' : alert ? '#ff615e' : '#ed969a'
            objects.set(tile, { glyph: species[monster.kind].glyph, color, effect: golem ? 'titan' : alert ? 'foe' : '' })
        }

        const color = danger ? '#ff6958' : player.poison ? '#caff66' : player.lantern && player.oil ? '#fff5a9' : '#cde4ff'
        const low = healthState(player) !== 'healthy'
        const glyph = low ? '☹' : '☺'
        objects.set(indexOf(player.position), { glyph, color, effect: danger ? 'hero warning' : 'hero' })
        const map = landscape(run, visible, objects, view, events)
        if (frame) {
            map.unshift(rule(width, run.floor, true))
            map.push(rule(width, run.floor, false, boss))
        }
        const recent = logRows ? (boss && !frame ? [...log, boss] : log).slice(-logRows) : []
        const last = recent.at(-1)
        if (last && logRows === 2 && last.length > width) {
            const split = last.lastIndexOf(' ', width)
            if (split > 0) recent.splice(0, recent.length, last.slice(0, split), last.slice(split + 1).trimStart())
        }
        while (recent.length < logRows) recent.push('')
        const logLines = recent.map((line, i) => logLine(line.slice(0, width), i === logRows - 1 || !recent[1]))
        const warning = low && player.health > 0 && !run.escaped
        return renderGrid([...header, ...map, ...logLines], width, columns, rows, warning ? redEdges : undefined)
    }
}
