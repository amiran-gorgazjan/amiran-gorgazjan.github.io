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
    const root = document.documentElement;
    root.style.setProperty('--grain', 'url(' + tile.toDataURL() + ')');

    if (!CSS.supports('mask-image', 'linear-gradient(black, black)')) return;

    // Sample twice per CSS pixel. Seed the edges so resizing or changing pages
    // never moves the print. Interpolate pressure every 32px, then add fibres.
    const length = 2048;
    let seed = 127;
    const random = () => (seed = seed * 16807 % 2147483647) / 1073741824 - 1;
    const pressure = Array.from({ length: 32 }, random);
    function edge(i) {
        const pos = (i / 64) % pressure.length;
        const t = pos % 1;
        const index = Math.floor(pos);
        const a = pressure[index], b = pressure[(index + 1) % pressure.length];
        const drift = a + (b - a) * t * t * (3 - 2 * t);
        return .4 * drift + .53 * random();
    }

    // A solid fill only needs a 1px fringe. A 1px rule gets space on both
    // sides and independent edges so its thickness can vary along its length.
    function mask(type, direction) {
        const vertical = direction === 'v';
        const rule = type === 'rule';
        const depth = rule ? 6 : 2;
        tile.width = vertical ? depth : length;
        tile.height = vertical ? length : depth;
        const pixels = context.createImageData(tile.width, tile.height);
        for (let i = 0; i < length; i++) {
            const start = rule ? 2 + edge(i) * 1.15 : 1.26 + edge(i) * 2;
            const end = rule ? 4 + edge(i + 731) * 1.15 : depth;
            for (let j = 0; j < depth; j++) {
                const offset = vertical ? i * depth + j : j * length + i;
                const coverage = Math.min(j + 1, end) - Math.max(j, start);
                pixels.data[4 * offset + 3] = 255 * Math.max(0, coverage);
            }
        }
        context.putImageData(pixels, 0, 0);
        root.style.setProperty('--' + type + '-' + direction, 'url(' + tile.toDataURL() + ')');
    }
    for (const direction of ['h', 'v']) {
        mask('bleed', direction);
        mask('rule', direction);
    }
    root.classList.add('ink-masks');
})();
