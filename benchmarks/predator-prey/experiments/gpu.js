// WebGL 2 prototype for the two live layers in the benchmark (no UI or replay).
const layers = new Map();
function makeLayer(width, height, vertex, fragment) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true });
    if (!gl) throw Error('WebGL 2 unavailable');
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    globalThis.renderer = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    gl.uniform2f(gl.getUniformLocation(program, 'size'), width, height);
    function texture(name, unit, w, h, internal, format, type, data) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.texImage2D(gl.TEXTURE_2D, 0, internal, w, h, 0, format, type, data);
        gl.uniform1i(gl.getUniformLocation(program, name), unit);
    }
    const pixel = new Uint8Array(4);
    return {
        gl, program, texture,
        sync() {
            gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
        },
        pixels() {
            const bytes = new Uint8Array(width * height * 4);
            gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
            if (gl.getError() || gl.isContextLost()) throw Error('WebGL readback failed');
            const bottomUp = new Uint32Array(bytes.buffer);
            const result = new Uint32Array(width * height);
            for (let y = 0; y < height; y++) {
                result.set(bottomUp.subarray(y * width, (y + 1) * width), (height - y - 1) * width);
            }
            return result;
        },
    };
}

const fullscreen = `
        void main() {
            vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
            gl_Position = vec4(p, 0., 1.);
        }`;

function terrainLayer(width, height) {
    const layer = makeLayer(width, height, fullscreen, `
        uniform vec2 size;
        uniform sampler2D field;
        uniform sampler2D palette;
        uniform float maxEnergy;
        out vec4 color;
        void main() {
            ivec2 cell = ivec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
            vec2 values = texelFetch(field, cell.yx, 0).rg;
            float capacity = maxEnergy * (0.25 + 0.75 * values.y);
            int density = int(floor(254. * min(1., values.x / capacity) + 0.5));
            int trait = int(floor(values.y * 32. + 0.5));
            color = texelFetch(palette, values.x < 0. ? ivec2(255, 0) : ivec2(density, trait), 0);
        }`);
    const { gl, program, texture } = layer;
    texture('palette', 0, 256, 33, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(terrainColors.buffer));
    texture('field', 1, height, width, gl.RG32F, gl.RG, gl.FLOAT, null);
    gl.uniform1f(gl.getUniformLocation(program, 'maxEnergy'), settings.maxVegetationEnergy.value);
    const field = new Float32Array(2 * width * height);
    layer.render = ({ grass, toughness }) => {
        let i = 0;
        for (let x = 0; x < width; x++) {
            const energy = grass[x], trait = toughness[x];
            for (let y = 0; y < height; y++) {
                field[i++] = energy[y];
                field[i++] = trait[y];
            }
        }
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, height, width, gl.RG, gl.FLOAT, field);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    return layer;
}

function animalLayer(width, height) {
    const layer = makeLayer(3 * width, 3 * height, `
        uniform vec2 size;
        layout(location=0) in vec3 position;
        flat out int style;
        void main() {
            vec2 center = (position.xy + 0.5) * 3.;
            gl_Position = vec4((2. * center / size - 1.) * vec2(1., -1.), 0., 1.);
            style = int(position.z);
            gl_PointSize = style == 0 ? 5. : 3.;
        }`, `
        flat in int style;
        uniform sampler2D palette;
        out vec4 color;
        void main() {
            int radius = style == 0 ? 2 : 1;
            ivec2 p = ivec2(gl_PointCoord * float(2 * radius + 1)) - radius;
            if ((style == 0 || style == 1 || (style - 2) % 3 == 2) && abs(p.x) + abs(p.y) > radius) discard;
            if (style >= 2 && (style - 2) % 3 == 1 && p.y != 1 && p.x != 0) discard;
            color = texelFetch(palette, ivec2(style, 0), 0);
        }`);
    const { gl, texture } = layer;
    const colors = [predatorColor, rabbitColor, ...lineageColors];
    const bytes = new Uint8Array(colors.flatMap(c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16)).concat(255)));
    texture('palette', 0, colors.length, 1, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    const vertices = new Float32Array(6 * width * height);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);
    layer.render = ({ wolves, rabbits }) => {
        let i = 0;
        for (const fox of wolves) {
            vertices[i++] = fox.x;
            vertices[i++] = fox.y;
            vertices[i++] = 0;
        }
        for (const rabbit of rabbits) {
            vertices[i++] = rabbit.x;
            vertices[i++] = rabbit.y;
            vertices[i++] = rabbit.lineageId ? 2 + (rabbit.lineageId - 1) % lineageColors.length : 1;
        }
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, i);
        gl.drawArrays(gl.POINTS, 0, i / 3);
    };
    return layer;
}

function gpuLayers(width, height) {
    if (!layers.has(width)) {
        const ground = typeof exactTerrain === 'function' ? exactTerrain : terrainLayer;
        layers.set(width, [ground(width, height), animalLayer(width, height)]);
    }
    return layers.get(width);
}
