import { renderScore, sampleRate } from './chip'
import { death, floors, title, victory } from './score'

export type Cue = 'menu' | 'death' | 'victory' | number
export type Track = ReturnType<typeof renderScore> & { cue: Cue, sampleRate: number, loop: boolean }

// Render away from input and animation. Only the current track stays in memory.
self.onmessage = ({ data: cue }: MessageEvent<Cue>) => {
    const score = typeof cue === 'number' ? floors[cue - 1] : { menu: title, death, victory }[cue]
    const { left, right } = renderScore(score)
    const track: Track = { cue, sampleRate, loop: !score.ending, left, right }
    self.postMessage(track, { transfer: [left.buffer, right.buffer] })
}
