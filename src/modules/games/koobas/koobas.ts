import type { ExecParams } from '../../terminal'
import { observeTerminalSize } from '../../terminal-size'
import { loadAllSounds, playAudio } from './audio-player/audio-player'
import { createMusic } from './audio-player/music'
import { characterIds, characters, type Kind } from './entities'
import { atMerchant, createRun, takeTurn, type Action, type DamageSource, type Direction, type GameEvent } from './game'
import { healthState } from './health'
import { openingScene } from './graphics'
import { inventoryPage, merchantPage } from './inventory'
import { isShortcutKey, items, type ItemName } from './items'
import { directions } from './paths'
import { journal, resultFor, unlocked } from './records'
import { chooseCharacter, parseLaunch, recordsText } from './replay'
import { biomeIndex, lastFloor } from './progression'
import { depths } from './scenery'
import { createView, creatureRows, logEntry, sourceName } from './view'
import { createWindow, type WindowPage } from './window'

const basics: [WindowPage, ...WindowPage[]] = [
    {
        title: 'Controls',
        rows: [
            ['← ↑ ↓ →', 'Move or attack'],
            ['w', 'Wait one turn'],
            ['l', 'Toggle lantern'],
            ['m', 'Toggle music'],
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
            ['↑', `Climb ${lastFloor} floors to the surface.`],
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

function soundForTurn(events: GameEvent[]) {
    switch (events[0].type) {
        case 'step': playAudio('step'); break
        case 'ascend': playAudio('ascend'); break
        case 'eat': playAudio('apple-bite-1'); break
    }
    if (events.some(e => e.type === 'slam' || e.type === 'attack' || e.type === 'kill')) {
        playAudio('punch1')
    }
    if (events.at(-1)?.type === 'victory') playAudio('ascend')
    if (events.at(-1)?.type === 'death') playAudio('player-death')
}

export async function main(input: ExecParams) {
    const { params, print, terminalEl } = input
    const report = params.length === 1 && recordsText(params[0])
    if (report) return print(report)
    const launch = parseLaunch(params)
    if (typeof launch === 'string') return print(launch)
    const music = createMusic(terminalEl, loadAllSounds())
    try {
        await play(input, launch, music)
    } finally {
        music?.destroy()
    }
}

async function play(
    { clear, print, terminalEl, optimisedDangerousLinePrint, shake }: ExecParams,
    launch: Exclude<ReturnType<typeof parseLaunch>, string>,
    music: ReturnType<typeof createMusic>,
) {
    clear()
    async function selectCharacter() {
        music?.play('menu')
        const disconnect = observeTerminalSize(terminalEl, (width, height) => {
            optimisedDangerousLinePrint(openingScene(width, height))
        })
        try {
            return await chooseCharacter(terminalEl)
        } finally {
            disconnect()
            clear()
        }
    }
    const character = launch.choose ? await selectCharacter() : 'wanderer'
    if (!character) return

    const freshSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]
    let daily = launch.daily
    let run = createRun(launch.seed ?? freshSeed(), character)
    const lockedCharacters = () => characterIds.filter(id => !unlocked(id, journal.records))
    let locked = lockedCharacters()
    const encountered = new Set<Kind>()
    let view = createView(run.cave, encountered)
    let columns = 0
    let rows = 0
    const log: string[] = []
    let aiming: 'inventory' | 'shortcut' | undefined

    function animateTurn(action: Action, events: GameEvent[]) {
        if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
        if (events.some(e => e.type === 'slam' || e.type === 'hit')) shake()
        const first = events[0].type
        if (first !== 'attack' && first !== 'kill') return
        if (typeof action !== 'string' || !(action in directions)) return
        const { x, y } = directions[action as Direction]
        terminalEl.querySelector('.wide.hero')?.animate([
            { translate: '0' }, { translate: `${x * .24}em ${y * .24}em`, offset: .3 }, { translate: '0' },
        ], { duration: 165, easing: 'ease-out' })
    }

    function render(events: GameEvent[] = []) {
        const biome = biomeIndex(run.floor)
        const { ink } = depths[biome]
        if (run.escaped) music?.play('victory')
        else if (!run.player.health) music?.play('death')
        else music?.play(biome + 1, run.player.lantern, run.player.oil)
        terminalEl.classList.toggle('oil-lit', run.player.lantern && run.player.oil > 0)
        terminalEl.dataset.health = run.escaped || !run.player.health ? 'healthy' : healthState(run.player)
        terminalEl.style.setProperty('--rim', ink[3])
        terminalEl.style.setProperty('--lit', ink[4])
        const messages = aiming ? [...log, 'Stone  ← ↑ ↓ →   Esc'] : log
        if (columns && rows) optimisedDangerousLinePrint(view(run, messages, columns, rows, events))
        journal.observe(encountered, run.floor, events)
    }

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
                get rows(): WindowPage['rows'] {
                    return [[daily ? 'Daily seed' : 'Seed', String(run.seed)], ['Character', characters[run.character].name]]
                },
            },
        ])

        let menu: ReturnType<typeof createWindow> | undefined
        let summary: ReturnType<typeof createWindow> | undefined

        function closeMenu() {
            menu?.destroy()
            menu = undefined
        }

        function exit() {
            if (!summary) journal.finish(resultFor(run, daily))
            terminalEl.removeEventListener('keydown', handleKey)
            help.destroy()
            closeMenu()
            summary?.destroy()
            terminalEl.classList.remove('shake', 'oil-lit')
            delete terminalEl.dataset.health
            terminalEl.style.removeProperty('--rim')
            terminalEl.style.removeProperty('--lit')
            disconnect()
            resolve()
        }

        function restart(retry: boolean) {
            summary?.destroy()
            summary = undefined
            daily = retry && daily
            run = createRun(retry ? run.seed : freshSeed(), run.character)
            locked = lockedCharacters()
            encountered.clear()
            log.length = 0
            view = createView(run.cave, encountered)
            render()
        }

        function showSummary(source?: DamageSource) {
            const result = resultFor(run, daily, source)
            journal.finish(result)
            const discoveries = locked.filter(id => unlocked(id, journal.records)).map(id => characters[id].name)
            const achievements: WindowPage['rows'] = []
            if (run.chests) achievements.push(['Chests', String(run.chests)])
            if (discoveries.length) achievements.push(['Unlocked', discoveries.join(', ')])
            summary = createWindow(terminalEl, source ? 'Death' : 'Victory', [{
                title: source ? sourceName(source) : 'Surface',
                rows: [
                    ['Score', String(result.score)],
                    ['Character', characters[run.character].name],
                    ['Floor', String(run.floor)],
                    ['Turns', String(run.turn)],
                    ['Kills', String(run.kills)],
                    ['Gold', String(result.gold)],
                    ...achievements,
                    ...result.gear.map((id): [string, string] => [items[id].glyph, items[id].name]),
                    [daily ? 'Daily seed' : 'Seed', String(run.seed)],
                ],
            }], [
                { key: 'r', label: 'R Retry', run: () => restart(true) },
                { key: 'n', label: 'N New run', run: () => restart(false) },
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
            render(events)
            animateTurn(action, events)
            soundForTurn(events)
            const last = events.at(-1)
            if ((events[0].type === 'buy' || events[0].type === 'sell') && last?.type !== 'death') {
                menu?.refresh(merchantPage(run, commit))
            } else if (keepInventory && last?.type !== 'death') {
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
