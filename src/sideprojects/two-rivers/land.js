import * as T from 'three';
import { clamp, random, rows, wet, discharge } from './world.js';
const V = T.Vector3;
export function batch() {
    const positions = [],
        colors = [];
    function tri(a, b, c, color) {
        const col = new T.Color(color);
        for (const p of [a, b, c]) {
            positions.push(p.x, p.y, p.z);
            colors.push(col.r, col.g, col.b);
        }
    }
    function quad(a, b, c, d, color) {
        tri(a, b, c, color);
        tri(a, c, d, color);
    }
    function mesh(material) {
        const geo = new T.BufferGeometry();
        geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
        geo.setAttribute('color', new T.Float32BufferAttribute(colors, 3));
        geo.computeVertexNormals();
        const obj = new T.Mesh(geo, material);
        obj.receiveShadow = true;
        return obj;
    }
    return { tri, quad, mesh, positions, colors };
}
const level = (a) => a.h + Math.min(a.volume / 0.85, a.spill - a.h) + 0.035;
function corner(a, b, c, k) {
    const around = [a, b, c].filter(Boolean);
    const y = around.reduce((s, t) => s + t.h, 0) / around.length;
    const angle = ((k + 0.5) * Math.PI) / 3;
    return new V(a.x + Math.cos(angle), y, a.z + Math.sin(angle));
}
// Both halves of a common edge use the same corner samples and channel cross section.
export function landscape(w) {
    const ground = batch(),
        water = batch(),
        lines = [],
        ids = [],
        surfaces = [],
        foam = [];
    const rand = random(w.seed + 31);
    const winter = Math.floor(w.t / 144) % 4 === 3;
    for (const a of w.tiles) {
        const adjacent = a.near.map((i) => w.tiles[i]);
        const corners = adjacent.map((b, k) => corner(a, b, adjacent[(k + 1) % 6], k));
        const y = wet(a) ? level(a) : a.h;
        const center = new V(a.x, y, a.z);
        const field =
            !a.type &&
            !wet(a) &&
            a.r >= 7 &&
            a.r <= 10 &&
            a.q >= 6 &&
            a.q <= 12 &&
            Math.cos(a.i * 37) > 0.18;
        const start = ground.positions.length;
        const faces = [],
            outline = [];
        const snow = winter ? 4.6 : 6.25;
        const grass = new T.Color('#99c960').lerp(new T.Color('#519d64'), clamp(a.h / 5));
        if (winter) grass.lerp(new T.Color('#d4e5cf'), 0.45);
        grass.multiplyScalar(0.91 + 0.16 * rand());
        if (field && !winter) grass.set(a.i % 3 ? '#e7c566' : '#bbcd55');
        function land(p, q, r) {
            const h = (p.y + q.y + r.y) / 3;
            const color = grass.clone().lerp(new T.Color('#879995'), clamp((h - 4.1) * 0.86));
            color.lerp(new T.Color('#fafaff'), clamp((h - snow + 0.5) * 1.5));
            if (wet(a) && h < y + 0.16) color.lerp(new T.Color('#c9cc79'), 0.39);
            ground.tri(p, r, q, color);
            faces.push([p, q, r]);
        }
        const inner = corners.map((p) => {
            const v = center.clone().lerp(p, wet(a) ? 0.58 : 0.39);
            if (wet(a)) v.y = y;
            return v;
        });
        for (let k = 0; k < 6; k++) {
            const b = adjacent[k],
                j = (k + 5) % 6;
            const left = corners[j],
                right = corners[k],
                l = inner[j],
                r = inner[k];
            const flow = b
                ? discharge(a, b) + discharge(b, a)
                : (a.source && k === 4) || (a.r === rows - 1 && k === 1)
                  ? a.flow
                  : 0;
            const lake =
                wet(a) &&
                b &&
                wet(b) &&
                (a.volume > 0.2 || b.volume > 0.2) &&
                Math.abs(y - level(b)) < 0.2;
            const river = flow > 0.025 || lake;
            const edge = [left];
            if (river) {
                const width = lake ? 0.48 : clamp(0.21 + Math.sqrt(flow) * 0.115, 0.19, 0.44);
                for (const fraction of [0.5 - width, 0.5 + width]) {
                    const p = left.clone().lerp(right, fraction);
                    p.y = b ? (level(a) + level(b)) / 2 : y;
                    edge.push(p);
                }
            }
            edge.push(right);
            if (wet(a)) water.tri(center, r, l, '#1db5c4');
            else land(center, l, r);
            if (river) {
                land(l, left, edge[1]);
                land(r, edge[2], right);
                water.quad(l, r, edge[2], edge[1], lake ? '#249fb8' : '#21bbca');
                if (flow > 0.08 && !lake && (!b || discharge(a, b) > 0)) {
                    const end = edge[1].clone().lerp(edge[2], 0.5);
                    foam.push([center, end]);
                }
            } else {
                land(l, left, right);
                land(l, right, r);
            }
            for (let m = 1; m < edge.length; m++) {
                const p = edge[m - 1],
                    q = edge[m];
                outline.push(p);
                if (!b || a.i < b.i) lines.push(p.x, p.y + 0.024, p.z, q.x, q.y + 0.024, q.z);
                if (!b) {
                    const side = (top, bottom, color) => {
                        const at = (v, d) =>
                            new V(v.x, d === null ? -1.8 : Math.max(-1.79, v.y - d), v.z);
                        ground.quad(at(p, top), at(q, top), at(q, bottom), at(p, bottom), color);
                    };
                    if (river && m === 2) side(0, null, '#249cbe');
                    else {
                        side(0, 0.15, '#74974e');
                        side(0.15, 0.55, '#c39263');
                        side(0.55, null, '#987154');
                    }
                }
            }
        }
        const count = (ground.positions.length - start) / 9;
        for (let f = 0; f < count; f++) ids.push(a.i);
        // Sample the actual triangles for vegetation and building foundations.
        function height(x, z) {
            for (const [p, q, r] of faces) {
                const det = (q.z - r.z) * (p.x - r.x) + (r.x - q.x) * (p.z - r.z);
                const u = ((q.z - r.z) * (x - r.x) + (r.x - q.x) * (z - r.z)) / det;
                const v = ((r.z - p.z) * (x - r.x) + (p.x - r.x) * (z - r.z)) / det;
                if (u >= -1e-6 && v >= -1e-6 && u + v <= 1.000001)
                    return u * p.y + v * q.y + (1 - u - v) * r.y;
            }
            return y;
        }
        surfaces.push({ center, outline, height, field });
    }
    return { ground, water, ids, lines, surfaces, foam };
}
