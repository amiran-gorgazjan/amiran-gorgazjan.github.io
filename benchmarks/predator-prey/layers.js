// Both variants reuse two canvases per size, as the live demo does.
const canvases = new Map();
function canvasLayers(width, height) {
    if (!canvases.has(width)) {
        const pair = [TerrainRenderer, CreatureRenderer].map(Type => {
            const canvas = document.createElement('canvas');
            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            const renderer = Type === TerrainRenderer
                ? new Type(ctx, width, height)
                : new Type(ctx, { width, height });
            return {
                render: (world, tones) => renderer.render(world, Type === TerrainRenderer ? tones : {}),
                sync: () => ctx.getImageData(0, 0, 1, 1),
                pixels: () => new Uint32Array(ctx.getImageData(0, 0, canvas.width, canvas.height).data.buffer),
            };
        });
        canvases.set(width, pair);
    }
    return canvases.get(width);
}

const webglCanvases = new Map();
function liveLayersForTest(width, height) {
    if (!webglCanvases.has(width)) {
        const layers = [createWebGLTerrain(), createWebGLAnimals()];
        for (const layer of layers) {
            layer.resize(width, height);
            const { canvas } = layer;
            const gl = canvas.getContext('webgl2');
            const ext = gl.getExtension('WEBGL_debug_renderer_info');
            globalThis.renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
            const pixel = new Uint8Array(4);
            layer.sync = () => gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
            layer.pixels = () => {
                const { width, height } = canvas;
                const bytes = new Uint8Array(width * height * 4);
                gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
                if (gl.getError() || gl.isContextLost()) throw Error('WebGL readback failed');
                const bottomUp = new Uint32Array(bytes.buffer);
                const result = new Uint32Array(width * height);
                for (let y = 0; y < height; y++) {
                    result.set(bottomUp.subarray(y * width, (y + 1) * width), (height - y - 1) * width);
                }
                return result;
            };
        }
        webglCanvases.set(width, layers);
    }
    return webglCanvases.get(width);
}
