import type { ExecParams } from '../../terminal'
import { observeTerminalSize } from '../../terminal-size'
import { loadAllSounds, playAudio } from './audio-player/audio-player'
import type { Kind } from './entities'
import { atMerchant, createRun, takeTurn, type Action, type DamageSource, type Direction, type GameEvent } from './game'
import { inventoryPage, merchantPage } from './inventory'
import { equipped, isShortcutKey, items, type ItemName } from './items'
import { createView, creatureRows, logEntry, sourceName } from './view'
import { createWindow, type WindowPage } from './window'

const basics: [WindowPage, ...WindowPage[]] = [
    {
        title: 'Controls',
        rows: [
            ['← ↑ ↓ →', 'Move or attack'],
            ['w', 'Wait one turn'],
            ['l', 'Toggle lantern'],
            ['a', 'Eat an apple'],
            ['i', 'Inventory'],
            ['Space', 'Select'],
            ['1–5', 'Use / assign in inventory'],
            [',', 'Pick up'],
            ['t', 'Trade at S'],
            ['h', 'Toggle help'],
            ['Ctrl+C', 'Leave the game'],
        ],
    },
    {
        title: 'The caves',
        rows: [
            ['☺', 'You. Each step takes a turn.'],
            ['→', 'Creatures move when you act. Step into one to attack.'],
            ['↑', 'Climb five floors to the surface.'],
        ],
    },
]

function directionForKey(key: string): Direction | undefined {
    switch (key) {
        case 'ArrowLeft': return 'left'
        case 'ArrowRight': return 'right'
        case 'ArrowUp': return 'up'
        case 'ArrowDown': return 'down'
    }
}

function actionForKey(key: string): Action | undefined {
    switch (key) {
        case 'l':
        case 'L': return 'lantern'
        case ',': return 'take'
        case 'a':
        case 'A': return 'eat'
        case 'w':
        case 'W': return 'wait'
        default: return directionForKey(key)
    }
}

function soundForTurn(events: GameEvent[], shake: ExecParams['shake']) {
    switch (events[0].type) {
        case 'step': playAudio('step'); break
        case 'ascend': playAudio('ascend'); break
        case 'eat': playAudio('apple-bite-1'); break
    }
    if (events.some(e => e.type === 'slam' || e.type === 'attack' || e.type === 'kill')) {
        playAudio('punch1')
        shake()
    }
    if (events.at(-1)?.type === 'victory') playAudio('ascend')
    if (events.at(-1)?.type === 'death') playAudio('player-death')
}

