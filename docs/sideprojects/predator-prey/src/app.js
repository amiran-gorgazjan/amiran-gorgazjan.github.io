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
    rabbitCount: document.querySelector('#rabbit-count'),
    foxCount: document.querySelector('#fox-count'),
    mapStatus: document.querySelector('#map-status'),
    inspection: document.querySelector('#inspection'),
    inspectionDetail: document.querySelector('#inspection-detail'),
    traitPopulation: document.querySelector('#trait-population'),
    emptyTraits: document.querySelector('#empty-trait-history'),
    lineage: document.querySelector('#lineage'),
    lineageDetail: document.querySelector('#lineage-detail'),
    lineageSwatch: document.querySelector('#lineage-swatch'),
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
    rabbitField: create2dArray(null, width, height),
    rabbits: [],
    wolfField: create2dArray(null, width, height),
    wolves: [],

    recordPredatorBirth() {
        stats.pendingBirths.push(world.tick);
    },
};
let terrainRenderer = new TerrainRenderer(ctx, width, height);
let creatureRenderer = new CreatureRenderer(animalCtx, world);

const settingsControls = new SettingsControls(settings);
const canvasControls = new CanvasControls({ canvas: '#canvas', tool: '#canvas-tool' });
let frame = null;
let inspected = null;
let selectedLineageId = 0;
let lineageOptions = '';
let paused = false;
let lastSpeed = settings.simSpeed.value;
let timer;
let animation;

function renderWorld() {
    const displayed = frame ?? world;
    if (canvas.width !== displayed.width || canvas.height !== displayed.height) {
        canvas.width = displayed.width;
        canvas.height = displayed.height;
        terrainRenderer = new TerrainRenderer(ctx, displayed.width, displayed.height);
        creatureRenderer = new CreatureRenderer(animalCtx, displayed);
    }

    terrainRenderer.render(world.grass, frame?.terrain);
    const animal = frame ? null : inspected?.animals.find(isPresent);
    creatureRenderer.render(displayed, { selectedLineageId, inspected: animal });
}

function isPresent(animal) {
    const field = animal instanceof Rabbit ? world.rabbitField : world.wolfField;
    return field[animal.x]?.[animal.y] === animal;
}

function resizeField(field, width, height, fillValue) {
    return Array.from({ length: width }, (_, x) => {
        const column = field[x]?.slice(0, height) ?? [];
        const previousHeight = column.length;
        column.length = height;
        return column.fill(fillValue, previousHeight);
    });
}

function renderMapSizeControls() {
    const width = Number(ui.mapSize.value);
    ui.mapSize.disabled = frame !== null;
    ui.applyMapSize.disabled = frame !== null || width === world.width;
    ui.mapSizeCrop.hidden = width >= world.width;
}

function renderInspection() {
    ui.inspection.hidden = Boolean(frame) || ui.tool.value !== 'inspect';
    if (ui.inspection.hidden) {
        return;
    }
    if (!inspected) {
        ui.inspectionDetail.textContent = 'Click an animal to see its current energy and inherited traits.';
        return;
    }
    if (!inspected.animals.length) {
        ui.inspectionDetail.textContent = `Cell ${inspected.x}, ${inspected.y} is empty.`;
        return;
    }

    ui.inspectionDetail.textContent = inspected.animals.map(animal => {
        const role = animal instanceof Rabbit ? 'Rabbit' : 'Fox';
        const label = `${role} ${animal.id}`;
        if (!isPresent(animal)) {
            return `${label} died.`;
        }
        const family = animal.lineageId ? ` · Lineage ${animal.lineageId}` : '';
        const origin = animal.parentId === null ? 'Founder' : `Parent ${animal.parentId}`;
        return `${label}${family} · ${origin}\nEnergy ${numberFormat.format(animal.energy)} · Offspring energy ${numberFormat.format(animal.energyGiven)} · Birth threshold ${numberFormat.format(animal.birthingEnergy)} · Move chance ${numberFormat.format(animal.moveProbability * 100)}%`;
    }).join('\n');
}

