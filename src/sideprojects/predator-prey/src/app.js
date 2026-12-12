const canvas = document.querySelector('#canvas');
const ctx = canvas.getContext('2d');
const animalCanvas = document.querySelector('#animals');
const animalCtx = animalCanvas.getContext('2d');
const ui = {
    tool: document.querySelector('#canvas-tool'),
    pause: document.querySelector('#pause'),
    playSpeed: document.querySelector('#rendering'),
    mapSizeForm: document.querySelector('#map-size-form'),
    mapSize: document.querySelector('#map-size'),
    applyMapSize: document.querySelector('#apply-map-size'),
    mapSizeCrop: document.querySelector('#map-size-crop'),
    inspection: document.querySelector('#inspection'),
    traitPopulation: document.querySelector('#trait-population'),
    trait: document.querySelector('#trait'),
    lineage: document.querySelector('#lineage'),
    lineageDetail: document.querySelector('#lineage-detail'),
    timeline: document.querySelector('#timeline'),
    timelineValue: document.querySelector('#timeline-value'),
    live: document.querySelector('#go-live'),
};
const { width, height } = canvas;
const world = {
    width,
    height,
    tick: 0,
    grass: create2dArray(1, width, height),
    toughness: create2dArray(0.5, width, height),
    waste: new WasteField(),
    rabbitField: create2dArray(null, width, height),
    rabbits: [],
    wolfField: create2dArray(null, width, height),
    wolves: [],

    recordPredatorBirth() {
        stats.pendingBirths.push(world.tick);
    },
};
let terrainRenderer;
let creatureRenderer;
let liveLayers;

const settingsControls = new SettingsControls(settings);
const canvasControls = new CanvasControls({ canvas: '#canvas', tool: '#canvas-tool' });
let frame = null;
let inspected = null;
let selectedLineageId = 0;
let rabbitLineageId = 0;
let lineageOptions = '';
let paused = false;
let lastSpeed = settings.simSpeed.value;
let timer;
let animation;

// Keep the interactive canvas in place so switching backends never detaches
// pointer handlers. The two GPU layers are transparent to pointer events.
function prepareLiveLayers({ width, height }) {
    try {
        if (!liveLayers) {
            liveLayers = [createWebGLTerrain(), createWebGLAnimals()];
            for (const { canvas: layer } of liveLayers) {
                layer.className = 'animal-canvas';
                layer.setAttribute('aria-hidden', 'true');
                layer.addEventListener('webglcontextlost', useCanvasFallback);
                canvas.parentElement.append(layer);
            }
        }
        for (const layer of liveLayers) layer.resize(width, height);
    } catch (error) {
        console.warn('Using Canvas 2D for the habitat.', error);
        removeLiveLayers();
    }
}

function removeLiveLayers() {
    for (const { canvas: layer } of liveLayers ?? []) {
        layer.removeEventListener('webglcontextlost', useCanvasFallback);
        layer.remove();
    }
    liveLayers = null;
}

function useCanvasFallback() {
    removeLiveLayers();
    renderWorld();
}

function renderWorld(terrain = frame?.terrain) {
    const displayed = frame ?? world;
    if (canvas.width !== displayed.width || canvas.height !== displayed.height) {
        canvas.width = displayed.width;
        canvas.height = displayed.height;
        terrainRenderer = creatureRenderer = null;
    }

    const animal = frame ? null : inspected?.animals.find(isPresent);
    // Replay uses recorded tones and compact cell arrays. Canvas 2D also
    // handles the inspection ring and the translucent lineage highlights.
    if (liveLayers) {
        const detailed = Boolean(frame || animal || selectedLineageId);
        for (const layer of liveLayers) {
            if (layer.canvas.hidden !== detailed) layer.canvas.hidden = detailed;
        }
        if (!detailed) {
            for (const layer of liveLayers) layer.render(world);
            return;
        }
    }

    terrainRenderer ??= new TerrainRenderer(ctx, displayed.width, displayed.height);
    creatureRenderer ??= new CreatureRenderer(animalCtx, displayed);
    terrainRenderer.render(world, terrain);
    creatureRenderer.render(displayed, { selectedLineageId, inspected: animal });
}

function isPresent(animal) {
    const field = animal instanceof Rabbit ? world.rabbitField : world.wolfField;
    return field[animal.x]?.[animal.y] === animal;
}

function renderMapSizeControls() {
    const width = Number(ui.mapSize.value);
    ui.mapSize.disabled = frame !== null;
    ui.applyMapSize.disabled = frame !== null || width === world.width;
    ui.mapSizeCrop.hidden = width >= world.width;
}

