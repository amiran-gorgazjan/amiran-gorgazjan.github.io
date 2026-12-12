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
    // Keep sparse grass bright and shift denser growth toward yellow-green.
    const fraction = tone / 254;
    const brightness = fraction ** 0.22;
    const yellowShift = Math.cbrt(fraction);
    const red = 19 + (12 + 121 * yellowShift) * brightness;
    const green = 27 + 149 * brightness;
    const blue = 24 + (35 - 25 * yellowShift) * brightness;
    return packPixel(red, green, blue);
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
