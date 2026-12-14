import type { Player } from './entities'
import type { Background } from './text-grid'

export function healthState({ health, maxHealth }: Player) {
    if (health < 3) return 'critical'
    // A single wraith hit or Golem slam can still be lethal at 3 HP.
    return health <= 3 || health <= maxHealth * .3 ? 'low' : 'healthy'
}

// Discrete shades keep the warning aligned to character boundaries.
const shades = [0, .015, .03, .054, .084, .12, .168, .222, .276, .324, .36]
const colors = shades.map(alpha => alpha ? `rgb(238 9 36 / calc(${alpha} * var(--koobas-beat)))` : undefined)

export const redEdges: Background = (x, y) => {
    const radius = Math.hypot(x, y)
    const band = Math.round((radius - .42) * 14)
    return colors[Math.min(colors.length - 1, Math.max(0, band))]
}
