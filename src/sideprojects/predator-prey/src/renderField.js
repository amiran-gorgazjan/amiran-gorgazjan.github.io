const barrierTone = 255;
const colorBytes = new Uint8ClampedArray(4);
const packedColor = new Uint32Array(colorBytes.buffer);

function packPixel(red, green, blue, alpha = 255) {
    colorBytes[0] = red;
    colorBytes[1] = green;
    colorBytes[2] = blue;
    colorBytes[3] = alpha;
    return packedColor[0];
}

function grassTone(energy, maxEnergy, toughness) {
    if (energy === grassBarrier) {
        return barrierTone;
    }
    const density = Math.round(254 * Math.min(1, energy / grassCapacity(toughness, maxEnergy)));
    return Math.round(toughness * 32) * 256 + density;
}

const terrainColors = Uint32Array.from({ length: 33 * 256 }, (_, index) => {
    const tone = index % 256;
    const toughness = Math.floor(index / 256) / 32;
    if (tone === barrierTone) {
        return packPixel(106, 112, 122);
    }
    const fraction = tone / 254;
    const brightness = fraction ** 0.22;
    const yellowShift = Math.cbrt(fraction) * (1 - toughness);
    const red = 19 + (12 + 142 * yellowShift) * brightness;
    const green = 27 + (174 - 78 * toughness) * brightness;
    const blue = 24 + (14 + 63 * toughness - 12 * yellowShift) * brightness;
    return packPixel(red, green, blue);
});

class TerrainRenderer {
    constructor(ctx, width, height) {
        this.ctx = ctx;
        this.image = ctx.createImageData(width, height);
        this.pixels = new Uint32Array(this.image.data.buffer);
    }

    render({ grass, toughness }, terrain) {
        const { width, height } = this.image;
        const { pixels } = this;
        if (terrain) {
            for (let i = 0; i < terrain.length; i++) {
                pixels[i] = terrainColors[terrain[i]];
            }
        } else {
            const maxEnergy = settings.maxVegetationEnergy.value;
            for (let x = 0; x < width; x++) {
                const column = grass[x];
                const traits = toughness[x];
                // Undisturbed cells often grow in identical runs.
                let energy = column[0], trait = traits[0];
                let pixel = terrainColors[grassTone(energy, maxEnergy, trait)];
                for (let y = 0; y < height; y++) {
                    if (column[y] !== energy || traits[y] !== trait) {
                        energy = column[y];
                        trait = traits[y];
                        pixel = terrainColors[grassTone(energy, maxEnergy, trait)];
                    }
                    pixels[y * width + x] = pixel;
                }
            }
        }
        this.ctx.putImageData(this.image, 0, 0);
    }
}
