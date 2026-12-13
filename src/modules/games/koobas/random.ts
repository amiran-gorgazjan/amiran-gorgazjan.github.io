// Mulberry32 at a given draw, so combat never advances the map generator.
export function randomAt(seed: number, draw: number) {
    const state = (seed + Math.imul(draw + 1, 0x6d2b79f5)) >>> 0
    let t = Math.imul(state ^ (state >>> 15), state | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}
