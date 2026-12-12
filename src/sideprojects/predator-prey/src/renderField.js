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

function grassTone(energy, maxEnergy) {
    if (energy === null) {
        return barrierTone;
    }
    return Math.round(254 * Math.min(1, energy / maxEnergy));
}

const terrainColors = Uint32Array.from({ length: 256 }, (_, tone) => {
    if (tone === barrierTone) {
        return packPixel(106, 112, 122);
    }
    // Give low-energy grass more contrast against fully grazed cells.
    const brightness = (tone / 254) ** 0.22;
    return packPixel(19 + 55 * brightness, 27 + 149 * brightness, 24 + 14 * brightness);
});

class TerrainRenderer {
    constructor(ctx, width, height) {
        this.ctx = ctx;
        this.image = ctx.createImageData(width, height);
        this.pixels = new Uint32Array(this.image.data.buffer);
    }

    render(grass, terrain) {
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
                for (let y = 0; y < height; y++) {
                    pixels[y * width + x] = terrainColors[grassTone(column[y], maxEnergy)];
                }
            }
        }
        this.ctx.putImageData(this.image, 0, 0);
    }
}
