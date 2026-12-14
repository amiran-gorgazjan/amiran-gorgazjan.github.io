import { appendFileSync, mkdirSync } from 'node:fs'
import type { Page } from 'playwright'
import { checkMemory, LIMIT, readMemory, writeMemory } from './memory'
import { decide, MODEL } from './ollama'

type Observation = {
    screen: string, turn: number, floor: number, hp: number,
    outcome: 'Death' | 'Victory' | null, keys: string[]
}
type GameWindow = Window & { observeGame(): Observation | null, focusGame(): void }
type Entry = { changed: boolean, key: string, reason: string, ms: number, input: number, output: number, turn: number }
type Command = { action: string, memory?: string, seed?: number, max?: number, auto?: boolean, think?: boolean }

function newRun(seed = crypto.getRandomValues(new Uint32Array(1))[0]) {
    if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) throw Error('Invalid seed.')
    return {
        seed, run: crypto.randomUUID(), decisions: 0, activity: [] as Entry[],
        screen: '', prompt: '', warning: '', error: '', status: 'Paused',
    }
}

export function controller(page: Page, publish: () => void, infer = decide) {
    const state = {
        ...newRun(), model: MODEL, limit: LIMIT, memory: readMemory(),
        auto: false, max: 0, think: false,
    }
    const directory = '.local/koobas-ai/runs'
    mkdirSync(directory, { recursive: true })
    let job: AbortController | undefined
    let pressing = false
    const recent: string[] = []

    function reset(seed?: number) {
        const run = newRun(seed)
        job?.abort()
        job = undefined
        recent.length = 0
        Object.assign(state, run)
        publish()
    }

    // Reloading the dashboard also recreates the game. Keep each recording separate.
    page.on('framenavigated', frame => {
        if (frame === page.mainFrame() && (state.decisions || job)) reset(state.seed)
    })

    function refreshMemory() {
        if (job || pressing) return
        try {
            const text = readMemory()
            if (state.memory === text) return
            state.memory = text
        } catch (error) {
            state.error = String(error)
        }
        publish()
    }

    async function observe(run: string) {
        const handle = await page.waitForFunction(id => {
            const game = document.querySelector<HTMLIFrameElement>('#game')?.contentWindow as GameWindow | null
            if (game && new URLSearchParams(game.location.search).get('run') === id) return game.observeGame?.()
        }, run, { timeout: 8000 })
        try {
            return (await handle.jsonValue())!
        } finally {
            await handle.dispose()
        }
    }

    async function play(signal: AbortSignal, step: boolean) {
        while (!signal.aborted) {
            const { run, seed, max, decisions, think } = state
            if (max && decisions >= max) throw Error('Decision limit reached. Raise the limit or start a new game.')
            const before = await observe(run)
            signal.throwIfAborted()
            state.screen = before.screen
            if (before.outcome) {
                state.status = 'Finished'
                return
            }
            state.memory = readMemory()
            const memory = checkMemory(state.memory)
            const started = performance.now()
            const choice = await infer({
                screen: before.screen, keys: before.keys, memory, think, signal, activity: state.activity,
                onPrompt(prompt) {
                    if (signal.aborted) return
                    state.prompt = prompt
                    publish()
                },
            })
            signal.throwIfAborted()
            const { key, reason, nextMemory, input, output } = choice
            if (!before.keys.includes(key)) throw Error('Invalid game key.')
            const ms = Math.round(performance.now() - started)
            const frame = page.frames().find(f => new URL(f.url() || 'about:blank').searchParams.get('run') === run)
            const current = await frame?.evaluate(() => {
                const game = window as unknown as GameWindow
                game.focusGame()
                return game.observeGame()
            })
            signal.throwIfAborted()
            state.memory = readMemory()
            if (before.screen !== current?.screen || memory !== state.memory) {
                throw Error('Game or memory changed during inference. Discarded the decision. Resume to try again.')
            }

            // Once sent, a physical keypress cannot be recalled. Finish recording it even on Stop.
            pressing = true
            state.status = 'Playing'
            publish()
            try {
                await page.keyboard.press(key)
                if (state.run !== run) return
                if (memory !== nextMemory) writeMemory(nextMemory)
                state.memory = nextMemory
                const after = await observe(run)
                if (state.run !== run) return
                // Keep the full screen comparison local to the dashboard warning.
                const position = after.screen.replace(/Turn \d+/, 'Turn')
                recent.push(position)
                if (recent.length > 12) recent.shift()
                state.warning = recent.filter(item => item === position).length >= 3
                    ? 'Possible loop. The same view appeared at least three times in the last 12 decisions.' : ''
                const entry = { key, reason, ms, input, output, turn: before.turn, changed: before.screen !== after.screen }
                state.decisions++
                state.activity.unshift(entry)
                state.activity.length = Math.min(100, state.activity.length)
                appendFileSync(directory + '/' + run + '.jsonl', JSON.stringify({
                    time: new Date(), seed, model: MODEL, think, decision: state.decisions, ...entry,
                    before, after, memory, nextMemory,
                }) + '\n')
                state.screen = after.screen
                if (signal.aborted) return
                if (after.outcome) {
                    state.status = 'Finished'
                    if (!state.auto || step || (max && state.decisions >= max)) return
                    state.status = 'Restarting'
                    publish()
                    pressing = false
                    await Bun.sleep(1500)
                    signal.throwIfAborted()
                    recent.length = 0
                    Object.assign(state, newRun())
                } else if (step || (max && state.decisions >= max)) {
                    state.status = 'Paused'
                    return
                }
            } finally {
                pressing = false
            }
            state.status = 'Thinking'
            publish()
        }
    }

    function command({ action, memory, seed, max, auto, think }: Command) {
        if (action === 'stop' || action === 'pause') {
            job?.abort()
            job = undefined
            state.status = action === 'stop' ? 'Stopped' : 'Paused'
        } else {
            if (job || pressing) throw Error('Wait for the current keypress or pause first.')
            switch (action) {
                case 'settings':
                    if (typeof max !== 'number' || !Number.isSafeInteger(max) || max < 0 || typeof auto !== 'boolean' || typeof think !== 'boolean')
                        throw Error('Invalid settings.')
                    Object.assign(state, { max, auto, think })
                    break
                case 'memory':
                    if (typeof memory !== 'string') throw Error('Expected memory text.')
                    writeMemory(memory)
                    state.memory = memory
                    break
                case 'new':
                case 'retry':
                    return reset(action === 'retry' ? state.seed : seed)
                case 'step':
                case 'start': {
                    state.status = 'Thinking'
                    state.error = ''
                    const task = job = new AbortController()
                    void play(task.signal, action === 'step').catch(error => {
                        if (task.signal.aborted) return
                        state.status = 'Error'
                        state.error = String(error)
                    }).finally(() => {
                        if (job === task) job = undefined
                        publish()
                    })
                    break
                }
                default: throw Error('Unknown command.')
            }
        }
        publish()
    }
    return { state, command, refreshMemory }
}