export function main({ params, clear, print, terminalEl, optimisedDangerousLinePrint, shake }: ExecParams) {
    let seed: number | undefined
    if (params.length) {
        if (params.length !== 2 || params[0] !== '--seed' || !/^\d+$/.test(params[1]) || Number(params[1]) > 0xffffffff) {
            print('koobas: invalid seed')
            return
        }
        seed = Number(params[1])
    }

    const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
    let run = createRun(seed ?? freshSeed())
    const encountered = new Set<Kind>()
    let view = createView(run.cave, encountered)
    let columns = 0
    let rows = 0
    const log: string[] = []
    let aiming: 'inventory' | 'shortcut' | undefined

    function render() {
        if (columns && rows) optimisedDangerousLinePrint(view(run, aiming ? [...log, 'Stone  ← ↑ ↓ →   Esc'] : log, columns, rows))
    }

    clear()
    loadAllSounds()
    return new Promise<void>(resolve => {
        const disconnect = observeTerminalSize(terminalEl, (width, height) => {
            columns = width
            rows = height
            render()
        })
        const help = createWindow(terminalEl, 'Help', [
            ...basics,
            {
                title: 'Encountered creatures',
                get rows() { return creatureRows(encountered) },
            },
            {
                title: 'Game information',
                get rows(): WindowPage['rows'] { return [['Seed', String(run.seed)]] },
            },
        ])

        let menu: ReturnType<typeof createWindow> | undefined
        let summary: ReturnType<typeof createWindow> | undefined

        function closeMenu() {
            menu?.destroy()
            menu = undefined
        }

        function exit() {
            terminalEl.removeEventListener('keydown', handleKey)
            help.destroy()
            closeMenu()
            summary?.destroy()
            disconnect()
            resolve()
        }

        function restart(nextSeed: number) {
            summary?.destroy()
            summary = undefined
            run = createRun(nextSeed)
            encountered.clear()
            log.length = 0
            view = createView(run.cave, encountered)
            render()
        }

        function showSummary(source?: DamageSource) {
            summary = createWindow(terminalEl, source ? 'Death' : 'Victory', [{
                title: source ? sourceName(source) : 'Surface',
                rows: [
                    ['Floor', String(run.floor)],
                    ['Turns', String(run.turn)],
                    ['Kills', String(run.kills)],
                    ['Gold', String(run.player.inventory['gold-coin'])],
                    ...equipped(run.player).map((id): [string, string] => [items[id].glyph, items[id].name]),
                    ['Seed', String(run.seed)],
                ],
            }], [
                { key: 'r', label: 'R Retry', run: () => restart(run.seed) },
                { key: 'n', label: 'N New run', run: () => restart(freshSeed()) },
                { key: 'Escape', label: 'Esc Shell', run: exit },
            ])
            summary.toggle()
        }

        function useItem(item: ItemName) {
            if (item !== 'stone') return commit({ type: 'use', item })
            if (!run.player.inventory.stone) return
            aiming = menu?.open ? 'inventory' : 'shortcut'
            if (menu?.open) menu.toggle()
            render()
        }

        function openMenu(trade: boolean) {
            closeMenu()
            const page = trade ? merchantPage(run, commit) : inventoryPage(run, commit, useItem, render)
            menu = createWindow(terminalEl, trade ? 'Merchant' : 'Inventory', [page])
            menu.toggle()
        }

        function commit(action: Action) {
            const cave = run.cave
            const events = takeTurn(run, action)
            if (!events.length) return
            const keepInventory = aiming === 'inventory' ||
                (menu?.open && typeof action === 'object' && action.type === 'use')
            aiming = undefined

            const entry = logEntry(events, run)
            if (run.cave !== cave) view = createView(run.cave, encountered)
            if (entry) {
                log.push(entry)
                if (log.length > 2) log.shift()
            }
            render()
            soundForTurn(events, shake)
            const last = events.at(-1)
            if (keepInventory && last?.type !== 'death') {
                menu?.refresh(inventoryPage(run, commit, useItem, render))
            } else {
                closeMenu()
                if (last?.type === 'death') showSummary(last.source)
                else if (last?.type === 'victory') showSummary()
                else if (events[0].type === 'step' && atMerchant(run)) openMenu(true)
            }
        }

        function handleKey(event: KeyboardEvent) {
            if (event.ctrlKey && event.key.toLowerCase() === 'c') {
                event.preventDefault()
                exit()
                print('^C')
                return
            }
            if (summary || event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
            const key = event.key.toLowerCase()
            if (event.repeat && (key === 'l' || run.monsters.some(m => m.warning.length))) {
                event.preventDefault()
                return
            }
            if (aiming) {
                event.preventDefault()
                const direction = directionForKey(event.key)
                if (direction) commit({ type: 'throw', direction })
                if (key === 'escape' || key === 'i') {
                    if (aiming === 'inventory') menu?.refresh(inventoryPage(run, commit, useItem, render))
                    aiming = undefined
                    render()
                }
                return
            }
            if (menu?.open) {
                if (!event.repeat && (key === 'i' || key === 't')) menu.toggle()
                return
            }
            if (key === 'h') {
                event.preventDefault()
                if (!event.repeat) help.toggle()
                return
            }
            if (help.open) return
            if (isShortcutKey(key)) {
                event.preventDefault()
                const item = run.player.shortcuts[key]
                if (item && !event.repeat) useItem(item)
                return
            }
            if (key === 'i' || (key === 't' && atMerchant(run))) {
                event.preventDefault()
                if (!event.repeat) openMenu(key === 't')
                return
            }
            const action = actionForKey(event.key)
            if (!action) return
            event.preventDefault()
            commit(action)
        }
        terminalEl.addEventListener('keydown', handleKey)
    })
}
