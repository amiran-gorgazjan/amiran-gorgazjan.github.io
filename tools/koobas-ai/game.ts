import { describeMap } from './map'
import { main } from '../../src/modules/games/koobas/koobas'

const terminal = document.getElementById('terminal')!
const output = document.getElementById('output')!
const arrows = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']
const slots = ['1', '2', '3', '4', '5']
const openDialog = () => terminal.querySelector<HTMLDialogElement>('dialog[open]')

function outcomeOf(dialog: HTMLDialogElement | null) {
    const title = dialog?.getAttribute('aria-label')
    return title === 'Death' || title === 'Victory' ? title : null
}

// The dashboard owns restarts and seeds. There is no shell to return to.
terminal.addEventListener('keydown', event => {
    if (outcomeOf(openDialog()) || (event.ctrlKey && event.key.toLowerCase() === 'c')) {
        event.preventDefault()
        event.stopImmediatePropagation()
    }
}, true)

function focusGame() {
    const dialog = openDialog()
    const selected = dialog?.querySelector<HTMLElement>('[aria-pressed=true]')
    const target = selected ?? dialog ?? terminal
    target.focus({ preventScroll: true })
}

// Read the rendered controls, including the selected item and disabled commands.
function readDialog(dialog: HTMLDialogElement) {
    const lines = [dialog.querySelector<HTMLElement>('.window-title')!.innerText.replace(/\s+/g, ' ')]
    for (const term of dialog.querySelectorAll('dt')) {
        lines.push(`${term.textContent}  ${term.nextElementSibling!.textContent}`)
    }
    const menu = dialog.querySelector<HTMLElement>('.window-menu')!
    const selected = menu.querySelector('[aria-pressed=true]')
    const groups = menu.querySelectorAll<HTMLElement>('[role=group]')
    for (const group of groups.length ? groups : [menu]) {
        const buttons = group.querySelectorAll('button')
        if (!buttons.length && group !== menu) lines.push(group.innerText)
        else if (group !== menu) lines.push(group.getAttribute('aria-label')!)
        for (const button of buttons) {
            lines.push(`${button === selected ? '>' : ' '} ${button.firstChild!.textContent} ${button.lastChild!.textContent}`.trimEnd())
        }
    }
    const detail = dialog.querySelector('.window-detail')!.cloneNode(true) as HTMLElement
    for (const span of detail.querySelectorAll('.gain,.loss')) span.prepend(`[${span.className}] `)
    if (detail.textContent) lines.push(detail.textContent)

    const keys: string[] = []
    if (!outcomeOf(dialog)) {
        if (selected) {
            if (selected.previousElementSibling?.matches('button')) keys.push('ArrowUp')
            if (selected.nextElementSibling?.matches('button')) keys.push('ArrowDown')
            if (groups[0]?.contains(selected) && groups[1]?.querySelector('button')) keys.push('ArrowRight')
            if (groups[1]?.contains(selected) && groups[0]?.querySelector('button')) keys.push('ArrowLeft')
            if (dialog.getAttribute('aria-label') === 'Inventory') keys.push(...slots)
        }
        const controls: Record<string, string> = { '←': 'ArrowLeft', Next: 'ArrowRight', Space: 'Space', D: 'd', Esc: 'Escape' }
        for (const button of dialog.querySelectorAll<HTMLButtonElement>('nav button:not([hidden])')) {
            lines.push(button.textContent + (button.disabled ? ' (disabled)' : ''))
            const key = controls[button.textContent!.split(' ')[0]]
            if (key && !button.disabled) keys.push(key)
        }
    }
    return { screen: lines.join('\n'), keys }
}

// Koobas draws two terminal columns per map tile, with ornamental filler
// between adjacent tiles. Keep the actual glyphs and collapse floor texture.
function readMap(rows: Element[]) {
    const top = rows.findIndex(row => row.querySelector('.frieze'))
    const bottom = rows.findLastIndex(row => row.querySelector('.frieze'))
    const left = rows[top].textContent!.indexOf('╭')
    const map = rows.slice(top + 1, bottom).map(row => {
        const line = Array.from(row.childNodes, node => {
            const text = node.textContent!
            // The dim floor colour in graphics.ts distinguishes explored fog
            // from a currently visible floor with the same dot glyph.
            if (node instanceof HTMLElement && node.style.color === 'rgb(49, 69, 94)') {
                return text.replaceAll('·', ',')
            }
            return text
        }).join('')
        return Array.from(line.slice(left)).filter((_, x) => x % 2 === 0)
            .join('').replace(/[∴⠄·░]/gu, '.').trimEnd()
    })
    const grid = describeMap(map)
    const hero = output.querySelector('.hero')!
    const alerts = Array.from(output.querySelectorAll('.foe,.titan'), el => el.textContent)
    const legend = [
        `${hero.textContent} you | . floor | , remembered floor | ? unknown | ═ ║ corners and junctions are walls. One character per tile.`,
        hero.classList.contains('warning') && 'Warning on your tile!',
        alerts.length && `Highlighted foes: ${alerts.join(' ')}`,
        rows[bottom].querySelector('.boss')?.textContent?.trim(),
    ].filter(Boolean)
    const log = rows.slice(bottom + 1).map(row => row.textContent!.trim()).filter(Boolean)
    const aiming = log.at(-1)?.startsWith('Stone  ←')
    const bound = Array.from(output.querySelectorAll('.bound'), span => span.textContent).join('')
    const shortcuts = slots.filter(key => bound.includes(`[${key}]`))
    return {
        screen: [...legend, grid, ...log].join('\n'),
        keys: aiming ? [...arrows, 'Escape'] : [...arrows, 'w', 'l', 'a', 'i', 't', 'h', 'Comma', ...shortcuts],
    }
}

function observeGame() {
    const rows = Array.from(output.children)
    const header = rows.findIndex(row => row.querySelector('.vital,.critical'))
    if (header < 0) return null
    const hud = rows.slice(header, header + 2).map(row =>
        row.textContent!.replace(/[▰▱]+/g, '').trim().replace(/ +/g, ' ')).join('\n')
    const hp = hud.match(/HP (\d+)/)
    const progress = hud.match(/Floor (\d+) Turn (\d+)|↑(\d+) T(\d+)/)
    if (!hp || !progress || !output.querySelector('.frieze')) return null
    const dialog = openDialog()
    const { screen, keys } = dialog ? readDialog(dialog) : readMap(rows)
    return {
        screen: hud + '\n' + screen, keys, outcome: outcomeOf(dialog),
        hp: Number(hp[1]), floor: Number(progress[1] ?? progress[3]), turn: Number(progress[2] ?? progress[4]),
    }
}

Object.assign(window, { observeGame, focusGame })
focusGame()
const seed = new URLSearchParams(location.search).get('seed') ?? '0'
void main({
    terminalEl: terminal,
    params: ['--seed', seed],
    clear: () => output.replaceChildren(),
    print: text => output.append(text),
    dangerouslyPrintHTML: html => output.insertAdjacentHTML('beforeend', html),
    optimisedDangerousLinePrint(lines = []) {
        output.innerHTML = lines.map(line => `<div>${line}</div>`).join('')
    },
    shake() {
        terminal.classList.add('shake')
        setTimeout(() => terminal.classList.remove('shake'), 100)
    },
})
