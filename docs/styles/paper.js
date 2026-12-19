// Tile a single sheet of grain. Neighbouring fibres catch light on opposite
// sides, while the finer speckle breaks up even the darkest areas of ink.
(() => {
    const tile = document.createElement('canvas');
    const size = tile.width = tile.height = 512;
    const context = tile.getContext('2d');
    if (!context) return;
    const paper = context.createImageData(size, size);
    const noise = Float32Array.from({ length: size * size }, () => Math.random() - .5);
    const sample = (x, y) => noise[(y & (size - 1)) * size + (x & (size - 1))];
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const fibre = sample(x - 1, y) + sample(x + 1, y)
                - sample(x, y - 1) - sample(x + 2, y - 1);
            const shade = 128 + 155 * sample(x, y) + 60 * fibre;
            const i = (y * size + x) * 4;
            paper.data[i] = paper.data[i + 1] = paper.data[i + 2] = shade;
            paper.data[i + 3] = 255;
        }
    }
    context.putImageData(paper, 0, 0);
    document.documentElement.style.setProperty('--grain', 'url(' + tile.toDataURL() + ')');
})();
