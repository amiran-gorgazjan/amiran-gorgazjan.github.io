// Preserve the demo's double precision rounding. The shader expands each
// 16-bit tone to its palette color. Sampling ticks already have the tones.
function exactTerrain(width, height) {
    const layer = makeLayer(width, height, fullscreen, `
        uniform vec2 size;
        uniform highp usampler2D field;
        uniform sampler2D palette;
        out vec4 color;
        void main() {
            ivec2 cell = ivec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
            int tone = int(texelFetch(field, cell, 0).r);
            color = texelFetch(palette, ivec2(tone & 255, tone >> 8), 0);
        }`);
    const { gl, texture } = layer;
    texture('palette', 0, 256, 33, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(terrainColors.buffer));
    texture('field', 1, width, height, gl.R16UI, gl.RED_INTEGER, gl.UNSIGNED_SHORT, null);
    const field = new Uint16Array(width * height);
    layer.render = ({ grass, toughness }, tones) => {
        if (!tones) {
            const max = settings.maxVegetationEnergy.value;
            for (let x = 0; x < width; x++) {
                const energy = grass[x], trait = toughness[x];
                for (let y = 0; y < height; y++) {
                    field[y * width + x] = grassTone(energy[y], max, trait[y]);
                }
            }
        }
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, width, height, gl.RED_INTEGER, gl.UNSIGNED_SHORT, tones ?? field);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return layer;
}
