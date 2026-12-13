import type { ExecParams } from '../../terminal'
import { observeTerminalSize } from '../../terminal-size'
import { loadAllSounds, playAudio } from './audio-player/audio-player'
import { species, type Kind } from './entities'
import { atMerchant, createRun, takeTurn, type Action, type Direction, type GameEvent } from './game'
import { inventoryPage, merchantPage } from './inventory'
import { equipped, items } from './items'
import { createView, creatureRows, logEntry } from './view'
import { createWindow, type WindowPage } from './window'

const basics: [WindowPage, ...WindowPage[]] = [
    {
        title: 'Controls',
        rows: [
            ['← ↑ ↓ →', 'Move or attack'],
            ['.', 'Wait one turn'],
            ['a', 'Eat an apple'],
            ['i', 'Inventory'],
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
            ['↑', 'Find the stairs to climb to the next cave.'],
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
        case ',': return 'take'
        case 'a':
        case 'A': return 'eat'
        case '.': return 'wait'
        default: return directionForKey(key)
    }
}

function soundForTurn(events: GameEvent[], shake: ExecParams['shake']) {
    switch (events[0].type) {
        case 'step': playAudio('step'); break
        case 'attack':
        case 'kill': playAudio('punch1'); shake(); break
        case 'ascend': playAudio('ascend'); break
        case 'eat': playAudio('apple-bite-1'); break
    }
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
    let aiming = false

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

        function showDeath(source: Kind | 'poison') {
            summary = createWindow(terminalEl, 'Death', [{
                title: source === 'poison' ? 'Poison' : species[source].name,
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

        function openMenu(trade: boolean) {
            closeMenu()
            const page = trade ? merchantPage(run, commit) : inventoryPage(run, commit, () => {
                closeMenu()
                aiming = true
                render()
            })
            menu = createWindow(terminalEl, trade ? 'Merchant' : 'Inventory', [page])
            menu.toggle()
        }

        function commit(action: Action) {
            const cave = run.cave
            const events = takeTurn(run, action)
            if (!events.length) return
            closeMenu()
            aiming = false

            const entry = logEntry(events, run)
            if (run.cave !== cave) view = createView(run.cave, encountered)
            if (entry) {
                log.push(entry)
                if (log.length > 2) log.shift()
            }
            render()
            soundForTurn(events, shake)
            const last = events.at(-1)
            if (last?.type === 'death') showDeath(last.source)
            else if (events[0].type === 'step' && atMerchant(run)) openMenu(true)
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
            if (aiming) {
                event.preventDefault()
                const direction = directionForKey(event.key)
                if (direction) commit({ type: 'throw', direction })
                if (key === 'escape' || key === 'i') {
                    aiming = false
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
