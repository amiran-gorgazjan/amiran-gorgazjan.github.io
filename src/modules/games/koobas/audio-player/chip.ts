import type { Score } from './score'

export const sampleRate = 22050
const pitch: Record<string, number> = { C: 60, D: 62, E: 64, F: 65, G: 67, A: 69, B: 71 }
const signature: Record<Score['key'], Record<string, number>> = {
    Ddor: {}, Gmix: {}, Am: {}, Em: { F: 1 }, Dm: { B: -1 }, D: { F: 1, C: 1 },
}

type Voice = 'lead' | 'pluck' | 'bass'
type Note = { start: number, length: number, midi: number }

// Only the ABC subset in score.ts. Count in sixteenths so a bar always
// lands on an exact tick, even at tempos with fractional samples per beat.
export function readVoice(score: Score, voice: Voice) {
    const notes: Note[] = []
    const ticks = score.meter === '4/4' ? 16 : 12
    const bars = score[voice].split('|')
    for (const [bar, music] of bars.entries()) {
        const accidentals = new Map<string, number>()
        const line = music.replace(/\s/g, '')
        const token = /(\^?)([A-Ga-gz])(,*)(\d+|\/)?/y
        let tick = 0
        while (token.lastIndex < line.length) {
            const match = token.exec(line)
            if (!match) throw Error(`${score.title}: invalid ${voice} bar ${bar + 1}`)
            const [, sharp, name, commas, duration] = match
            const length = duration === '/' ? 1 : 2 * Number(duration ?? 1)
            if (name !== 'z') {
                const letter = name.toUpperCase()
                if (sharp) accidentals.set(name + commas, 1)
                const offset = accidentals.get(name + commas) ?? signature[score.key][letter] ?? 0
                const midi = pitch[letter] + (letter === name ? 0 : 12) - 12 * commas.length + offset
                notes.push({ start: bar * ticks + tick, length, midi })
            }
            tick += length
        }
        if (tick !== ticks) throw Error(`${score.title}: ${voice} bar ${bar + 1} has ${tick}/16`)
    }
    return { notes, ticks: bars.length * ticks }
}

function triangle(phase: number) {
    return (Math.abs(Math.floor(phase * 32) - 15.5) - 8) / 7.5
}

// Average across both edges of the pulse to tame aliasing on high notes.
function pulse(phase: number, step: number, width: number) {
    if (phase < step) return phase / step - width
    if (phase < width) return 1 - width
    if (phase < width + step) return 1 - (phase - width) / step - width
    return -width
}

function playNote(out: Float32Array, voice: Voice, note: Note, tick: number, width: number) {
    const start = Math.round(note.start * tick)
    const length = Math.floor(note.length * tick * (voice === 'bass' ? .92 : .96))
    const speed = 440 * 2 ** ((note.midi - 69) / 12) / sampleRate
    const lead = voice === 'lead'
    const bass = voice === 'bass'
    const accent = note.start % 4 === 0 ? 1 : .87
    const volume = accent * (bass ? .36 : lead ? .48 : .33)
    const sustain = bass ? .66 : lead ? .46 : .06
    const decay = lead ? .99944 : bass ? .999 : .9988
    let phase = 0, level = 1, filtered = 0
    for (let i = 0; i < length; i++) {
        const vibrato = lead && i > 3800 ? .004 * Math.sin((i - 3800) * .00145) : 0
        const wave = bass ? triangle(phase) : pulse(phase, speed, lead ? width : .25)
        phase += speed * (1 + vibrato)
        if (phase >= 1) phase--
        filtered += (wave - filtered) * (lead ? .55 : .4)
        const envelope = Math.min(1, i / 90, (length - i) / 360) * level
        out[start + i] += filtered * volume * envelope
        level += (sustain - level) * (1 - decay)
    }
}

function percussion(out: Float32Array, pattern: string, tick: number) {
    let noise = 1
    for (let n = 0; n * tick < out.length; n++) {
        const hit = pattern[n % pattern.length]
        if (hit === '.') continue
        const kick = hit === 'K', snare = hit === 'S'
        const start = Math.round(n * tick)
        const duration = Math.min(out.length - start, kick ? 3500 : snare ? 2700 : hit === 'o' ? 2200 : 850)
        let phase = 0, step = .008, level = kick ? .49 : snare ? .21 : .08
        for (let i = 0; i < duration; i++) {
            // A 15-bit shift register runs at half rate for the snare.
            if (!snare || i % 2 === 0) noise = (noise >> 1) | (((noise ^ (noise >> 1)) & 1) << 14)
            const bit = noise & 1 ? 1 : -1
            const sound = kick ? triangle(phase) : snare ? bit * .7 + triangle(phase) * .5 : bit
            out[start + i] += level * sound * Math.min(1, i / 25)
            phase = (phase + step) % 1
            if (kick) step += (.0023 - step) * .003
            level *= 1 - 5 / duration
        }
    }
}

export function renderScore(score: Score) {
    const tick = sampleRate * 15 / score.bpm
    const lead = readVoice(score, 'lead')
    const length = Math.round(lead.ticks * tick)
    const melody = new Float32Array(length)
    const backing = new Float32Array(length)
    const width = score.bpm >= 140 ? .25 : .5
    for (const note of lead.notes) playNote(melody, 'lead', note, tick, width)
    for (const voice of ['pluck', 'bass'] as const) {
        const part = readVoice(score, voice)
        if (part.ticks !== lead.ticks) throw Error(`${score.title}: mismatched ${voice} length`)
        for (const note of part.notes) playNote(backing, voice, note, tick, width)
    }
    if (score.drums) percussion(backing, score.drums.join(''), tick)

    // The echoes cross the loop point. Endings ring out once into silence.
    const delay = Math.round(tick * 3)
    const left = new Float32Array(length + (score.ending ? 2 * delay : 0))
    const right = new Float32Array(left.length)
    const echo = (i: number) => score.ending ? (melody[i] ?? 0) : melody[(i + length) % length]
    for (let i = 0; i < left.length; i++) {
        const dry = i < length ? backing[i] + melody[i] : 0
        const first = echo(i - delay)
        const second = echo(i - 2 * delay)
        left[i] = dry + .09 * first + .14 * second
        right[i] = dry + .26 * first + .04 * second
    }
    return { left, right }
}
