import { characterIds, characters, species, type Character, type Kind } from './entities'
import { items, itemNames } from './items'
import { dailySeed, journal, unlocked, type Result } from './records'
import { sourceName } from './view'
import { createWindow, type WindowEntry } from './window'

export function parseLaunch(params: string[]) {
    const daily = params[0] === '--daily'
    if (daily && params.length === 1) return { seed: dailySeed(), daily, choose: false }
    let seed: number | undefined
    let choose = params.length === 0
    for (let i = 0; i < params.length; i++) {
        if (params[i] === '--start' && !choose) choose = true
        else if (params[i] === '--seed' && seed === undefined) {
            const value = params[++i]
            if (!/^\d+$/.test(value) || Number(value) > 0xffffffff) return 'koobas: invalid seed'
            seed = Number(value)
        } else return 'koobas: invalid arguments'
    }
    return { seed, daily, choose }
}

function quantity(count: number, noun: string) {
    return count + ' ' + noun + (count === 1 ? '' : 's')
}

function resultLine(result: Result) {
    const { score, outcome, floor, turn, kills, seed, daily, character } = result
    const end = outcome === 'escaped' ? 'Surface' : outcome === 'quit' ? 'Quit' : sourceName(outcome)
    const points = outcome === 'quit' ? '–' : String(score)
    return `${points.padStart(4)}  ${end} · F${floor} · T${turn} · ${quantity(kills, 'kill')} · ${characters[character].name} · ${daily ? 'Daily' : 'Seed'} ${seed}`
}

export function recordsText(command: string) {
    const { bestiary, history, scores, daily, wins } = journal.records
    switch (command) {
        case '--bestiary':
            return ['Bestiary', ...(Object.keys(species) as Kind[]).map(kind => {
                const { glyph, name } = species[kind]
                const kills = bestiary[kind]
                return kills === undefined ? '?  Unencountered creature' : `${glyph}  ${name.padEnd(12)} ${quantity(kills, 'kill')}`
            })].join('\n')
        case '--history':
            if (!history.length) return 'Run history · –'
            return ['Run history', ...history.map(result => {
                const gear = result.gear.map(id => items[id].name)
                return resultLine(result) + '\n      ' + [`${result.gold} gold`, ...gear].join(' · ')
            })].join('\n')
        case '--scores':
            return [
                `High scores · ${quantity(wins, 'escape')}`,
                ...scores.map(resultLine),
                daily?.seed === dailySeed() ? 'Today · ' + resultLine(daily) : 'Today · –',
            ].join('\n')
        case '--help':
            return 'koobas [--seed N] [--start]\nkoobas --daily\nkoobas --scores | --history | --bestiary'
    }
}

export function chooseCharacter(terminal: HTMLElement) {
    return new Promise<Character | undefined>(resolve => {
        function finish(character?: Character) {
            terminal.removeEventListener('keydown', onKey)
            picker.destroy()
            resolve(character)
        }
        function onKey(event: KeyboardEvent) {
            if (event.ctrlKey && event.key.toLowerCase() === 'c') {
                event.preventDefault()
                finish()
            }
        }
        const menu = characterIds.map((id): WindowEntry => {
            const kit = characters[id]
            const available = unlocked(id, journal.records)
            const gear: string[] = kit.weapon ? [items[kit.weapon].name] : []
            for (const item of itemNames) {
                const count = kit.supplies[item]
                if (count) gear.push(items[item].name + (count > 1 ? ` ×${count}` : ''))
            }
            return {
                id, label: available ? kit.name : '?', value: available ? `HP ${kit.health}` : 'Locked',
                detail: available ? [`Sight ${kit.visibility}`, ...gear].map(text => ({ text })) : [],
                actions: [{ key: ' ', label: 'Space Start', disabled: !available, run: () => finish(id) }],
            }
        })
        const picker = createWindow(terminal, 'Koobas', [{ title: 'Character', rows: [], menu }], [
            { key: 'Escape', label: 'Esc Shell', run: () => finish() },
        ])
        terminal.addEventListener('keydown', onKey)
        picker.toggle()
    })
}
