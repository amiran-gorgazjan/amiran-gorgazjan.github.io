import { randomAt } from './random'

// Shadow, stone, rim light, reflected light and the colour of the hanging lamps.
export const depths = [
    { name: 'Limestone', ink: ['#101d34', '#192f4b', '#265270', '#3993ab', '#74ebeb', '#ffc674'] },
    { name: 'Glowroot',  ink: ['#0e2028', '#133b3d', '#216058', '#38a886', '#a5ffba', '#ffd770'] },
    { name: 'Amethyst',  ink: ['#201938', '#392958', '#654891', '#aa78da', '#f1b8ff', '#6affe1'] },
    { name: 'Foundry',   ink: ['#281928', '#482434', '#803c3b', '#c96741', '#ffbc77', '#ff8049'] },
    { name: 'Sunspire',  ink: ['#221b36', '#402d51', '#775074', '#d48579', '#ffe4a0', '#ff7961'] },
]

export type Cell = { glyph: string, color: string, effect?: string }

// One code point per column. Digits are solid stone, dots in the plates are windows.
const keep = [
    '       ╷',
    '      ╱3╲',
    '      112',
    '     ╱11.╲',
    '   ╷ ▀211▀',
    '   │  1.2    ╷',
    '  ╱2╲ 112   ╱2╲',
    '  1.1╱122   1.2',
    '╲ 11211.2▟▙ 112',
    '1▙1111121.1▟112▙',
    '111.1.11112111.2▙',
    '011111▛▀▜111.1111▙',
    '001.11   11▛▀▜1111',
    '000011   11   1100',
]

const geodes = [
    '           ╱╲',
    '          ╱32╲',
    '         ╱4321▏',
    '        ╱3421╱',
    '        ▏321╱   ╱╲',
    '    ╱╲  ▏321▏  ╱32▏',
    '   ╱32╲ ▏221▏ ╱321▏',
    '   ╲421╲▏21▏ ╱321╱',
    ' ╱╲ ╲32▐121▏▕321╱',
    '▕32╲ ╲2111▏╱211╱▟',
    ' ╲22▙▟1111▟111▟11',
    '▙▟111110001111000',
]

export function panorama(width: number, height: number) {
    const { ink } = depths[0]
    const sky: Cell[] = []
    let lamp = 0
    function put(x: number, y: number, glyph: string, tone: number, effect?: string) {
        if (x >= 0 && x < width && y >= 0 && y < height) {
            if (effect === 'lamp') effect += ` wick-${lamp++ % 8}`
            sky[y * width + x] = { glyph, color: ink[tone], effect }
        }
    }
    const noise = (x: number, y: number) => randomAt(1849, x + y * 137)
    for (let x = 0; x < width; x++) {
        const edge = Math.min(x, width - x - 1)
        const bank = Math.max(0, 1 - edge / (width * .34))
        const roof = Math.floor(bank * height * (.15 + noise(x, -1) * .32) + noise(x, -2) * 1.6)
        const ridge = height - Math.floor(bank * height * (.24 + noise(x, -3) * .27) + noise(x, -4) * 2)
        for (let y = 0; y < height; y++) {
            const n = noise(x, y)
            if (y < roof) put(x, y, y === roof - 1 ? '▀' : n < .3 ? '▓' : '█', n < .55 ? 0 : 1)
            else if (y >= ridge) put(x, y, y === ridge ? '▄' : '█', 0)
            else if (n < .014) put(x, y, '✧', 3, 'glint')
            else if (n < .045) put(x, y, '·', 3, 'dust')
            else if (n < .11) put(x, y, '.', 2)
        }
    }

    for (const side of [0, 1]) {
        const plate = side ? geodes : keep
        const offset = Math.min(0, Math.floor(width / 2) - 29)
        if (height >= 14 && width >= 38) {
            plate.forEach((row, i) => {
                const y = height - plate.length + i
                for (let j = 0; j < row.length; j++) {
                    const x = side ? width - 18 - offset + j : j + offset
                    const c = row[j]
                    if (c === ' ') continue
                    if (c === '.') put(x, y, '▪', 5, 'lamp')
                    else if (/\d/.test(c)) put(x, y, '█', Number(c))
                    else put(x, y, c, '╱╲│╳═'.includes(c) ? 2 : 1)
                }
            })
        }
        // Chandeliers of varying length grow from the roof.
        if (width >= 45 && height >= 12) {
            for (const [inset, drop] of [[5, 3], [13, 6], [19, 2]]) {
                const x = side ? width - 1 - inset : inset
                const y = Math.min(drop + side, Math.floor(height / 3))
                for (let j = 0; j < y; j++) put(x, j, j % 3 ? '┊' : '│', 2, `chain link-${j}`)
                put(x, y, drop === 6 ? '◈' : '⋄', 5, 'lamp')
                if (drop === 6) put(x, y + 1, '˙', 3, 'dust')
            }
        }
    }
    return sky
}
