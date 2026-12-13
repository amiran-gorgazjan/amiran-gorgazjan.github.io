import { canEntitySeeTarget } from './entities'
import { END, FOG, HEIGHT, MONSTER, PLAYER, START, TRANSPARENT, WIDTH } from './enums'
import type { GameEvent, Run } from './game'
import { illuminate, renderLayersAsLines, STYLE } from './graphics'
import { caveToWalls } from './graphics-cave-to-walls'
import { createLayer, getValueAt, mergeLayers, setValueAt } from './layers'
import { replaceDeepWallsWithPathTiles } from './procedural-cleanup'
import type { Cave } from './procedural'

function status({ player, floor, turn, seed }: Run, width: number) {
    const hp = `HP ${player.health}/${player.maxHealth}`
    const apples = player.inventory.apple
    const gold = player.inventory['gold-coin']
    const stats = `${hp}  Apples ${apples}  Gold ${gold}`
    const progress = `Floor ${floor}  Turn ${turn}`
    const details = `${progress}  Seed ${seed}`
    const hint = '[h] Help'
    const fits = (line: string) => line.length + 2 + hint.length <= width
    const withHelp = (line: string) => line.padEnd(width - hint.length) + hint
    const full = `${stats}    ${details}`
    if (fits(full)) return [withHelp(full)]
    if (fits(stats)) return [withHelp(stats), details.length <= width ? details : progress]
    if (stats.length <= width && fits(progress)) return [stats, withHelp(progress)]
    const compact = `↑${floor} T${turn}`
    return [
        fits(hp) ? withHelp(hp) : `${hp} [h]`.slice(0, width),
        `${compact}  ${apples}ტ $${gold}`.slice(0, width),
    ]
}

export function logEntry(events: GameEvent[], run: Run) {
    const parts: string[] = []
    let damage = 0
    for (const event of events) {
        switch (event.type) {
            case 'attack': parts.push(`Ψ −${event.damage}`); break
            case 'hit': damage += event.damage; break
            case 'eat': parts.push(`HP +${event.healed}`); break
            case 'kill':
                parts.push('Ψ †', `+${event.gold} gold`)
                if (event.apples) parts.push(`+${event.apples} apple${event.apples === 1 ? '' : 's'}`)
                break
            case 'ascend': parts.push(`↑ Floor ${run.floor}`); break
            case 'death': return `†  Floor ${run.floor}  Turn ${run.turn}`
        }
    }
    if (damage) parts.unshift(`HP −${damage}`)
    return parts.join('  ')
}

function origin(center: number, size: number, limit: number) {
    return Math.max(0, Math.min(center - Math.floor(size / 2), limit - size))
}

export function createView(cave: Cave) {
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
        illuminate(visible, layer, player.position, player.visibility)
        for (let i = 0; i < visible.length; i++) {
            if (visible[i] === TRANSPARENT) memory[i] = TRANSPARENT
        }

        const entities = createLayer()
        setValueAt(entities, x, y, PLAYER)
        for (const monster of monsters) {
            const { x, y } = monster.position
            if (getValueAt(visible, x, y) === FOG) continue
            const alert = canEntitySeeTarget(monster, player, layer)
            setValueAt(entities, x, y, alert ? MONSTER : STYLE('Ψ', '#a44'))
        }

        const width = Math.min(WIDTH, Math.max(1, columns))
        const header = status(run, width).slice(0, Math.max(0, rows - 1))
        const logRows = Math.min(2, Math.max(0, rows - header.length - 1))
        const height = Math.min(HEIGHT, Math.max(1, rows - header.length - logRows))
        const map = renderLayersAsLines([terrain, memory, entities], visible, {
            x: origin(x, width, WIDTH), y: origin(y, height, HEIGHT), width, height,
        })
        const recent = logRows ? log.slice(-logRows) : []
        return [...header, ...map, ...recent.map(line => line.slice(0, width))]
    }
}
