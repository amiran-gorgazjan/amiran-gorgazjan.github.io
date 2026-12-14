type Decision = {
    key: string, reason: string, ms: number, input: number, output: number, turn: number
}

type State = {
    status: string, model: string, seed: number, run: string, decisions: number,
    memory: string, limit: number, screen: string, warning: string, error: string, activity: Decision[],
    auto: boolean, max: number, think: boolean, prompt: string
}

const el = (id: string) => document.getElementById(id)!
const button = (id: string) => el(id) as HTMLButtonElement
const field = (id: string) => el(id) as HTMLInputElement
const dialog = (id: string) => el(id) as HTMLDialogElement
const game = el('game') as HTMLIFrameElement
const draft = el('draft') as HTMLTextAreaElement
const seconds = (ms: number) => (ms / 1000).toFixed(1) + 's'
let state: State | undefined
let online = false
let started: number | undefined

function controls() {
    const running = state?.status === 'Thinking' || state?.status === 'Playing' || state?.status === 'Restarting'
    const idle = online && !running
    button('start').disabled = button('step').disabled = !idle || state?.status === 'Finished'
    button('stop').disabled = button('pause').disabled = !online || !running
    for (const id of ['edit', 'new', 'options', 'retry']) button(id).disabled = !idle
    button('clear').disabled = !idle || !state?.memory
    el('hint').hidden = running || state?.status === 'Finished'
    const phase = online ? state!.status : 'Reconnecting'
    el('status').dataset.phase = phase
    el('phase').textContent = phase
    if (!online || state?.status !== 'Thinking') {
        started = undefined
        el('time').textContent = ''
    }
}

function showDecision(activity: Decision[]) {
    const last = activity[0]
    el('key').hidden = !last
    el('key').textContent = last?.key ?? ''
    el('reason').textContent = last?.reason ?? 'Choose Step for one keypress or Start for continuous play.'
    el('duration').textContent = last ? seconds(last.ms) : '—'
    el('input').textContent = last?.input.toLocaleString() ?? '—'
    el('output').textContent = last?.output.toLocaleString() ?? '—'
    el('empty').hidden = !!last
    el('history').replaceChildren(...activity.map(entry => {
        const row = document.createElement('tr')
        for (const value of [entry.turn, entry.key, entry.reason, seconds(entry.ms)]) {
            row.insertCell().textContent = String(value)
        }
        return row
    }))
}

function render(next: State) {
    const newRun = state?.run !== next.run
    if (newRun) game.src = '/game.html?' + new URLSearchParams({seed: String(next.seed), run: next.run})
    if (newRun || state?.decisions !== next.decisions) showDecision(next.activity)
    if (next.status === 'Thinking' && (started === undefined || newRun || state?.decisions !== next.decisions)) {
        started = performance.now()
    }
    state = next
    online = true
    controls()
    el('model').textContent = next.model
    el('error').textContent = next.error || next.warning
    el('seed').textContent = 'Seed ' + next.seed
    el('count').textContent = next.decisions + (next.max ? ' / ' + next.max : '') +
        (next.decisions === 1 && !next.max ? ' decision' : ' decisions')
    const meter = el('meter') as HTMLMeterElement
    meter.max = next.limit
    meter.value = next.memory.length
    el('usage').textContent = next.memory.length + ' / ' + next.limit + ' chars'
    el('notes').textContent = next.memory
    el('screen').textContent = next.screen
    el('prompt').textContent = next.prompt
}

const events = new EventSource('/events')
events.onmessage = event => render(JSON.parse(event.data))
events.onerror = () => {
    online = false
    controls()
}
setInterval(() => {
    if (started !== undefined) el('time').textContent = seconds(performance.now() - started)
}, 100)

async function command(action: string, params = {}) {
    el('error').textContent = ''
    try {
        const response = await fetch('/command', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ action, ...params }),
        })
        if (!response.ok) throw new Error(await response.text())
        return true
    } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        const area = document.querySelector('dialog[open] [role=alert]') ?? el('error')
        area.textContent = message
        return false
    }
}

for (const id of ['start', 'pause', 'step', 'stop', 'retry']) {
    button(id).onclick = () => command(id)
}

function setupDialog(id: string, trigger: string, init: (() => void) | null, submit: () => Promise<boolean>) {
    const modal = dialog(id)
    const form = modal.querySelector('form')!
    const error = document.createElement('p')
    error.setAttribute('role', 'alert')
    form.prepend(error)
    button(trigger).onclick = () => {
        error.textContent = ''
        init?.()
        modal.showModal()
    }
    form.querySelector<HTMLButtonElement>('[type=button]')!.onclick = () => modal.close()
    form.onsubmit = async event => {
        event.preventDefault()
        if (await submit()) modal.close()
    }
}

setupDialog('wipe', 'clear', null, () => command('memory', { memory: '' }))

setupDialog('launch', 'new', () => {
    field('custom').value = ''
}, () => command('new', field('custom').value ? { seed: field('custom').valueAsNumber } : {}))

setupDialog('settings', 'options', () => {
    field('max').value = String(state!.max)
    field('auto').checked = state!.auto
    field('think').checked = state!.think
}, () => command('settings', {
    max: field('max').valueAsNumber,
    auto: field('auto').checked,
    think: field('think').checked,
}))

function updateLength() {
    el('length').textContent = draft.value.length + ' / ' + draft.maxLength
}
draft.oninput = updateLength
setupDialog('editor', 'edit', () => {
    draft.maxLength = state!.limit
    draft.value = state!.memory
    updateLength()
}, () => command('memory', { memory: draft.value }))
