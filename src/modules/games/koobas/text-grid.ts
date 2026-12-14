export type Cell = { glyph: string, color?: string, effect?: string }
export const blank: Cell = { glyph: ' ' }

export function textCells(text: string, effect?: string, color?: string): Cell[] {
    return Array.from(text, glyph => ({ glyph, effect, color }))
}

// Coordinates run from -1 to 1 across the visible terminal, independent of the map.
export type Background = (x: number, y: number) => string | undefined

function renderRun(text: string, width: number, { color, effect }: Cell, background?: string) {
    const safe = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')
    if (!color && !effect && !background) return safe

    // A glyph may flicker or move. Its character background stays fixed.
    const styled = background && effect && color
    const content = styled ? `<span class="${effect}">${safe}</span>` : safe
    const classes = effect && !styled ? `k-cell ${effect}` : 'k-cell'
    const ink = color ? `;color:${color}` : ''
    const fill = background ? `;background-color:${background}` : ''
    return `<span class="${classes}" style="width:${width}ch${ink}${fill}">${content}</span>`
}

function renderLine(cells: Cell[], offset: number, columns: number, y: number, background?: Background) {
    let html = ''
    let start = 0
    let previous = blank
    let fill: string | undefined
    let text = ''
    // Merge adjacent cells only if all their terminal attributes match.
    const length = background ? columns : offset + cells.length
    for (let x = 0; x < length; x++) {
        const cell = cells[x - offset] ?? blank
        const next = background?.((2 * x + 1) / columns - 1, y)
        if (x && (next !== fill || cell.color !== previous.color || cell.effect !== previous.effect)) {
            html += renderRun(text, x - start, previous, fill)
            start = x
            text = ''
        }
        text += cell.glyph
        previous = cell
        fill = next
    }
    return html + renderRun(text, length - start, previous, fill)
}

export function renderGrid(
    lines: Cell[][], width: number, columns: number, rows: number, background?: Background,
) {
    const left = Math.floor((columns - width) / 2)
    const top = Math.floor((rows - lines.length) / 2)
    return Array.from({ length: rows }, (_, y) =>
        renderLine(lines[y - top] ?? [], left, columns, (2 * y + 1) / rows - 1, background))
}
