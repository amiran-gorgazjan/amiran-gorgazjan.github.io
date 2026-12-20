import * as T from 'three';
import { random, wet, storageCapacity } from './world.js';
import { batch } from './land.js';
const V = T.Vector3,
    pi = Math.PI;
const boxGeo = new T.BoxGeometry().toNonIndexed(),
    coneGeo = new T.ConeGeometry(0.5, 1, 7).toNonIndexed(),
    cylinderGeo = new T.CylinderGeometry(0.5, 0.5, 1, 8).toNonIndexed(),
    rockGeo = new T.DodecahedronGeometry(0.5);
const white = '#fffbee',
    brown = '#85513c',
    ink = '#294658',
    red = '#eb6241',
    yellow = '#ffbd47';
export function models(w, surfaces, material, overlay) {
    const group = new T.Group(),
        rotors = [];
    let target = batch(),
        rand;
    const staticBatch = target;
    const mat = new T.Matrix4(),
        q = new T.Quaternion(),
        v = new V();
    function shape(geo, color, x, y, z, width, height, depth, rz = 0, ry = 0, rx = 0) {
        q.setFromEuler(new T.Euler(rx, ry, rz, 'YXZ'));
        mat.compose(new V(x, y, z), q, new V(width, height, depth));
        const points = geo.attributes.position;
        const col = new T.Color(color);
        for (let i = 0; i < points.count; i++) {
            v.fromBufferAttribute(points, i).applyMatrix4(mat);
            target.positions.push(v.x, v.y, v.z);
            target.colors.push(col.r, col.g, col.b);
        }
    }
    const box = (...args) => shape(boxGeo, ...args);
    function rotor(x, y, z, scale, wheel = false) {
        target = batch();
        if (wheel) {
            for (let i = 0; i < 10; i++) {
                const a = (i * pi) / 5;
                box(brown, 0.4 * Math.cos(a), 0.4 * Math.sin(a), 0, 0.085, 0.18, 0.36, a);
                box('#553934', 0, 0, 0, 0.8, 0.034, 0.08, a);
            }
        } else {
            for (let i = 0; i < 3; i++) {
                const a = (i * 2 * pi) / 3;
                box(white, -0.5 * Math.sin(a), 0.5 * Math.cos(a), 0, 0.09, 1, 0.05, a);
                box(red, -0.94 * Math.sin(a), 0.94 * Math.cos(a), 0, 0.092, 0.11, 0.053, a);
            }
            shape(rockGeo, white, 0, 0, 0.05, 0.24, 0.24, 0.22);
        }
        const obj = target.mesh(material);
        obj.position.set(x, y, z);
        obj.scale.setScalar(scale);
        obj.rotation.z = rand() * pi;
        obj.castShadow = true;
        group.add(obj);
        rotors.push({ obj, wheel });
        target = staticBatch;
    }
    function house(x, y, z, s, tall = 0) {
        const h = s * 0.8 + tall;
        box(white, x, y + h / 2 - 0.055, z, s, h + 0.11, s * 0.88);
        if (!tall) {
            for (const d of [-1, 1])
                box(red, x + d * s * 0.27, y + h + s * 0.175, z, s * 0.73, s * 0.11, s * 1.1, -d * 0.61);
            box(brown, x + s * 0.25, y + h + s * 0.29, z - 0.15 * s, s * 0.15, s * 0.47, s * 0.17);
        } else box(ink, x, y + h, z, s * 1.06, 0.08, s * 0.96);
        for (let j = 0.24 * s; j < h; j += 0.55 * s)
            for (const d of [-1, 1]) {
                box(
                    j > 0.4 ? yellow : ink,
                    x + d * 0.23 * s,
                    y + j,
                    z + s * 0.445,
                    s * 0.21,
                    s * 0.26,
                    0.03,
                );
                box(ink, x + 0.5 * s, y + j, z + d * 0.2 * s, 0.03, s * 0.26, s * 0.19);
            }
    }
    const autumn = Math.floor(w.t / 144) % 4 === 2;
    for (const a of w.tiles) {
        // Clearing one site must leave all other trees in place.
        rand = random(w.seed + 9 + Math.imul(a.i, 65537));
        const { x, z, type } = a,
            { center, height } = surfaces[a.i],
            y = center.y;
        if (surfaces[a.i].field) {
            for (let j = -3; j <= 3; j++) {
                const dx = j * 0.185;
                for (let k = -3; k <= 3; k++) {
                    const dz = k * 0.17;
                    if (Math.hypot(dx, dz) > 0.73) continue;
                    const Y = height(x + dx, z + dz);
                    box(
                        '#f9e39b',
                        x + dx,
                        Y + 0.016,
                        z + dz,
                        0.052,
                        0.04,
                        0.166,
                        0,
                        0,
                        Math.atan(
                            (height(x + dx, z + dz - 0.08) - height(x + dx, z + dz + 0.08)) / 0.16,
                        ),
                    );
                }
            }
        } else if (!type && !wet(a)) {
            const grove = Math.cos(x * 0.8 + z * 0.55) + Math.sin(z * 1.2 - x * 0.26);
            const count = grove > 0.38 ? 6 : grove > -0.1 ? 2 : rand() > 0.81 ? 1 : 0;
            for (let j = 0; j < count; j++) {
                const ang = rand() * pi * 2,
                    d = Math.sqrt(rand()) * 0.77;
                const X = x + d * Math.cos(ang),
                    Z = z + d * Math.sin(ang),
                    Y = height(X, Z),
                    s = 0.49 + rand() * 0.66;
                if (Y > 5.45 || rand() < 0.08) {
                    if (rand() < 0.38) shape(rockGeo, '#a1a99c', X, Y, Z, 0.54 * s, 0.55 * s, 0.61 * s);
                    continue;
                }
                box(brown, X, Y + 0.16 * s, Z, 0.09 * s, 0.46 * s, 0.09 * s);
                const tint = rand();
                if (tint < 0.76) {
                    shape(
                        coneGeo,
                        tint > 0.43 ? '#156353' : '#21775b',
                        X,
                        Y + 0.51 * s,
                        Z,
                        0.64 * s,
                        0.81 * s,
                        0.64 * s,
                    );
                    shape(
                        coneGeo,
                        tint > 0.43 ? '#26825a' : '#389860',
                        X,
                        Y + 0.79 * s,
                        Z,
                        0.5 * s,
                        0.74 * s,
                        0.5 * s,
                    );
                } else
                    shape(
                        rockGeo,
                        autumn ? '#eb8a39' : '#77b740',
                        X,
                        Y + 0.5 * s,
                        Z,
                        0.68 * s,
                        0.74 * s,
                        0.68 * s,
                    );
            }
        }
        if (!type) continue;
        if (type === 'town') {
            const high = Math.floor(w.pop / 420);
            for (const [dx, dz, size] of [
                [-0.36, 0.28, 0.48],
                [0.28, 0.32, 0.5],
                [0.32, -0.32, 0.42],
                [-0.28, -0.35, 0.49],
            ]) {
                house(
                    x + dx,
                    height(x + dx, z + dz),
                    z + dz,
                    size,
                    high ? rand() * 0.6 * Math.min(5, high) : 0,
                );
            }
            if (!high)
                shape(
                    coneGeo,
                    ink,
                    x - 0.28,
                    height(x - 0.28, z - 0.35) + 0.97,
                    z - 0.35,
                    0.55,
                    0.92,
                    0.55,
                );
        }
        if (type === 'wind' || type === 'farm') {
            for (const dx of type === 'wind' ? [0] : [-0.46, 0.46]) {
                const s = dx ? 0.84 : 1.16,
                    X = x + dx,
                    Z = z + dx * 0.5,
                    Y = height(X, Z);
                shape(cylinderGeo, '#899591', X, Y, Z, 0.43, 0.32, 0.43);
                shape(cylinderGeo, white, X, Y + s, Z, 0.134 * s, 2.1 * s, 0.134 * s);
                box(white, X, Y + 2 * s, Z, 0.24, 0.22, 0.52);
                rotor(X, Y + 2 * s, Z + 0.29, s);
            }
        }
        if (type === 'solar') {
            for (const dz of [-0.35, 0.02, 0.39]) {
                const Y = height(x, z + dz);
                box(ink, x, Y + 0.1, z + dz, 0.86, 0.27, 0.12);
                box('#e4f3f5', x, Y + 0.27, z + dz, 1.24, 0.05, 0.365, 0, 0, 0.34);
                for (let j = -2; j <= 2; j++)
                    box('#224b92', x + j * 0.24, Y + 0.302, z + dz, 0.218, 0.019, 0.32, 0, 0, 0.34);
            }
        }
        if (type === 'dam') {
            const b = w.tiles[a.next],
                angle = Math.atan2(b.x - x, b.z - z);
            box('#abbab7', x, y - 0.35, z, 1.74, 0.94, 0.39, 0, angle);
            box(white, x, y + 0.14, z, 1.84, 0.12, 0.45, 0, angle);
            for (const d of [-0.58, 0.58])
                box(
                    yellow,
                    x + d * Math.cos(angle),
                    y + 0.24,
                    z - d * Math.sin(angle),
                    0.21,
                    0.28,
                    0.48,
                    0,
                    angle,
                );
        }
        if (type === 'mill') {
            house(x - 0.24, y, z - 0.1, 0.72);
            rotor(x + 0.19, y + 0.21, z + 0.32, 0.94, true);
        }
        if (type === 'pole') {
            box(brown, x, y + 0.64, z, 0.105, 1.5, 0.105);
            box(ink, x, y + 1.33, z, 0.75, 0.083, 0.1);
        }
        if (type === 'battery') {
            box(white, x, y + 0.32, z, 1.09, 0.77, 0.71);
            box(ink, x, y + 0.72, z, 1.1, 0.09, 0.75);
            for (let i = -1; i <= 1; i++)
                box('#36bf91', x + 0.27 * i, y + 0.35, z + 0.36, 0.18, 0.37, 0.025);
        }
        if (type === 'pump') {
            shape(cylinderGeo, white, x, y + 0.23, z, 1.42, 0.65, 1.42);
            const fill = a.energy / storageCapacity(w, a);
            shape(cylinderGeo, '#1197c3', x, y + 0.56, z, 1.23, 0.04 + fill * 0.45, 1.23);
            const b = surfaces[a.lower].center;
            shape(cylinderGeo, '#d7e5df', b.x, b.y + 0.15, b.z, 0.88, 0.34, 0.88);
            shape(cylinderGeo, '#1197c3', b.x, b.y + 0.33, b.z, 0.74, 0.04 + (1 - fill) * 0.45, 0.74);
            const pipe = new T.Mesh(
                new T.TubeGeometry(
                    new T.LineCurve3(center.clone().add(new V(0, 0.27, 0)), b),
                    1,
                    0.08,
                    6,
                ),
                material.clone(),
            );
            pipe.material.vertexColors = false;
            pipe.material.color.set(ink);
            group.add(pipe);
        }
        if (!a.online || (wet(a) && ['solar', 'wind', 'farm', 'town'].includes(a.type))) {
            shape(rockGeo, '#ff5537', x, y + 1.74, z, 0.36, 0.48, 0.36);
        }
        if (a.link >= 0) {
            const b = surfaces[a.link].center;
            const end = new V(b.x, b.y + 1.31, b.z),
                start = new V(x, y + 1.31, z);
            const mid = start.clone().lerp(end, 0.5);
            mid.y -= 0.32;
            const curve = new T.QuadraticBezierCurve3(start, mid, end);
            const wire = new T.Mesh(
                new T.TubeGeometry(curve, 8, overlay ? 0.049 : 0.015, 4),
                new T.MeshBasicMaterial({ color: overlay ? '#fff46b' : '#354d51' }),
            );
            group.add(wire);
        }
        if (type !== 'pole') {
            box(brown, x, y + 0.62, z, 0.056, 1.36, 0.056);
            box(yellow, x, y + 1.31, z, 0.154, 0.105, 0.15);
        }
    }
    const mesh = target.mesh(material);
    mesh.castShadow = true;
    group.add(mesh);
    return { group, rotors };
}
