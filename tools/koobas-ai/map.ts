// The terminal camera follows the player. Preserve one ring of unknown space
// when cropping so a row of floor tiles never ends at an implied boundary.
export function describeMap(rows: string[]) {
    const top = rows.findIndex(line => line.trim())
    const bottom = rows.findLastIndex(line => line.trim())
    if (top < 0) return '?'
    const known = rows.slice(top, bottom + 1)
    const left = Math.min(...known.filter(line => line.trim()).map(line => line.search(/\S/)))
    const width = Math.max(...known.map(line => line.trimEnd().length)) - left
    const map = known.map(line => line.slice(left).padEnd(width).replaceAll(' ', '?'))
    const border = '?'.repeat(width + 2)
    const edges = [
        /[.,]/.test(map[0]) && 'north (up)',
        map.some(line => /[.,]$/.test(line)) && 'east (right)',
        /[.,]/.test(map.at(-1)!) && 'south (down)',
        map.some(line => /^[.,]/.test(line)) && 'west (left)',
    ].filter(Boolean)
    const grid = [border, ...map.map(line => '?' + line + '?'), border].join('\n')
    return edges.length ? grid + '\nFloor reaches unknown terrain at the edge of this view: ' + edges.join(', ') : grid
}
