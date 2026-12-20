import {
    createWorld,
    storageCapacity,
    weather,
    water,
    route,
    edit,
    tick,
    power,
    growth,
    wet,
    distance,
    reach,
} from './world.js';
import { view } from './view.js';
import { tools } from './tools.js';

const $ = (s) => document.querySelector(s);
const key = 'two-rivers-v1',
    modal = $('#modal'),
    undo = [];
let w,
    canSave = true;
try {
    w = JSON.parse(localStorage.getItem(key));
} catch {
    canSave = false;
}
w ??= createWorld();
route(w);
let tool = w.held === null ? 'inspect' : 'earth',
    paused = false,
    speed = 1,
    grid = true,
    overlay = '',
    hovered = -1;
let notice = '',
    until = 0,
    elapsed = 0,
    signature = '',
    last = performance.now(),
    time = 0;
const num = (n) => n.toFixed(1);
function save() {
    try {
        localStorage.setItem(key, JSON.stringify(w));
    } catch {
        canSave = false;
    }
}
function message(text, duration = 2800) {
    notice = text;
    until = performance.now() + duration;
    hint();
}
function hint() {
    let text = tools[tool][1];
    if (w.held !== null) text = 'Holding one layer of soil · Click an empty hex to deposit';
    if (hovered >= 0 && tool !== 'inspect' && w.held === null) {
        const a = w.tiles[hovered];
        if (
            !a.type &&
            !['earth', 'remove'].includes(tool) &&
            !w.tiles.some((b) => b.online && distance(a, b) <= reach)
        )
            text += ' · Needs a pole';
    }
    $('#hint').textContent = performance.now() < until ? notice : text;
}
function choose(next) {
    if (next === 'undo') {
        if (!undo.length) return;
        w = undo.pop();
        tool = w.held === null ? tool : 'earth';
        refresh(true);
        save();
    } else if (w.held !== null && next !== 'earth') {
        message('Place your soil first or use Undo');
        return;
    } else tool = next;
    for (const button of document.querySelectorAll('nav button'))
        button.setAttribute('aria-pressed', String(button.id === tool));
    until = 0;
    hint();
}
for (const [id, [label, tip, icon]] of Object.entries(tools)) {
    const button = document.createElement('button');
    button.id = id;
    button.title = tip;
    button.innerHTML = '<svg aria-hidden="true" viewBox="0 0 36 36">' + icon + '</svg>' + label;
    button.onclick = () => choose(id);
    $('nav').append(button);
}
function select(i) {
    const a = w.tiles[i];
    if (tool === 'inspect') {
        const name =
            a.type === 'town'
                ? w.pop >= 420
                    ? 'City'
                    : 'Village'
                : (tools[a.type]?.[0] ?? (a.source ? 'Spring' : wet(a) ? 'River' : 'Meadow'));
        const output = a.type ? (a.online ? ' · ' + num(a.power) + ' kW' : ' · Offline, add poles') : '';
        const flood = wet(a) && ['town', 'wind', 'farm', 'solar'].includes(a.type) ? ' · Flooded' : '';
        const stored = ['battery', 'pump'].includes(a.type)
            ? ' · ' + num(a.energy) + ' / ' + num(storageCapacity(w, a)) + ' kWh stored'
            : '';
        message(
            name +
                ' · Elevation ' +
                num(a.h * 10) +
                ' m' +
                (wet(a) ? ' · Flow ' + num(a.flow) : '') +
                output +
                stored +
                flood,
            4500,
        );
        return;
    }
    const before = structuredClone(w);
    const error = edit(w, i, tool);
    if (error) {
        message(error);
        return;
    }
    undo.push(before);
    if (undo.length > 40) undo.shift();
    until = 0;
    refresh(true);
    save();
    if (a.type && !a.online) message('Offline · Link the orange marker to town with poles');
    else if (a.type === 'dam')
        message(
            a.gate === 0.15 ? 'Gate open · Lower reservoir' : 'Gate raised · Water will pool upstream',
        );
    else hint();
}
const world = view($('canvas'), select, (i) => {
    if (i === hovered) return;
    hovered = i;
    preview();
    hint();
});
// Forecast on a separate basin so inspecting a possible diversion never advances time.
function preview() {
    if (hovered < 0 || tool === 'inspect') {
        world.preview(true);
        return;
    }
    const forecast = structuredClone(w);
    if (edit(forecast, hovered, tool)) {
        world.preview(false);
        return;
    }
    const edges = [];
    if (['earth', 'dam', 'remove'].includes(tool)) {
        for (let j = 0; j < 3; j++) water(forecast, weather(w.t).rain);
        for (const a of forecast.tiles)
            if (a.next >= 0 && a.flow > 0.05) {
                edges.push(a.i, a.next);
                if (a.branch >= 0) edges.push(a.i, a.branch);
            }
        world.preview(true, edges, '#98fcff');
    } else {
        const site = w.tiles[hovered];
        const links = w.tiles.filter((a) => a.online && distance(a, site) <= reach);
        links.sort((a, b) => distance(site, a) - distance(site, b));
        if (links.length) edges.push(hovered, links[0].i);
        world.preview(true, edges);
    }
}
function refresh(force = false) {
    const { sky, generation, demand, stored, net } = power(w);
    const { reliability } = growth(w);
    $('#date').textContent =
        sky.season + ' ' + sky.day + ' · ' + String(sky.hour).padStart(2, '0') + ':00';
    $('#people').textContent = w.pop;
    $('#supply').textContent = num(generation) + ' / ' + num(demand) + ' kW';
    $('#supply').classList.toggle('low', net < -0.001);
    $('#reliable').textContent = w.history.length ? Math.round(reliability * 100) + '%' : '—';
    $('#conditions').title = 'Wind · Sunlight · Stored electricity';
    $('#conditions').innerHTML =
        '<span style="transform:rotate(' +
        sky.angle +
        'rad)">←</span> ' +
        num(sky.wind * 10) +
        ' m/s　☀ ' +
        Math.round(sky.sun * 100) +
        '%　▰ ' +
        Math.round(stored) +
        ' kWh';
    $('#undo').disabled = !undo.length;
    const shape = [
        sky.season,
        w.pop,
        ...w.tiles.map((a) =>
            a.type === 'pump'
                ? Math.round((10 * a.energy) / storageCapacity(w, a))
                : wet(a)
                  ? Math.round(a.flow * 3) +
                    '/' +
                    Math.round(Math.min(a.volume, (a.spill - a.h) * 0.85) * 8)
                  : '',
        ),
    ].join(',');
    if (force || signature !== shape) {
        signature = shape;
        world.build(w, overlay);
        preview();
    }
    document.body.classList.toggle('night', sky.sun < 0.01);
}
function pause() {
    paused = !paused;
    $('#pause').textContent = paused ? '▶' : 'Ⅱ';
    $('#pause').setAttribute('aria-label', paused ? 'Resume time' : 'Pause time');
}
$('#pause').onclick = pause;
$('#speed').onclick = () => {
    speed = speed === 1 ? 4 : speed === 4 ? 12 : 1;
    $('#speed').textContent = speed + '×';
};
for (const id of ['in', 'out', 'home']) $('#' + id).onclick = () => world.cameraAction(id);
$('#grid').onclick = () => {
    grid = !grid;
    $('#grid').setAttribute('aria-pressed', grid);
};
$('#network').onclick = () => {
    overlay = overlay ? '' : 'grid';
    $('#network').setAttribute('aria-pressed', !!overlay);
    refresh(true);
};
$('#close').onclick = () => modal.close();
function show(html) {
    $('article').innerHTML = html;
    modal.showModal();
}
$('#report').onclick = () => {
    const { generation, demand, stored, net } = power(w);
    const { surplus, reliability, ready } = growth(w);
    const off = w.tiles.filter((a) => a.type && !a.online).length;
    const entries = {
        Generation: num(generation) + ' kW',
        Demand: num(demand) + ' kW',
        'Storage balance': num(net - generation + demand) + ' kW',
        Stored: num(stored) + ' kWh',
        'Offline sites': off,
        'Hours observed': w.history.length + ' / 48',
        Reliability: Math.round(reliability * 100) + '%',
        'Mean surplus': num(surplus) + ' kW',
    };
    show(
        '<h2>Grid & growth</h2><dl>' +
            Object.entries(entries)
                .map(([k, v]) => '<dt>' + k + '</dt><dd>' + v + '</dd>')
                .join('') +
            '</dl><p>At midnight, 40 residents can move in if the last 48 hours had at least 96% reliability and over 2 kW average surplus. Keep nearby land dry and open for expansion.</p><b>' +
            (ready ? 'Power targets met' : 'Waiting for stable surplus') +
            '</b>',
    );
};
$('#help').onclick = () => {
    show(`<h2>Two Rivers</h2>
 <p>Keep the lights on through two days and nights to attract residents. Click the power figures for your targets. Construction is free.</p>
 <p><b>Earth</b> moves one layer between hexes. Dig a channel and raise the old riverbed to divert water. Give it a few hours to settle. Hover to preview river paths. Click a dam with Dam selected to change its gate.</p>
 <p>Every building relays power up to three hexes. Link orange markers with poles. Batteries and pumped storage charge automatically. Seasons change every six days.</p>
 <p>Drag to orbit, right-drag to pan and pinch or scroll to zoom. Space pauses. Undo rewinds to the last edit.</p>
 <small>Valley ${w.seed} · ${canSave ? 'Autosaved on this device' : 'Local saving unavailable'}</small>
 <p><button id="restart">Restart valley</button><button id="new">New valley</button></p>`);
    for (const id of ['restart', 'new'])
        $('#' + id).onclick = () => {
            undo.push(w);
            w = createWorld(id === 'new' ? Math.floor(Math.random() * 999999) : w.seed);
            choose('inspect');
            world.cameraAction('home');
            refresh(true);
            save();
            modal.close();
        };
};
window.addEventListener('keydown', (e) => {
    if (modal.open || e.repeat) return;
    if (e.code === 'Space') {
        e.preventDefault();
        pause();
    }
    if (e.key === 'Escape') choose('inspect');
    if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        choose('undo');
    }
});
window.addEventListener('pagehide', save);
function frame(now) {
    const dt = Math.min(0.2, (now - last) / 1000);
    last = now;
    const rate = paused || modal.open || document.hidden ? 0 : speed;
    elapsed += dt * rate;
    if (elapsed >= 2) {
        elapsed -= 2;
        const pop = w.pop;
        tick(w);
        refresh();
        save();
        if (pop < w.pop) message('40 new residents moved in!', 4000);
    }
    if (until && now >= until) {
        until = 0;
        hint();
    }
    const motion = dt * Math.min(2, rate);
    time += motion;
    world.draw(weather(w.t), time, motion, grid);
    requestAnimationFrame(frame);
}
choose(tool);
refresh(true);
requestAnimationFrame(frame);
