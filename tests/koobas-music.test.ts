import { expect, test } from 'bun:test'
import { readVoice, renderScore, sampleRate } from '../src/modules/games/koobas/audio-player/chip'
import { title, floors, victory, death } from '../src/modules/games/koobas/audio-player/score'
import { biomes } from '../src/modules/games/koobas/progression'

test('the opening motif resolves in D major at the surface', () => {
    const motif = (score: typeof title) => readVoice(score, 'lead').notes.slice(0, 4)
    expect(motif(title).map(note => note.midi)).toEqual([69, 74, 76, 72])
    expect(motif(victory).map(note => note.midi)).toEqual([69, 74, 76, 73])
    expect(motif(title).map(note => note.start)).toEqual([0, 4, 6, 10])
})

test('there is one looping theme per biome and two one-shot endings', () => {
    expect(floors).toHaveLength(biomes.length)
    expect([title, ...floors].some(score => score.ending)).toBe(false)
    expect(death.ending && victory.ending).toBe(true)
})

for (const score of [title, ...floors, death, victory]) {
    test(score.title + ' keeps time and has a clean loop or tail', () => {
        const { ticks } = readVoice(score, 'lead')
        for (const voice of ['pluck', 'bass'] as const) {
            expect(readVoice(score, voice).ticks).toBe(ticks)
        }
        for (const bar of score.drums ?? []) {
            expect(bar).toHaveLength(score.meter === '4/4' ? 16 : 12)
            expect(bar).toMatch(/^[KSh.o]+$/)
        }
        const { left, right } = renderScore(score)
        const samples = Math.round(ticks * sampleRate * 15 / score.bpm)
        for (const channel of [left, right]) {
            if (score.ending) expect(channel.length).toBeGreaterThan(samples)
            else expect(channel.length).toBe(samples)
            expect(Math.abs(channel.at(-1)! - channel[0])).toBeLessThan(.01)
            let peak = 0
            for (const value of channel) peak = Math.max(peak, Math.abs(value))
            expect(peak).toBeGreaterThan(.1)
            expect(peak * .2).toBeLessThan(1)
        }
    })
}
