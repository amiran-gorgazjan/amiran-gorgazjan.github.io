export const rows = 13,
    cols = 19,
    step = 0.55,
    reach = 6.1;
export const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clamp = (n, lo = 0, hi = 1) => Math.max(lo, Math.min(n, hi));
export function random(seed) {
    return () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
}
export const seasons = ['Spring', 'Summer', 'Autumn', 'Winter'];
export function weather(t) {
    const hour = t % 24,
        year = (t / 576) * Math.PI * 2,
        warmth = Math.sin(year - 0.78);
    const daylight = 12 + warmth * 4,
        sun = Math.max(0, Math.cos(((hour - 12) * Math.PI) / daylight));
    return {
        hour,
        day: Math.floor(t / 24) + 1,
        season: seasons[Math.floor(t / 144) % 4],
        sun: sun * (0.78 + 0.22 * warmth),
        angle: year * 4 + 0.65 * Math.sin(t * 0.12),
        wind: clamp(0.65 + 0.24 * Math.cos(t * 0.32) + 0.28 * Math.sin(t * 0.078), 0.08, 1.12),
        rain: 1 + 0.37 * Math.cos(year - 0.6) + 0.19 * Math.sin(t * 0.16),
    };
}
export function createWorld(seed = 42) {
    const rand = random(seed),
        tiles = [],
        sources = [],
        n = seed === 42 ? 2 : 1 + Math.floor(rand() * 3);
    const phase = rand() * 6;
    for (let k = 0; k < n; k++) sources.push(Math.round(2 + ((k + 0.5) * 14) / n + (rand() - 0.5) * 2));
    for (let r = 0; r < rows; r++)
        for (let q = 0; q < cols; q++) {
            if (Math.min(q, cols - 1 - q) + Math.min(r, rows - 1 - r) < 2) continue;
            const x = (q - 9 + (r % 2) * 0.5) * Math.sqrt(3),
                z = (r - 6) * 1.5;
            const valley = Math.min(
                ...sources.map((s, k) =>
                    Math.abs(
                        q +
                            0.5 * (r % 2) -
                            s -
                            1.6 * (Math.sin(0.54 * r + phase + 3 * k) - Math.sin(phase + 3 * k)) * 0.72,
                    ),
                ),
            );
            const ridge = 1 - Math.exp(-valley * valley * 0.33);
            const mountain = 4.8 * Math.exp((-r * r) / 11) * (0.71 + 0.34 * Math.cos(q * 1.35 + phase));
            const h =
                0.55 +
                (12 - r) * 0.25 +
                ridge *
                    (mountain +
                        1 +
                        0.53 * Math.cos(q * 0.69 + r * 0.72 + phase) +
                        0.28 * Math.sin(q * 2 - r * 0.7)) +
                0.13 * rand();
            tiles.push({
                i: tiles.length,
                q,
                r,
                x,
                z,
                h,
                source: !r && sources.includes(q),
                type: '',
                volume: 0,
                flow: 0,
                energy: 0,
            });
        }
    for (const a of tiles) {
        a.near = Array.from(
            { length: 6 },
            (_, k) =>
                tiles.find(
                    (b) =>
                        Math.abs(b.x - a.x - Math.sqrt(3) * Math.cos((k * Math.PI) / 3)) < 0.01 &&
                        Math.abs(b.z - a.z - Math.sqrt(3) * Math.sin((k * Math.PI) / 3)) < 0.01,
                )?.i ?? -1,
        );
    }
    const w = { seed, tiles, t: 10, pop: 120, history: [], held: null };
    // Incise the initial drainage network before settling the first streams.
    for (let j = 0; j < 4; j++) {
        route(w);
        water(w, 1);
        for (const a of tiles) if (a.flow > 0.2) a.h -= 0.095;
    }
    route(w);
    for (let j = 0; j < 8; j++) water(w, weather(w.t).rain);
    const free = (x, z) =>
        tiles
            .filter((a) => !a.type && !wet(a) && !a.source)
            .sort((a, b) => distance(a, { x, z }) - distance(b, { x, z }))[0];
    const town = free(0, 2);
    town.type = 'town';
    free(town.x - 2.8, town.z - 2.7).type = 'wind';
    free(town.x - 4.3, town.z - 1.2).type = 'wind';
    free(town.x + 2.6, town.z + 1).type = 'solar';
    const mill = tiles
        .filter((a) => a.flow > 0.1 && tiles.some((b) => b.type && distance(a, b) < reach))
        .sort((a, b) => distance(a, town) - distance(b, town))[0];
    if (mill) mill.type = 'mill';
    return w;
}
export const wet = (a) => a.flow > 0.025 || a.volume > 0.06 || a.source;
// Least spill elevation from the outlet, with path length to break ties on lakes.
// Every downstream pointer leads to an earlier settled node, even on flats.
export function route({ tiles }) {
    const pending = new Set();
    for (const a of tiles) {
        a.bed = a.h + (a.type === 'dam' ? (a.gate ?? 0.46) : 0);
        a.spill = a.r === rows - 1 ? a.bed : Infinity;
        a.next = -1;
        pending.add(a);
    }
    for (const _ of tiles) {
        let a;
        for (const b of pending) if (!a || b.spill < a.spill) a = b;
        pending.delete(a);

        for (const i of a.near) {
            const b = tiles[i];
            if (!pending.has(b)) continue;
            const cost = Math.max(b.bed, a.spill + 0.00001);
            if (cost < b.spill) {
                b.spill = cost;
                b.next = a.i;
            }
        }
    }
    // Divide a channel when the two lowest downhill passes are almost level.
    for (const a of tiles) {
        a.branch = -1;
        a.share = 0;
        const b = tiles[a.next];
        if (!b || a.spill - b.spill < 0.04) continue;
        const c = a.near
            .map((i) => tiles[i])
            .filter((c) => c && c !== b && c.spill < a.spill - 0.035)
            .sort((x, y) => x.spill - y.spill)[0];
        if (c && Math.abs(c.spill - b.spill) < 0.055) {
            a.branch = c.i;
            a.share = 0.5 * (1 - Math.abs(c.spill - b.spill) / 0.055);
        }
    }
}
export function discharge(from, to) {
    if (from.next === to.i) return from.flow * (1 - from.share);
    if (from.branch === to.i) return from.flow * from.share;
    return 0;
}
// Travel one edge per substep. Each depression retains its volume to the spillway.
export function water({ tiles }, rain) {
    let out = 0;
    const incoming = new Float64Array(tiles.length);
    for (const a of tiles) a.flow = 0;
    for (let j = 0; j < 16; j++) {
        incoming.fill(0);
        for (const a of tiles) {
            if (a.source) a.volume += rain / 16;
            const send = Math.max(0, a.volume - (a.spill - a.h) * 0.85);
            a.volume -= send;
            a.flow += send;
            if (a.next < 0) out += send;
            else {
                incoming[a.next] += send * (1 - a.share);
                if (a.branch >= 0) incoming[a.branch] += send * a.share;
            }
        }
        for (const a of tiles) a.volume += incoming[a.i];
    }
    return out;
}
export function connect({ tiles }) {
    const buildings = tiles.filter((a) => a.type);
    for (const a of tiles) {
        a.link = -1;
        a.online = false;
        a.power = 0;
    }
    const queue = [buildings.find((a) => a.type === 'town')];
    queue[0].online = true;
    for (const a of queue) {
        for (const b of buildings)
            if (!b.online && distance(a, b) <= reach) {
                b.link = a.i;
                b.online = true;
                queue.push(b);
            }
    }
    return buildings;
}
function horizon(tiles, a, dx, dz, range) {
    let slope = 0;
    for (const b of tiles) {
        const x = b.x - a.x,
            z = b.z - a.z,
            d = x * dx + z * dz;
        if (d > 0 && d < range && Math.abs(z * dx - x * dz) < 1)
            slope = Math.max(slope, (b.h - a.h) / d);
    }
    return slope;
}
export function storageCapacity(w, a) {
    return a.type === 'battery' ? 48 : 24 * (a.h - w.tiles[a.lower].h);
}
export function power(w, advance = false) {
    const { tiles, t, pop } = w,
        sky = weather(t),
        buildings = connect(w);
    const demand =
        pop *
        (0.085 +
            (sky.hour >= 17 && sky.hour <= 22 ? 0.04 : 0.012) +
            (sky.season === 'Winter' ? 0.018 : 0));
    let generation = 0,
        stored = 0;
    for (const a of buildings) {
        const b = tiles[a.next];
        const downstream = b
            ? b.spill * (1 - a.share) + (tiles[a.branch]?.spill ?? 0) * a.share
            : a.spill;
        const head = Math.max(0, a.spill - downstream);
        if (a.type === 'mill') a.power = Math.min(11, a.flow * head * 10);
        if (a.type === 'dam') a.power = Math.min(34, a.flow * head * 14);
        if (a.type === 'wind' || a.type === 'farm') {
            const dx = Math.cos(sky.angle),
                dz = Math.sin(sky.angle);
            const shade = horizon(tiles, a, dx, dz, 8);
            const wake = buildings.some(
                (b) =>
                    ['wind', 'farm'].includes(b.type) &&
                    distance(a, b) < 4.5 &&
                    (b.x - a.x) * dx + (b.z - a.z) * dz > 0 &&
                    Math.abs((b.x - a.x) * dz - (b.z - a.z) * dx) < 1.15,
            );
            const speed =
                sky.wind * (0.87 + 0.075 * a.h) * clamp(1.12 - shade, 0.28, 1) * (wake ? 0.68 : 1);
            a.power = (a.type === 'farm' ? 23 : 12) * clamp(speed ** 2);
        }
        if (a.type === 'solar') {
            const arc = ((sky.hour - 12) * Math.PI) / 12;
            const blocked = horizon(tiles, a, Math.sin(arc), Math.cos(arc), 10) > sky.sun * 1.5;
            const aspect = (tiles[a.near[5]]?.h ?? a.h) - (tiles[a.near[1]]?.h ?? a.h);
            a.power = 16 * sky.sun * clamp(1 + 0.2 * aspect, 0.45, 1.1) * (blocked ? 0.14 : 1);
        }
        if (wet(a) && ['solar', 'wind', 'farm'].includes(a.type)) a.power = 0;
        if (a.online) generation += a.power;
    }
    let net = generation - demand;
    for (const a of buildings)
        if (a.online && (a.type === 'battery' || a.type === 'pump')) {
            // Closed-loop pumped storage uses two dedicated tanks at different heights.
            const capacity = storageCapacity(w, a);
            const efficiency = a.type === 'battery' ? 0.94 : 0.85;
            const charge = clamp(
                net,
                -Math.min(14, a.energy * efficiency),
                Math.min(14, Math.max(0, capacity - a.energy) / efficiency),
            );
            a.power = -charge;
            net -= charge;
            if (advance)
                a.energy = Math.max(
                    0,
                    a.energy + (charge >= 0 ? charge * efficiency : charge / efficiency),
                );
            stored += a.energy;
        }
    return { generation, demand, stored, net, sky };
}
export function growth(w) {
    const h = w.history;
    const reliability = h.length ? h.filter((x) => x >= -0.001).length / h.length : 0;
    const surplus = h.reduce((a, b) => a + b, 0) / Math.max(1, h.length);
    return { reliability, surplus, ready: h.length === 48 && reliability >= 0.96 && surplus > 2 };
}
export function tick(w) {
    water(w, weather(w.t).rain);
    const result = power(w, true);
    w.history.push(result.net);
    if (w.history.length > 48) w.history.shift();
    w.t++;
    if (w.t % 24 === 0 && growth(w).ready) {
        const towns = w.tiles.filter((a) => a.type === 'town');
        const land = w.tiles.filter(
            (a) =>
                !a.type &&
                !wet(a) &&
                !w.tiles.some((t) => t.type === 'pump' && t.lower === a.i) &&
                a.i !== w.held &&
                towns.some((b) => distance(a, b) < 3.1 && Math.abs(a.h - b.h) < 1.2),
        );
        if (!towns.some(wet) && (w.pop < towns.length * 240 || land.length)) {
            w.pop += 40;
            if (w.pop > towns.length * 240)
                land.sort((a, b) => distance(a, towns[0]) - distance(b, towns[0]))[0].type = 'town';
        }
    }
}
export function edit(w, i, tool) {
    const a = w.tiles[i];
    if (!a) return 'Select a hex';
    if (tool === 'earth') {
        if (a.type || a.source || w.tiles.some((b) => b.type === 'pump' && b.lower === i))
            return 'Move soil on unoccupied terrain';
        if (w.held === null) {
            if (a.h < step - 1.5) return 'Bedrock reached';
            a.h -= step;
            w.held = i;
        } else {
            a.h += step;
            w.held = null;
        }
    } else if (tool === 'remove') {
        if (!a.type || a.type === 'town') return 'Select a structure you built';
        a.type = '';
        a.energy = 0;
        delete a.lower;
        delete a.gate;
    } else if (tool === 'dam' && a.type === 'dam') {
        a.gate = (a.gate ?? 0.46) === 0.46 ? 0.15 : 0.46;
    } else {
        if (a.type || i === w.held || w.tiles.some((b) => b.type === 'pump' && b.lower === i))
            return 'This hex is occupied';
        if (['dam', 'mill'].includes(tool)) {
            if (a.flow < 0.025 || a.next === -1 || a.source)
                return 'Choose flowing water between source and outlet';
        } else if (wet(a) && tool !== 'pole') return 'Choose dry land';
        if (tool === 'pump') {
            const lower = w.tiles
                .filter(
                    (b) =>
                        !b.type &&
                        wet(b) &&
                        distance(a, b) < reach &&
                        a.h - b.h >= 1 &&
                        !w.tiles.some((t) => t.type === 'pump' && t.lower === b.i),
                )
                .sort((b, c) => b.h - c.h)[0];
            if (!lower) return 'Choose high ground within 3 hexes of lower water';
            a.lower = lower.i;
        }
        a.type = tool;
    }
    route(w);
}
