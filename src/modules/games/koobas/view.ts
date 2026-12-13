import { canEntitySeeTarget, species, type Kind } from './entities'
import { END, FOG, HEIGHT, PLAYER, SHOP, START, TRANSPARENT, WIDTH } from './enums'
import type { GameEvent, Run } from './game'
import { illuminate, renderLayersAsLines, STYLE } from './graphics'
import { caveToWalls } from './graphics-cave-to-walls'
import { items, sight } from './items'
import { createLayer, getValueAt, mergeLayers, setValueAt } from './layers'
import { replaceDeepWallsWithPathTiles } from './procedural-cleanup'
import type { Cave } from './procedural'

function status({ player, floor, turn }: Run, width: number) {
    const health = `HP ${player.health}/${player.maxHealth}`
    const effects = [player.poison && `Poison ${player.poison}`, player.webbed && 'Web', player.oil && `Light ${player.oil}`].filter(Boolean).join('  ')
    const hp = effects ? `${health}  ${effects}` : health
    const apples = player.inventory.apple
    const gold = player.inventory['gold-coin']
    const stats = `${hp}  Apples ${apples}  Gold ${gold}`
    const progress = `Floor ${floor}  Turn ${turn}`
    const hint = width >= 65 ? '[i] Pack  [h] Help' : '[h] Help'
    const fits = (line: string) => line.length + 2 + hint.length <= width
    const withHelp = (line: string) => line.padEnd(width - hint.length) + hint
    const full = `${stats}    ${progress}`
    if (fits(full)) return [withHelp(full)]
    if (fits(stats)) return [withHelp(stats), progress]
    if (stats.length <= width && fits(progress)) return [stats, withHelp(progress)]
    const compact = `↑${floor} T${turn}`
    return [
        fits(health) ? withHelp(health) : `${health} [h]`.slice(0, width),
        [effects, compact, `${apples}ტ $${gold}`].filter(Boolean).join('  ').slice(0, width),
    ]
}

function creatureLabel(kind: Kind) {
    const { glyph, name } = species[kind]
    return `${glyph} ${name}`
}

export function logEntry(events: GameEvent[], run: Run) {
    const hits = new Map<Kind | 'poison', number>()
    for (const event of events) {
        if (event.type === 'hit') hits.set(event.source, (hits.get(event.source) ?? 0) + event.damage)
    }

    const parts: string[] = []
    for (const [source, damage] of hits) {
        const label = source === 'poison' ? 'Poison' : creatureLabel(source)
        parts.push(`${label}: HP −${damage}`)
    }
    for (const event of events) {
        switch (event.type) {
            case 'attack': {
                const label = hits.has(event.target) ? species[event.target].glyph : creatureLabel(event.target)
                parts.push(`${label} −${event.damage}`)
                break
            }
            case 'poison': parts.push('Poison'); break
            case 'web': parts.push('Web'); break
            case 'struggle': parts.push('Web torn'); break
            case 'steal': parts.push(`${creatureLabel('goblin')}: −${event.gold} gold`); break
            case 'block': parts.push(`${creatureLabel(event.source)}: Block`); break
            case 'reflect': parts.push(`${creatureLabel(event.source)} −${items.crown.reflect} ♦`); break
            case 'throw': parts.push(event.target ? `${creatureLabel(event.target)}: Distracted` : 'Stone'); break
            case 'pickup': parts.push(`+ ${items[event.item].name}`); break
            case 'left': parts.push(`${items[event.item].name} · ${event.reason}`); break
            case 'drop': parts.push(`− ${items[event.item].name}`); break
            case 'equip': parts.push(`Equipped · ${items[event.item].name}`); break
            case 'remove': parts.push(`Removed · ${items[event.item].name}`); break
            case 'buy': parts.push(`+ ${items[event.item].name}  −${items[event.item].price} gold`); break
            case 'use': parts.push(items[event.item].name); break
            case 'locked': parts.push('Locked chest'); break
            case 'unlock': parts.push('− Key'); break
            case 'fang': parts.push(`♦ HP +${event.healed}`); break
            case 'drink':
            case 'eat': parts.push(`HP +${event.healed}`); break
            case 'kill':
                parts.push(`${creatureLabel(event.target)} †`, `+${event.gold} gold`)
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

function origin(center: number, size: number, limit: number) {
    return Math.max(0, Math.min(center - Math.floor(size / 2), limit - size))
}

export function createView(cave: Cave, encountered = new Set<Kind>()) {
    const { layer, start, end } = cave
    const walls = caveToWalls(replaceDeepWallsWithPathTiles(layer, start.x, start.y))
    const terrain = mergeLayers([layer, walls])
    setValueAt(terrain, start.x, start.y, START)
    setValueAt(terrain, end.x, end.y, END)
    const memory = createLayer(FOG)

    return (run: Run, log: string[], columns: number, rows: number) => {
        const { player, monsters } = run
        const { x, y } = player.position
        const visible = createLayer(FOG)
        illuminate(visible, layer, player.position, sight(player))
        for (let i = 0; i < visible.length; i++) {
            if (visible[i] === TRANSPARENT) memory[i] = TRANSPARENT
        }

        const width = Math.min(WIDTH, Math.max(1, columns))
        const header = status(run, width).slice(0, Math.max(0, rows - 1))
        const logRows = Math.min(2, Math.max(0, rows - header.length - 1))
        const height = Math.min(HEIGHT, Math.max(1, rows - header.length - logRows))
        const left = origin(x, width, WIDTH)
        const top = origin(y, height, HEIGHT)
        const finds = createLayer()
        for (const [tile, id] of run.ground) {
            const item = items[id]
            const color = item.kind === 'relic' ? '#e9f' : item.kind === 'supply' ? '#9e9' : '#9df'
            finds[tile] = STYLE(item.glyph, color)
        }
        if (run.merchant) finds[run.merchant.tile] = SHOP
        if (run.chest) finds[run.chest.tile] = STYLE('▣', '#fc6')
        const entities = createLayer()
        for (const index of run.webs) {
            if (visible[index] !== FOG) entities[index] = STYLE('#', '#bdadcc')
        }
        setValueAt(entities, x, y, PLAYER)
        for (const monster of monsters) {
            const { x, y } = monster.position
            if (x < left || x >= left + width || y < top || y >= top + height) continue
            if (getValueAt(visible, x, y) === FOG) continue
            encountered.add(monster.kind)
            const alert = monster.lastSeen || canEntitySeeTarget(monster, player, layer)
            setValueAt(entities, x, y, STYLE(species[monster.kind].glyph, monster.distracted ? '#ca9' : alert ? '#f65' : '#b66'))
        }

        const map = renderLayersAsLines([terrain, finds, memory, entities], visible, {
            x: left, y: top, width, height,
        })
        const recent = logRows ? log.slice(-logRows) : []
        const last = recent.at(-1)
        if (last && logRows === 2 && last.length > width) {
            const split = last.lastIndexOf(' ', width)
            if (split > 0) recent.splice(0, recent.length, last.slice(0, split), last.slice(split + 1).trimStart())
        }
        return [...header, ...map, ...recent.map(line => line.slice(0, width))]
    }
}
