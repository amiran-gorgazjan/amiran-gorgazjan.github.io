import { readFileSync } from 'node:fs'
import { checkMemory, LIMIT, updateMemory } from './memory'

export const MODEL = 'hf.co/JonathanColetti/Qwen3.8-27B-Uncensored-GGUF:Q4_K_M'
const endpoint = 'http://127.0.0.1:11434/api/chat'
// The repository's older bun-types declarations predate AbortSignal.any.
const signals = AbortSignal as typeof AbortSignal & { any(list: AbortSignal[]): AbortSignal }

type Observation = {
    activity: readonly { key: string, reason: string, turn: number, changed: boolean }[]
    screen: string
    keys: string[]
    memory: string
    think: boolean
    signal: AbortSignal
    onPrompt: (text: string) => void
}

function schema(keys: string[]) {
    return {
        type: 'object',
        required: ['key', 'reason'],
        additionalProperties: false,
        properties: {
            key: { type: 'string', enum: keys },
            reason: { type: 'string', description: 'One short sentence for the observer.' },
            memory: {
                type: 'object',
                required: ['operation', 'content'],
                additionalProperties: false,
                properties: {
                    operation: { type: 'string', enum: ['append', 'edit', 'replace'] },
                    find: { type: 'string', description: 'Only for edit. Unique exact text to change.' },
                    content: { type: 'string' },
                },
            },
        },
    }
}

function validate(args: unknown, { keys, memory }: Observation) {
    if (!args || typeof args !== 'object' || !('key' in args) || typeof args.key !== 'string' || !keys.includes(args.key)) {
        throw new Error('Choose a single key exactly as listed.')
    }
    if (!('reason' in args) || typeof args.reason !== 'string' || !args.reason.trim()) {
        throw new Error('Include a short reason.')
    }
    const nextMemory = updateMemory(memory, 'memory' in args ? args.memory : undefined)
    return { key: args.key, reason: args.reason.trim(), nextMemory }
}

type Chat = {
    message?: {
        content?: string
        tool_calls?: { function: { name: string, arguments: unknown } }[]
    }
    prompt_eval_count?: number
    eval_count?: number
    error?: string
}

export async function decide(observation: Observation, request = fetch) {
    const { memory, keys, screen, think, onPrompt, signal } = observation
    checkMemory(memory)
    const instructions = readFileSync(new URL('./system.md', import.meta.url), 'utf8').trim()
    // Dashboard entries are newest first. Show the most recent result next to the current screen.
    const history = observation.activity.slice(0, 20).reverse().map(({ key, reason, turn, changed }) =>
        `T${turn} ${key} [${changed ? 'changed' : 'NO CHANGE'}] ${reason.replace(/\s+/g, ' ')}`)
    const state = [
        `memory.md (${memory.length}/${LIMIT} characters)\n${memory}`,
        `Recent keypresses this run (oldest first, last 20)\n${history.join('\n') || '(none)'}`,
        `Current screen\n${screen}`,
        `Available keys: ${keys.join(', ')}`,
    ].join('\n\n')
    const parameters = schema(keys)
    const tool = { type: 'function', function: { name: 'play_turn', description: 'Press one key and optionally update memory.md.', parameters } }
    let input = 0
    let output = 0
    let feedback = ''

    // Some GGUF templates advertise tools but return prose. Retry once with
    // constrained JSON, validating both paths before any side effects.
    for (const native of [true, false]) {
        signal.throwIfAborted()
        const instruction = native ? 'Call play_turn exactly once.' :
            `Correction: ${feedback}\nReturn only the JSON arguments of play_turn using this schema:\n${JSON.stringify(parameters)}`
        const system = instructions + '\n\n' + instruction
        onPrompt(`SYSTEM\n${system}\n\nUSER\n${state}` + (native ? '\n\nTOOL\n' + JSON.stringify(tool) : ''))
        const response = await request(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: signals.any([signal, AbortSignal.timeout(10 * 60_000)]),
            body: JSON.stringify({
                model: MODEL, stream: false, think, keep_alive: '30m',
                options: { num_predict: think ? 2048 : 768, temperature: 0.3 },
                messages: [{ role: 'system', content: system }, { role: 'user', content: state }],
                ...(native ? { tools: [tool] } : { format: parameters }),
            }),
        }).catch(error => {
            signal.throwIfAborted()
            throw new Error(`Ollama request failed at ${endpoint}. Check that Ollama is running. ${error.message}`)
        })
        const chat: Chat = await response.json()
        signal.throwIfAborted()
        if (!response.ok || chat.error) {
            if (native && response.status === 400 && /tool/i.test(chat.error ?? '')) {
                feedback = 'Native tool calls unavailable.'
                continue
            }
            throw new Error(`Ollama ${response.status}: ${chat.error || response.statusText}`)
        }
        input += chat.prompt_eval_count ?? 0
        output += chat.eval_count ?? 0
        try {
            const calls = chat.message?.tool_calls
            if (native && (calls?.length !== 1 || calls[0].function.name !== 'play_turn')) {
                throw new Error('Expected exactly one play_turn call.')
            }
            const args = native ? calls![0].function.arguments : JSON.parse(chat.message?.content ?? '')
            return { ...validate(args, observation), input, output }
        } catch (error) {
            feedback = (error as Error).message
        }
    }
    throw new Error('No valid decision after two attempts. ' + feedback)
}