function renderInspection() {
    ui.inspection.hidden = Boolean(frame) || !inspected;
    if (ui.inspection.hidden) {
        return;
    }
    if (!inspected.animals.length) {
        const { x, y } = inspected;
        const energy = world.grass[x][y];
        const toughness = world.toughness[x][y];
        ui.inspection.textContent = energy === grassBarrier ? 'Barrier'
            : `Vegetation energy ${numberFormat.format(energy)} · Toughness ${numberFormat.format(toughness)} · Shelter ${numberFormat.format(100 * grassShelter(energy, toughness))}%`;
        return;
    }

    ui.inspection.textContent = inspected.animals.map(animal => {
        const role = animal instanceof Rabbit ? 'Rabbit' : 'Fox';
        const label = `${role} ${animal.id}`;
        if (!isPresent(animal)) {
            return `${label} died.`;
        }
        const family = animal.lineageId ? ` · Lineage ${animal.lineageId}` : '';
        const rabbitDetails = animal instanceof Rabbit
            ? ` · Digestion ${numberFormat.format(animal.digestion)} · Adjacent grazing ${numberFormat.format(100 * animal.adjacentGrazingProbability)}% · Concealment ${numberFormat.format(100 * animal.concealment(world.grass, world.toughness))}%`
            : '';
        const origin = animal.parentId === null ? 'Founder' : `Parent ${animal.parentId}`;
        return `${label}${family} · ${origin}\nEnergy ${numberFormat.format(animal.energy)} · Offspring energy ${numberFormat.format(animal.energyGiven)} · Birth threshold ${numberFormat.format(animal.birthingEnergy)} · Breeding cooldown ${numberFormat.format(Math.round(animal.breedingCooldown))} ticks · Move chance ${numberFormat.format(animal.moveProbability * 100)}%${rabbitDetails}`;
    }).join('\n');
}

function renderControls() {
    const viewingHistory = frame !== null;
    const displayed = frame ?? world;
    const advancing = !paused && settings.simSpeed.value > 0;
    ui.tool.disabled = viewingHistory;
    ui.pause.disabled = viewingHistory;
    ui.pause.textContent = advancing ? 'Pause' : 'Resume';
    ui.live.hidden = !viewingHistory;
    ui.timeline.max = stats.frames.length - 1;
    ui.timeline.disabled = stats.frames.length < 2;
    ui.timeline.value = viewingHistory ? stats.frames.indexOf(frame) : ui.timeline.max;
    ui.timelineValue.value = numberFormat.format(displayed.tick);
    ui.timeline.setAttribute('aria-valuetext', `Tick ${viewingHistory ? ui.timelineValue.value : numberFormat.format(stats.frames.at(-1).tick)}`);
    renderMapSizeControls();
    renderInspection();
}

function updateTraitOptions() {
    const previous = ui.trait.value;
    const keys = populationTraits[ui.traitPopulation.value];
    ui.trait.replaceChildren();
    for (const key of keys) {
        const { label, unit } = traitDefinitions[key];
        ui.trait.add(new Option(unit ? `${label} (${unit})` : label, key));
    }
    ui.trait.value = keys.includes(previous) ? previous : keys[0];
}

function renderHistory() {
    const frames = stats.frames;
    const currentSample = frame ?? frames.at(-1);
    const population = ui.traitPopulation.value;
    const trait = ui.trait.value;
    const showRabbitLineages = population === 'rabbits';
    const availableIds = new Set();
    for (const sample of frames) {
        for (const lineage of sample.lineages) {
            availableIds.add(lineage.id);
        }
    }

    const ids = [...availableIds].sort((a, b) => a - b);
    const options = ids.join(',');
    if (lineageOptions !== options) {
        ui.lineage.replaceChildren(new Option('All lineages', '0'));
        for (const id of ids) {
            ui.lineage.add(new Option(`Lineage ${id}`, id));
        }
        if (!availableIds.has(rabbitLineageId)) {
            rabbitLineageId = 0;
        }
        lineageOptions = options;
    }

    selectedLineageId = showRabbitLineages ? rabbitLineageId : 0;
    if (Number(ui.lineage.value) !== selectedLineageId) {
        ui.lineage.value = selectedLineageId;
    }
    ui.lineage.disabled = !showRabbitLineages || ids.length === 0;
    const selectedLineage = currentSample.lineages.find(lineage => lineage.id === selectedLineageId);
    let detail = '';
    if (selectedLineage) {
        const count = numberFormat.format(selectedLineage.count);
        const { label: traitLabel, unit } = traitDefinitions[trait];
        const mean = traitNumberFormat.format(selectedLineage.means[trait]);
        const suffix = unit === 'ticks' ? ' ticks' : unit ?? '';
        const label = selectedLineage.count === 1 ? 'rabbit' : 'rabbits';
        detail = `${count} ${label} recorded · Mean ${traitLabel.toLowerCase()} ${mean}${suffix}`;
    } else if (selectedLineageId) {
        detail = `No rabbits recorded in this lineage at tick ${numberFormat.format(currentSample.tick)}.`;
    }
    ui.lineageDetail.textContent = detail;
    ui.lineageDetail.hidden = !detail;

    const cursor = frame ? frames.indexOf(frame) : -1;
    const title = ui.trait.selectedOptions[0].text;
    statsRenderer.traitsCanvas.setAttribute('aria-label', `${title} over simulation time. Amber diamonds mark foxes born to rabbits.`);
    statsRenderer.renderTraits(frames, population, trait, selectedLineageId, cursor);
    statsRenderer.renderPopulation(frames, cursor);
}

