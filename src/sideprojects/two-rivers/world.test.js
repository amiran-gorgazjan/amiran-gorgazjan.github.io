import { test, expect } from 'bun:test';
import { createWorld, water, edit, wet, power, growth, tick, step, weather } from './world.js';
import { landscape } from './land.js';

test('seeded watersheds drain and conserve water even after a dam', () => {
    for (const seed of [1, 42, 317, 904, 5555, 50123]) {
        const w = createWorld(seed);
        const sources = w.tiles.filter((a) => a.source);
        expect(sources.length).toBeGreaterThanOrEqual(1);
        expect(sources.length).toBeLessThanOrEqual(3);
        expect(sources.every((a) => a.r === 0)).toBe(true);
        const river = w.tiles.find((a) => !a.type && !a.source && a.flow > 0.1 && a.next >= 0);
        expect(edit(w, river.i, 'dam')).toBeUndefined();
        const sum = () => w.tiles.reduce((n, a) => n + a.volume, 0);
        const before = sum();
        let drained = 0;
        for (let j = 0; j < 20; j++) drained += water(w, 0.8);
        expect(drained).toBeGreaterThan(0);
        expect(sum() + drained).toBeCloseTo(before + 16 * sources.length, 7);
    }
});
test('soil transfer diverts the first river without creating earth', () => {
    const w = createWorld();
    const soil = () => w.tiles.reduce((n, a) => n + a.h, 0);
    const initial = soil();
    expect(wet(w.tiles[92])).toBe(false);
    edit(w, 92, 'earth');
    expect(soil() + step).toBeCloseTo(initial);
    edit(w, 91, 'earth');
    expect(soil()).toBeCloseTo(initial);
    for (let j = 0; j < 5; j++) tick(w);
    expect(w.tiles[92].flow).toBeGreaterThan(1);
    expect(w.tiles[91].flow).toBe(0);
});
test('slopes and channel vertices meet exactly along shared edges', () => {
    const w = createWorld();
    edit(w, 92, 'earth');
    edit(w, 91, 'earth');
    for (let j = 0; j < 4; j++) tick(w);
    const { surfaces } = landscape(w);
    for (const a of w.tiles) {
        const s = surfaces[a.i];
        expect(s.height(a.x, a.z)).toBeCloseTo(s.center.y);
        for (const i of a.near)
            if (i >= 0) {
                const b = w.tiles[i];
                for (const p of s.outline) {
                    if (Math.hypot(p.x - b.x, p.z - b.z) > 1.00001) continue;
                    expect(surfaces[i].outline.some((v) => v.distanceTo(p) < 1e-6)).toBe(true);
                }
            }
    }
});
test('generation requires a path to the town and a useful resource', () => {
    const w = createWorld();
    edit(w, 103, 'dam');
    for (let j = 0; j < 5; j++) tick(w);
    expect(w.tiles[103].online).toBe(false);
    const before = power(w).generation;
    edit(w, 100, 'pole');
    power(w);
    expect(w.tiles[103].online).toBe(true);
    expect(power(w).generation).toBeGreaterThan(before);
    expect(weather(0).sun).toBe(0);
    w.t = 0;
    power(w);
    expect(w.tiles[156].power).toBe(0);
});
test('storage shifts surplus into shortages with round-trip losses', () => {
    const w = createWorld();
    edit(w, 134, 'battery');
    const a = w.tiles[134];
    power(w, true);
    const input = -a.power;
    expect(a.energy).toBeGreaterThan(0);
    expect(a.energy).toBeLessThan(input);
    w.pop = 2000;
    power(w, true);
    expect(a.energy).toBeCloseTo(0);
    expect(a.power).toBeCloseTo(input * 0.94 ** 2);
});
test('migration requires both stability and surplus, expands and raises demand', () => {
    const w = createWorld();
    expect(growth({ ...w, history: Array(48).fill(1) }).ready).toBe(false);
    expect(growth({ ...w, history: [...Array(46).fill(20), -1, -1] }).ready).toBe(false);
    for (const i of [91, 54, 149]) edit(w, i, 'dam');
    edit(w, 134, 'battery');
    const before = power(w).demand;
    for (let j = 0; j < 144; j++) tick(w);
    expect(w.pop).toBeGreaterThan(240);
    expect(w.tiles.filter((a) => a.type === 'town').length).toBeGreaterThan(1);
    expect(power(w).demand).toBeGreaterThan(before);
});
test('a pumped storage site reserves its two tanks and loses energy on cycling', () => {
    const w = createWorld();
    expect(edit(w, 37, 'pump')).toBeUndefined();
    const a = w.tiles[37];
    expect(edit(w, a.lower, 'earth')).toBeTruthy();
    power(w, true);
    const input = -a.power;
    expect(input).toBeGreaterThan(0);
    w.pop = 2000;
    power(w, true);
    expect(a.energy).toBeCloseTo(0);
    expect(a.power).toBeCloseTo(input * 0.85 ** 2);
});
test('a branch divides inflow across both downhill passes', () => {
    const w = createWorld(11);
    const split = w.tiles.find((a) => a.share && a.flow > 0.1);
    expect(split).toBeDefined();
    expect(w.tiles[split.branch].flow).toBeGreaterThan(0);
    expect(w.tiles[split.next].flow).toBeGreaterThan(0);
});
