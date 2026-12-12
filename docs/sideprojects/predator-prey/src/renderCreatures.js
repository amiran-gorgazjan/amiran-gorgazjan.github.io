const rabbitColor = '#a8ddff';
const predatorColor = '#ffc17a';
const lineageColors = ['#7df1c0', '#dbb2ff', '#ffd473', '#ffa2b8', '#9cd0ff', '#ddd6a2'];
const lineageShapes = ['square', 'triangle', 'circle'];

function lineageStyle(id) {
    return {
        color: lineageColors[(id - 1) % lineageColors.length],
        shape: lineageShapes[(id - 1) % lineageShapes.length],
    };
}

const animalPixelsPerCell = 3;
const markerPadding = 2;
const markerPatterns = {
    circle: ['010', '111', '010'],
    square: ['111', '111', '111'],
    triangle: ['010', '010', '111'],
    diamond: ['00100', '01110', '11111', '01110', '00100'],
};

class CreatureRenderer {
    constructor(ctx, { width, height }) {
        this.ctx = ctx;
        ctx.canvas.width = width * animalPixelsPerCell;
        ctx.canvas.height = height * animalPixelsPerCell;
        this.image = ctx.createImageData(ctx.canvas.width + 2 * markerPadding, ctx.canvas.height + 2 * markerPadding);
        this.pixels = new Uint32Array(this.image.data.buffer);
        this.cellWidth = width;
        this.stride = this.image.width;
        this.top = this.image.height;
        this.bottom = 0;
        this.offsets = {};

        for (const [shape, pattern] of Object.entries(markerPatterns)) {
            const center = Math.floor(pattern.length / 2);
            const offsets = [];
            for (const [y, row] of pattern.entries()) {
                for (const [x, pixel] of [...row].entries()) {
                    if (pixel === '1') {
                        offsets.push((y - center) * this.stride + x - center);
                    }
                }
            }
            this.offsets[shape] = offsets;
        }

        this.rabbit = this.marker(rabbitColor, 'circle');
        this.faintRabbit = this.marker(rabbitColor, 'circle', 52);
        this.fox = this.marker(predatorColor, 'diamond');
        this.faintFox = this.marker(predatorColor, 'diamond', 89);
        this.lineages = lineageColors.map((_, index) => {
            const { color, shape } = lineageStyle(index + 1);
            return this.marker(color, shape);
        });
    }

    marker(color, shape, opacity = 255) {
        const rgb = Number.parseInt(color.slice(1), 16);
        const pixel = packPixel(rgb >> 16, (rgb >> 8) & 255, rgb & 255, opacity);
        return { pixel, offsets: this.offsets[shape] };
    }

    drawAnimals(animals, markerFor, faint = false) {
        const { stride, cellWidth, pixels } = this;
        const center = markerPadding + Math.floor(animalPixelsPerCell / 2);
        let top = this.top, bottom = this.bottom;
        for (let i = 0; i < animals.length; i++) {
            const animal = animals[i];
            const cell = animals.cells?.[i];
            const x = animal ? animal.x : cell % cellWidth;
            const y = animal ? animal.y : Math.floor(cell / cellWidth);
            const id = animal ? animal.lineageId : animals.lineages?.[i];
            const marker = markerFor(id);
            if (!marker) {
                continue;
            }

            // Padding keeps every stamp within the buffer, including at the map edges.
            const row = y * animalPixelsPerCell + center;
            top = Math.min(top, row - markerPadding);
            bottom = Math.max(bottom, row + markerPadding + 1);
            const origin = row * stride + x * animalPixelsPerCell + center;
            const offsets = marker.offsets;
            for (let j = 0; j < offsets.length; j++) {
                const index = origin + offsets[j];
                if (!faint || pixels[index] === 0) {
                    pixels[index] = marker.pixel;
                }
            }
        }
        this.top = top;
        this.bottom = bottom;
    }

    render({ rabbits, wolves }, { selectedLineageId, inspected }) {
        // Clear last frame's stamps. Upload the union of old and new rows so
        // moves, deaths and visibility changes cannot leave ghost pixels.
        const { ctx, top, bottom, stride } = this;
        this.pixels.fill(0, top * stride, bottom * stride);
        this.top = this.image.height;
        this.bottom = 0;
        if (settings.showWolves.value) {
            const marker = selectedLineageId ? this.faintFox : this.fox;
            this.drawAnimals(wolves, () => marker);
        }
        if (settings.showRabbits.value) {
            if (selectedLineageId) {
                const marker = this.lineages[(selectedLineageId - 1) % this.lineages.length];
                this.drawAnimals(rabbits, id => id === selectedLineageId ? null : this.faintRabbit, true);
                this.drawAnimals(rabbits, id => id === selectedLineageId ? marker : null);
            } else {
                this.drawAnimals(rabbits, id => id ? this.lineages[(id - 1) % this.lineages.length] : this.rabbit);
            }
        }

        if (inspected) {
            // The inspection ring extends beyond the animal stamp.
            this.top = 0;
            this.bottom = this.image.height;
        }
        const start = Math.min(top, this.top);
        const end = Math.max(bottom, this.bottom);
        if (start < end) {
            ctx.putImageData(this.image, -markerPadding, -markerPadding, 0, start, stride, end - start);
        }
        if (inspected) {
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc((inspected.x + 0.5) * animalPixelsPerCell, (inspected.y + 0.5) * animalPixelsPerCell, 5, 0, Math.PI * 2);
            ctx.stroke();
        }
    }
}
