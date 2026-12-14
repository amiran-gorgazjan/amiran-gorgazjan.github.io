import { mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs'

export const LIMIT = 4096
const directory = '.local/koobas-ai'
const path = directory + '/memory.md'

export function readMemory(): string {
    try {
        return readFileSync(path, 'utf8')
    } catch (error) {
        if ((error as {code?: string}).code !== 'ENOENT') throw error
        mkdirSync(directory, { recursive: true })
        writeFileSync(path, '', { flag: 'wx' })
        return ''
    }
}

export function checkMemory(text: string) {
    if (typeof text !== 'string') throw new Error('Memory must be text.')
    if (text.length > LIMIT) throw new Error(`Memory would use ${text.length}/${LIMIT} characters. Shorten it.`)
    return text
}

export function writeMemory(text: string) {
    checkMemory(text)
    mkdirSync(directory, { recursive: true })
    const temp = path + '.' + crypto.randomUUID()
    writeFileSync(temp, text, { flag: 'wx' })
    try {
        renameSync(temp, path)
    } catch (error) {
        unlinkSync(temp)
        throw error
    }
}

// The controller commits only after validating the entire decision.
export function updateMemory(text: string, change: unknown): string {
    if (change === undefined) return text
    if (!change || typeof change !== 'object' || !('content' in change) || typeof change.content !== 'string'
        || !('operation' in change)) throw new Error('A memory change needs an operation and string content.')
    const { content, operation } = change
    if (operation === 'replace') return checkMemory(content)
    if (operation === 'append') return checkMemory(text + (text && !text.endsWith('\n') ? '\n' : '') + content)
    if (operation !== 'edit') throw new Error('Unknown memory operation.')
    const find = 'find' in change && change.find
    if (typeof find !== 'string' || !find || text.indexOf(find) < 0 || text.indexOf(find) !== text.lastIndexOf(find)) {
        throw new Error('For edit, find must match exactly once in memory.md.')
    }
    return checkMemory(text.replace(find, () => content))
}