function renderControls() {
    const viewingHistory = frame !== null;
    const displayed = frame ?? world;
    const advancing = !paused && settings.simSpeed.value > 0;
    ui.rabbitCount.textContent = numberFormat.format(displayed.rabbits.length);
    ui.foxCount.textContent = numberFormat.format(displayed.wolves.length);
    ui.mapStatus.textContent = viewingHistory ? 'Replay' : advancing ? 'Live' : 'Paused';
    ui.tool.disabled = viewingHistory;
    ui.pause.disabled = viewingHistory;
    ui.pause.textContent = advancing ? 'Pause' : 'Resume';
    ui.live.disabled = !viewingHistory;
    ui.timeline.max = stats.frames.length - 1;
    ui.timeline.disabled = stats.frames.length < 2;
    ui.timeline.value = viewingHistory ? stats.frames.indexOf(frame) : ui.timeline.max;
    ui.timelineValue.value = numberFormat.format(displayed.tick);
    ui.timeline.setAttribute('aria-valuetext', `Tick ${viewingHistory ? ui.timelineValue.value : numberFormat.format(stats.frames.at(-1).tick)}`);
    renderMapSizeControls();
    renderInspection();
}

function renderHistory() {
    const frames = stats.frames;
    const currentSample = frame ?? frames.at(-1);
    const population = ui.traitPopulation.value;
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
        const previous = ui.lineage.value;
        ui.lineage.replaceChildren(new Option('All lineages', '0'));
        for (const id of ids) {
            ui.lineage.add(new Option(`Lineage ${id}`, id));
        }
        ui.lineage.value = availableIds.has(Number(previous)) ? previous : '0';
        lineageOptions = options;
    }

    selectedLineageId = showRabbitLineages ? Number(ui.lineage.value) : 0;
    const selectedLineage = currentSample.lineages.find(lineage => lineage.id === selectedLineageId);
    ui.lineage.disabled = !showRabbitLineages || ids.length === 0;
    ui.lineageSwatch.hidden = !selectedLineageId;
    if (selectedLineageId) {
        const { color, shape } = lineageStyle(selectedLineageId);
        ui.lineageSwatch.dataset.shape = shape;
        ui.lineageSwatch.style.backgroundColor = color;
    }
    let detail = '';
    if (!showRabbitLineages) {
        detail = 'Rabbit lineages appear in the rabbit trait history.';
    } else if (selectedLineage) {
        const count = numberFormat.format(selectedLineage.count);
        const mean = numberFormat.format(selectedLineage.mean);
        const label = selectedLineage.count === 1 ? 'rabbit' : 'rabbits';
        detail = `${count} ${label} recorded · Mean offspring energy ${mean}`;
    } else if (selectedLineageId) {
        detail = `No rabbits recorded in this lineage at tick ${numberFormat.format(currentSample.tick)}.`;
    } else if (!ids.length) {
        detail = `Lineages appear after ${requiredSeparatedSamples} consecutive samples with distinct offspring energy and enough living descendants.`;
    }
    ui.lineageDetail.textContent = detail;
    ui.lineageDetail.hidden = !detail;

    const cursor = frame ? frames.indexOf(frame) : -1;
    ui.emptyTraits.hidden = statsRenderer.renderTraits(frames, population, selectedLineageId, cursor);
    ui.emptyTraits.textContent = showRabbitLineages
        ? 'Add a rabbit to see its inherited traits over time.' : 'Add a fox to see its inherited traits over time.';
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
    world.tick += 1;
    if (world.tick % 2 === 0) {
        updateGrass(world.grass, settings);
    }
    updateCreatures(world, 'rabbits');
    updateCreatures(world, 'wolves');
    removeCreatures(world, 'rabbits');

    if (world.tick % stats.sampleInterval === 0) {
        stats.measureWorldState(world);
        renderControls();
        renderHistory();
    }
    renderWorld();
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
            world.grass[x][y] = null;
            world.rabbitField[x][y] = null;
            world.wolfField[x][y] = null;
        } else if (world.grass[x][y] === null) {
            world.grass[x][y] = 0;
        }
    }
    if (blocked) {
        world.rabbits = world.rabbits.filter(isPresent);
        world.wolves = world.wolves.filter(isPresent);
    }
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
    world.rabbitField = resizeField(world.rabbitField, width, height, null);
    world.wolfField = resizeField(world.wolfField, width, height, null);
    world.width = width;
    world.height = height;
    world.rabbits = world.rabbits.filter(isPresent);
    world.wolves = world.wolves.filter(isPresent);
    if (inspected && !inspected.animals.length && (inspected.x >= width || inspected.y >= height)) {
        inspected = null;
    }
    renderControls();
    renderWorld();
});
ui.timeline.addEventListener('input', () => showFrame(stats.frames[ui.timeline.valueAsNumber]));
ui.live.addEventListener('click', () => showFrame(null));
for (const select of [ui.traitPopulation, ui.lineage]) {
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

stats.measureWorldState(world);
renderControls();
renderHistory();
renderWorld();
new ResizeObserver(renderHistory).observe(statsRenderer.traitsCanvas);
scheduleStep();
