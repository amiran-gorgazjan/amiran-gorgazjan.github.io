import type { ExecParams } from '../../terminal'
import { observeTerminalSize } from '../../terminal-size'
import { loadAllSounds, playAudio } from './audio-player/audio-player'
import { createRun, takeTurn, type Action, type GameEvent } from './game'
import { createView, logEntry } from './view'

function actionForKey(key: string): Action | undefined {
    switch (key) {
        case 'ArrowLeft': return 'left'
        case 'ArrowRight': return 'right'
        case 'ArrowUp': return 'up'
        case 'ArrowDown': return 'down'
        case 'a':
        case 'A': return 'eat'
        case '.': return 'wait'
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

    const newRun = () => createRun(seed ?? crypto.getRandomValues(new Uint32Array(1))[0])
    let run = newRun()
    let view = createView(run.cave)
    let columns = 0
    let rows = 0
    const log: string[] = []

    function render() {
        if (columns && rows) optimisedDangerousLinePrint(view(run, log, columns, rows))
    }

    clear()
    loadAllSounds()
    return new Promise<void>(resolve => {
        const disconnect = observeTerminalSize(terminalEl, (width, height) => {
            columns = width
            rows = height
            render()
        })

        function handleKey(event: KeyboardEvent) {
            if (event.ctrlKey && event.key.toLowerCase() === 'c') {
                event.preventDefault()
                terminalEl.removeEventListener('keydown', handleKey)
                disconnect()
                print('^C')
                resolve()
                return
            }
            if (event.ctrlKey || event.altKey || event.metaKey || event.isComposing) return
            const action = actionForKey(event.key)
            if (!action) return
            event.preventDefault()
            const cave = run.cave
            const events = takeTurn(run, action)
            if (!events.length) return

            const entry = logEntry(events, run)
            if (!run.player.health) {
                log.length = 0
                run = newRun()
            }
            if (run.cave !== cave) view = createView(run.cave)
            if (entry) {
                log.push(entry)
                if (log.length > 2) log.shift()
            }
            render()
            soundForTurn(events, shake)
        }
        terminalEl.addEventListener('keydown', handleKey)
    })
}
