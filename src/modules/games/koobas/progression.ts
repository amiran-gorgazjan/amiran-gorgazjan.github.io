export const floorsPerBiome = 3
export const biomes = ['Limestone', 'Glowroot', 'Amethyst', 'Foundry', 'Sunspire'] as const
export const lastFloor = biomes.length * floorsPerBiome

export function biomeIndex(floor: number) {
    return Math.floor((floor - 1) / floorsPerBiome)
}

export function endsBiome(floor: number) {
    return floor % floorsPerBiome === 0
}

// Total HP × attack across all spawns. The boss has its own encounter.
export function threatBudget(opening: number, floor: number) {
    return opening + Math.round(3 * opening * (floor - 1) / (lastFloor - 2))
}
