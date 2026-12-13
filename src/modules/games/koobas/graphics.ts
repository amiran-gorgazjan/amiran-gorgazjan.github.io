import { WIDTH, HEIGHT, MOUNTAIN, TRANSPARENT, FOG } from './enums'
import { getValueAt, setValueAt, type Layer } from './layers'
import type { Position } from './entities'
import type { GameEvent, Run } from './game'
import { sight } from './items'
import { randomAt } from './random'
import { depths, panorama, type Cell } from './scenery'

export function illuminate(fogLayer: Layer, caveLayer: Layer, position: Position, visibility = 5) {
    for (let angle = 0; angle < 360; angle += 1) {
        const rayDirX = Math.cos(angle * Math.PI / 180);
        const rayDirY = Math.sin(angle * Math.PI / 180);

        let rayX = position.x + 0.5; // Add 0.5 to avoid integer coordinates
        let rayY = position.y + 0.5; // Add 0.5 to avoid integer coordinates

        for (let distance = 0; distance < visibility; distance += 0.1) {
            rayX += rayDirX * 0.1;
            rayY += rayDirY * 0.1;

            const mapX = Math.floor(rayX);
            const mapY = Math.floor(rayY);

            if (
                mapX >= 0 && mapX < WIDTH &&
                mapY >= 0 && mapY < HEIGHT &&
                getValueAt(caveLayer, mapX, mapY) === MOUNTAIN
            ) {
                setValueAt(fogLayer, mapX, mapY, TRANSPARENT);
                break;
            }

            if (
                mapX >= 0 && mapX < WIDTH &&
                mapY >= 0 && mapY < HEIGHT
            ) {
                setValueAt(fogLayer, mapX, mapY, TRANSPARENT);
            }
        }
    }
}

export type Camera = { x: number, y: number, width: number, height: number, stride: number }

// Keep a tile square on wider terminals. All output still occupies one text grid.
export function camera(center: Position, columns: number, height: number): Camera {
    const stride = columns >= 44 ? 2 : 1
    const width = Math.floor(columns / stride)
    return {
        x: center.x - Math.floor(width / 2),
        y: center.y - Math.floor(height / 2),
        width, height, stride,
    }
}

function line(cells: Cell[]) {
    let html = ''
    for (let i = 0; i < cells.length;) {
        const { glyph, color, effect } = cells[i++]
        let text = glyph
        while (i < cells.length && cells[i].color === color && cells[i].effect === effect) {
            text += cells[i++].glyph
        }
        // Keep fallback fonts (particularly symbols) from displacing the next column.
        if (!color) html += text
        else html += `<span class="k-cell ${effect ?? ''}" style="width:${text.length}ch;color:${color}">${text}</span>`
    }
    return html
}

export function openingScene(width: number, height: number) {
    const sky = panorama(width, height)
    return Array.from({ length: height }, (_, y) =>
        line(Array.from({ length: width }, (_, x) => sky[y * width + x] ?? blank)))
}

const blank = { glyph: ' ', color: '' }
const moonlight = ['#e1f4ff', '#a8daff', '#77b9ff', '#518ee1', '#3e69a9', '#274677']
const oil = ['#fffddd', '#fcf2aa', '#f9e482', '#d0af61', '#af8d5a', '#8e7048']
const cold = ['#a7c7ff', '#81a7df', '#5a81bb', '#375880', '#293f6b', '#1d335a']

function impact(events: GameEvent[]) {
    if (events.some(e => e.type === 'ascend' || e.type === 'lantern')) return 'flare'
    if (events.some(e => e.type === 'slam')) return 'quake'
    if (events.some(e => e.type === 'hit')) return 'wound'
    if (events.some(e => e.type === 'eat' || e.type === 'drink' || e.type === 'fang')) return 'heal'
    if (events.some(e => e.type === 'kill' || e.type === 'unlock')) return 'burst'
    if (events.some(e => e.type === 'pickup' || e.type === 'buy')) return 'spark'
    if (events.some(e => e.type === 'attack' || e.type === 'block')) return 'strike'
    return ''
}

// Join horizontal strokes across the spacing between two wall tiles.
const horizontal = '╔╚╦╩╠╬═╞'

export function createLandscape(walls: Layer, memory: Layer) {
    return (run: Run, visible: Layer, objects: Map<number, Cell>, view: Camera, events: GameEvent[]) => {
        const { x, y, width, height, stride } = view
        const { player, floor } = run
        const { ink } = depths[floor - 1]
        const light = !player.lantern ? cold : player.oil ? oil : moonlight
        const radius = sight(player)
        const pulse = run.turn === 0 ? 'flare' : impact(events)
        const reach = pulse === 'flare' ? radius + 1 : pulse === 'quake' ? 7 : 3.5
        const lines: string[] = []
        const known = (x: number, y: number) => getValueAt(memory, x, y) === TRANSPARENT
        for (let row = 0; row < height; row++) {
            const cells: Cell[] = []
            const ty = y + row
            for (let col = 0; col < width; col++) {
                const tx = x + col
                if (!known(tx, ty)) {
                    cells.push(blank)
                    if (stride === 2) cells.push(blank)
                    continue
                }

                const tile = ty * WIDTH + tx
                const dim = visible[tile] === FOG
                const distance = Math.hypot(tx - player.position.x, ty - player.position.y)
                const falloff = distance / radius
                const grain = randomAt(run.seed, tile)
                const wall = walls[tile]
                const object = objects.get(tile)
                // Alternate the class so identical consecutive impacts replay on cached rows.
                const wave = pulse && !dim && distance < reach
                    ? `${pulse} ring-${Math.min(8, Math.floor(distance))} beat-${run.turn % 2}` : ''
                const broad = stride === 2
                const lit = !dim && falloff < .58
                const flame = lit && light === oil ? 'flame ' : ''
                const shade = dim ? '#152137' : lit ? light[Math.floor(falloff * light.length / .58)] :
                    falloff < .84 ? ink[2] : ink[1]
                const adjacent = broad && known(tx + 1, ty)
                if (object) {
                    const effect = [object.effect, broad ? 'wide' : '', object.effect?.includes('warning') ? '' : wave]
                        .filter(Boolean).join(' ')
                    cells.push(dim ? { glyph: object.glyph, color: '#728ca8' } : { ...object, effect })
                } else if (wall !== TRANSPARENT) {
                    const glyph = wall === '▫' ? '▓' : String(wall)
                    const color = dim ? '#486380' : falloff < .36 ? light[1] : falloff < .73 ? ink[4] : ink[3]
                    cells.push({ glyph, color, effect: dim ? '' : 'rim ' + flame + wave })
                } else {
                    const glyph = dim ? '·' : grain < .09 ? '∴' : grain < .2 ? '⠄' : grain < .34 ? '·' : '░'
                    const effect = lit && falloff < .35 ? 'ember ' : ''
                    cells.push({ glyph, color: dim ? '#31455e' : shade, effect: effect + flame + wave })
                }
                if (!broad) continue
                if (adjacent && horizontal.includes(String(wall))) {
                    cells.push({ glyph: '═', color: cells.at(-1)!.color, effect: flame + wave })
                } else if (adjacent && wall === TRANSPARENT && walls[tile + 1] === TRANSPARENT &&
                    !object && !objects.has(tile + 1)) {
                    cells.push({ glyph: '░', color: shade, effect: 'grain ' + flame + wave })
                } else cells.push(blank)
            }
            lines.push(line(cells))
        }
        return lines
    }
}
