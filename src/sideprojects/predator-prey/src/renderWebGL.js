// The live map uses the same two resolutions as Canvas 2D: one terrain pixel
// per cell and a higher-resolution transparent animal layer.
function createWebGLLayer(vertex, fragment) {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2', {
        antialias: false, preserveDrawingBuffer: true, failIfMajorPerformanceCaveat: true,
    });
    if (!gl) throw Error('WebGL 2 unavailable');
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, '#version 300 es\nprecision highp float;\nprecision highp int;\n' + source);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
        gl.attachShader(program, shader);
        gl.deleteShader(shader);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    gl.disable(gl.DITHER);
    const size = gl.getUniformLocation(program, 'size');

    function resize(width, height) {
        canvas.width = width;
        canvas.height = height;
        gl.viewport(0, 0, width, height);
        gl.uniform2f(size, width, height);
    }

    function texture(name, unit) {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
        gl.uniform1i(gl.getUniformLocation(program, name), unit);
    }
    return { canvas, gl, program, texture, resize };
}

function createWebGLTerrain() {
    const { gl, canvas, program, texture, resize } = createWebGLLayer(`
        void main() {
            vec2 p = vec2(gl_VertexID == 1 ? 3. : -1., gl_VertexID == 2 ? 3. : -1.);
            gl_Position = vec4(p, 0., 1.);
        }`, `
        uniform vec2 size;
        uniform highp sampler2D field;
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
    texture('palette', 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 33, 0, gl.RGBA, gl.UNSIGNED_BYTE,
        new Uint8Array(terrainColors.buffer));
    texture('field', 1);
    const maxEnergy = gl.getUniformLocation(program, 'maxEnergy');
    let field;

    return {
        canvas,
        resize(width, height) {
            resize(width, height);
            // Upload in column order. The shader transposes the texture coordinates.
            field = new Float32Array(2 * width * height);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RG32F, height, width, 0, gl.RG, gl.FLOAT, null);
            if (gl.getError() !== gl.NO_ERROR) throw Error('Cannot allocate WebGL terrain');
        },
        render({ width, height, grass, toughness }) {
            let i = 0;
            for (let x = 0; x < width; x++) {
                const energy = grass[x], trait = toughness[x];
                for (let y = 0; y < height; y++) {
                    field[i++] = energy[y];
                    field[i++] = trait[y];
                }
            }
            gl.uniform1f(maxEnergy, settings.maxVegetationEnergy.value);
            gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, height, width, gl.RG, gl.FLOAT, field);
            gl.drawArrays(gl.TRIANGLES, 0, 3);
        },
    };
}

function createWebGLAnimals() {
    // Pack the very same marker patterns as Canvas 2D into a vertical sprite strip.
    const markers = [{ color: predatorColor, shape: 'diamond' }, { color: rabbitColor, shape: 'circle' },
        ...lineageColors.map((_, i) => lineageStyle(i + 1))];
    const side = markerPatterns.diamond.length;
    const sprites = new Uint8Array(side * side * markers.length * 4);
    markers.forEach(({ color, shape }, index) => {
        const pattern = markerPatterns[shape];
        const rgb = Number.parseInt(color.slice(1), 16);
        const inset = (side - pattern.length) / 2;
        for (const [y, row] of pattern.entries()) {
            for (let x = 0; x < row.length; x++) {
                if (row[x] === '0') continue;
                const pixel = (index * side + y + inset) * side + x + inset;
                sprites.set([rgb >> 16, (rgb >> 8) & 255, rgb & 255, 255], pixel * 4);
            }
        }
    });
    const { canvas, gl, texture, resize } = createWebGLLayer(`
        uniform vec2 size;
        layout(location=0) in vec3 position;
        flat out int style;
        void main() {
            vec2 center = (position.xy + 0.5) * ${animalPixelsPerCell}.;
            gl_Position = vec4((2. * center / size - 1.) * vec2(1., -1.), 0., 1.);
            style = int(position.z);
            gl_PointSize = ${side}.;
        }`, `
        uniform sampler2D sprites;
        flat in int style;
        out vec4 color;
        void main() {
            ivec2 p = ivec2(gl_PointCoord * ${side}.);
            color = texelFetch(sprites, p + ivec2(0, style * ${side}), 0);
            if (color.a == 0.) discard;
        }`);
    if (gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] < side) throw Error('WebGL points too small');
    texture('sprites', 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, side, side * markers.length, 0, gl.RGBA, gl.UNSIGNED_BYTE, sprites);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(0);
    let vertices;

    return {
        canvas,
        resize(width, height) {
            resize(animalPixelsPerCell * width, animalPixelsPerCell * height);
            vertices = new Float32Array(6 * width * height);
            gl.bufferData(gl.ARRAY_BUFFER, vertices.byteLength, gl.DYNAMIC_DRAW);
            if (gl.getError() !== gl.NO_ERROR) throw Error('Cannot allocate WebGL animal buffer');
        },
        render({ wolves, rabbits }) {
            let i = 0;
            if (settings.showWolves.value) {
                for (const fox of wolves) {
                    vertices[i++] = fox.x;
                    vertices[i++] = fox.y;
                    vertices[i++] = 0;
                }
            }
            if (settings.showRabbits.value) {
                for (const rabbit of rabbits) {
                    vertices[i++] = rabbit.x;
                    vertices[i++] = rabbit.y;
                    vertices[i++] = rabbit.lineageId ? 2 + (rabbit.lineageId - 1) % lineageColors.length : 1;
                }
            }
            gl.clear(gl.COLOR_BUFFER_BIT);
            if (i) {
                gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices, 0, i);
                gl.drawArrays(gl.POINTS, 0, i / 3);
            }
        },
    };
}
