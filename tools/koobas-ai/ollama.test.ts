import { expect, test } from 'bun:test'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LIMIT, updateMemory } from './memory'
import { decide, MODEL } from './ollama'

test('memory supports bounded, literal edits and rejects ambiguous replacements', () => {
    expect(updateMemory('A', undefined)).toBe('A')
    expect(updateMemory('A', { operation: 'append', content: 'B' })).toBe('A\nB')
    expect(updateMemory('A\n', { operation: 'append', content: 'B' })).toBe('A\nB')
    expect(updateMemory('A', { operation: 'replace', content: 'C' })).toBe('C')
    const edit = { operation: 'edit', find: 'B', content: '$&' }
    expect(updateMemory('ABC', edit)).toBe('A$&C')
    expect(() => updateMemory('BB', edit)).toThrow('exactly once')
    expect(() => updateMemory('A', edit)).toThrow('exactly once')
    expect(() => updateMemory('A'.repeat(LIMIT), { operation: 'append', content: 'B' })).toThrow('Shorten')
})

test('disk memory can be created, updated, externally removed and wiped', () => {
    // Isolate cwd so this test cannot touch a live playtest.
    const cwd = mkdtempSync(join(tmpdir(), 'koobas-memory-'))
    try {
        const file = JSON.stringify(join(import.meta.dir, 'memory.ts'))
        const result = Bun.spawnSync([process.execPath, '-e', `
            import { readMemory, writeMemory } from ${file}
            import { unlinkSync } from 'node:fs'
            console.log(JSON.stringify(readMemory()))
            writeMemory("note")
            console.log(JSON.stringify(readMemory()))
            unlinkSync(".local/koobas-ai/memory.md")
            console.log(JSON.stringify(readMemory()))
            writeMemory("again")
            writeMemory("")
            console.log(JSON.stringify(readMemory()))
        `], { cwd })
        expect(result.exitCode).toBe(0)
        expect(result.stdout.toString().trim()).toBe('""\n"note"\n""\n""')
    } finally {
        rmSync(cwd, { recursive: true, force: true })
    }
})

const observation = {
    activity: [], screen: 'first screen', keys: ['ArrowUp', 'h'], memory: 'note', think: false,
    signal: new AbortController().signal, onPrompt: (_: string) => {},
}
const call = { function: { name: 'play_turn', arguments: {
    key: 'h', reason: 'Discover controls.', memory: { operation: 'append', content: 'Reading help.' },
} } }
const reply = (message: object) => Response.json({ message, prompt_eval_count: 70, eval_count: 24 })

test('fresh decisions exclude previous screens and conversation', async () => {
    const bodies: string[] = []
    const request = (async (_: string, init: RequestInit) => {
        bodies.push(String(init.body))
        return reply({ tool_calls: [call] })
    }) as typeof fetch
    const result = await decide(observation, request)
    expect(result).toEqual({ key: 'h', reason: 'Discover controls.', nextMemory: 'note\nReading help.', input: 70, output: 24 })
    await decide({ ...observation, screen: 'second screen', memory: result.nextMemory }, request)
    const { model, messages, tools } = JSON.parse(bodies[1])
    expect(model).toBe(MODEL)
    expect(tools[0].function.name).toBe('play_turn')
    expect(messages).toHaveLength(2)
    expect(messages[1].content).toContain(result.nextMemory)
    expect(messages[1].content).toContain('second screen')
    expect(bodies[1]).not.toContain('first screen')
    expect(bodies[1]).not.toContain('Discover controls.')
})

test('multiple calls cause one fresh constrained retry, without applying the first memory change', async () => {
    let count = 0
    const request = (async (_: string, init: RequestInit) => {
        if (++count === 1) return reply({ tool_calls: [call, call] })
        const body = JSON.parse(String(init.body))
        expect(body.format.properties.key.enum).toEqual(observation.keys)
        expect(body.tools).toBeUndefined()
        return reply({ content: JSON.stringify({ key: 'ArrowUp', reason: 'Explore north.' }) })
    }) as typeof fetch
    const result = await decide(observation, request)
    expect(result).toEqual({ key: 'ArrowUp', reason: 'Explore north.', nextMemory: 'note', input: 140, output: 48 })
    expect(count).toBe(2)
})

test('invalid keys and aborted decisions never yield an action', async () => {
    let count = 0
    const request = (async () => {
        count++
        return reply({ content: JSON.stringify({ key: 'Control+c', reason: 'Quit.' }) })
    }) as typeof fetch
    await expect(decide(observation, request)).rejects.toThrow('single key')
    await expect(decide({ ...observation, signal: AbortSignal.abort(new Error('Stopped')) }, request)).rejects.toThrow('Stopped')
    expect(count).toBe(2)
})

test('only the last 20 keypresses and reasons appear, oldest first, including ineffective moves', async () => {
    const activity = Array.from({ length: 21 }, (_, i) => ({
        turn: 0, key: 'ArrowUp', changed: i === 20, reason: `Attempt #${21 - i}.`,
    }))
    const request = (async (_: string, init: RequestInit) => {
        const { messages } = JSON.parse(String(init.body))
        const lines = messages[1].content.split('\n').filter((s: string) => s.startsWith('T0 '))
        expect(lines).toHaveLength(20)
        expect(lines[0]).toBe('T0 ArrowUp [NO CHANGE] Attempt #2.')
        expect(lines.at(-1)).toBe('T0 ArrowUp [NO CHANGE] Attempt #21.')
        return reply({ tool_calls: [call] })
    }) as typeof fetch
    await decide({ ...observation, activity }, request)
    expect(activity[0].reason).toBe('Attempt #21.')
})