function showFrame(nextFrame) {
    frame = nextFrame;
    renderControls();
    renderHistory();
    renderWorld();
    scheduleStep();
}

function step() {
    stepWorld(world);

    let terrain;
    if (world.tick % stats.sampleInterval === 0) {
        terrain = stats.measureWorldState(world);
        renderControls();
        renderHistory();
    }
    renderWorld(terrain);
    scheduleStep();
}

function scheduleStep() {
    clearTimeout(timer);
    cancelAnimationFrame(animation);
    const speed = settings.simSpeed.value;
    if (!paused && !frame && speed > 0) {
        if (speed >= 60) {
            animation = requestAnimationFrame(step);
        } else {
            timer = setTimeout(step, 1000 / speed);
        }
    }
}

canvasControls.on('click.canvas', (position, tool) => {
    const { x, y } = position;
    if (tool === 'inspect') {
        inspected = { x, y, animals: [world.rabbitField[x][y], world.wolfField[x][y]].filter(Boolean) };
    } else {
        const CreatureType = tool === 'predator' ? Wolf : Rabbit;
        const genetics = settings.genetics[CreatureType.name];
        addCreature(world, new CreatureType(position, {
            energyGiven: genetics.energyGiven.value,
            birthingEnergy: genetics.birthingEnergy.value,
            minEatEnergy: genetics.minEatEnergy?.value,
            moveProbability: genetics.moveProbability.value,
        }));
    }
    renderControls();
    renderWorld();
});

canvasControls.on('edit.canvas', (cells, blocked) => {
    for (const { x, y } of cells) {
        if (blocked) {
            world.grass[x][y] = grassBarrier;
            world.toughness[x][y] = 0.5;
            world.rabbitField[x][y] = null;
            world.wolfField[x][y] = null;
        } else if (world.grass[x][y] === grassBarrier) {
            world.grass[x][y] = 0;
        }
    }
    if (blocked) {
        world.rabbits = world.rabbits.filter(isPresent);
        world.wolves = world.wolves.filter(isPresent);
    }
    world.waste.terrainChanged(world.grass);
    renderControls();
    renderWorld();
});
canvasControls.connect();

ui.tool.addEventListener('change', () => {
    inspected = null;
    renderInspection();
    renderWorld();
});
ui.pause.addEventListener('click', () => {
    if (settings.simSpeed.value === 0) {
        paused = false;
        const slider = ui.playSpeed.querySelector('[name="simSpeed"]');
        slider.value = lastSpeed || 60;
        slider.dispatchEvent(new Event('input'));
        return;
    }
    paused = !paused;
    renderControls();
    scheduleStep();
});
ui.mapSize.addEventListener('change', renderMapSizeControls);
ui.mapSizeForm.addEventListener('submit', event => {
    event.preventDefault();
    if (ui.applyMapSize.disabled) {
        return;
    }

    const width = Number(ui.mapSize.value);
    const height = width / 2;
    world.grass = resizeField(world.grass, width, height, 1);
    world.toughness = resizeField(world.toughness, width, height, 0.5);
    world.rabbitField = resizeField(world.rabbitField, width, height, null);
    world.wolfField = resizeField(world.wolfField, width, height, null);
    world.width = width;
    world.height = height;
    if (liveLayers) prepareLiveLayers(world);
    world.waste.terrainChanged(world.grass);
    world.rabbits = world.rabbits.filter(isPresent);
    world.wolves = world.wolves.filter(isPresent);
    if (inspected && !inspected.animals.length && (inspected.x >= width || inspected.y >= height)) {
        inspected = null;
    }
    renderControls();
    renderWorld();
});
ui.timeline.addEventListener('input', () => showFrame(stats.frames[ui.timeline.valueAsNumber]));
ui.live.addEventListener('click', () => {
    showFrame(null);
    ui.timeline.focus();
});
ui.traitPopulation.addEventListener('change', updateTraitOptions);
ui.lineage.addEventListener('change', () => {
    rabbitLineageId = Number(ui.lineage.value);
});
for (const select of [ui.traitPopulation, ui.trait, ui.lineage]) {
    select.addEventListener('change', () => {
        renderHistory();
        renderWorld();
    });
}

settingsControls.on('change', path => {
    if (path === 'simSpeed') {
        lastSpeed = settings.simSpeed.value || lastSpeed;
        renderControls();
        scheduleStep();
    }
    renderWorld();
});

prepareLiveLayers(world);
updateTraitOptions();
const initialTerrain = stats.measureWorldState(world);
renderControls();
renderHistory();
renderWorld(initialTerrain);
new ResizeObserver(renderHistory).observe(statsRenderer.traitsCanvas);
scheduleStep();
