const numberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 2 });
const traitNumberFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 });

function addChartMarker(path, x, y, radius, shape) {
    if (shape === 'circle') {
        path.moveTo(x + radius, y);
        path.arc(x, y, radius, 0, Math.PI * 2);
    } else if (shape === 'square') {
        path.rect(x - radius, y - radius, radius * 2, radius * 2);
    } else {
        path.moveTo(x, y - radius);
        if (shape === 'diamond') {
            path.lineTo(x + radius, y);
            path.lineTo(x, y + radius);
            path.lineTo(x - radius, y);
        } else {
            path.lineTo(x + radius, y + radius);
            path.lineTo(x - radius, y + radius);
        }
    }
}

function tickStep(span, count) {
    const target = span / count;
    const power = 10 ** Math.floor(Math.log10(target));
    return ([1, 2, 5, 10].find(step => step * power >= target)) * power;
}

function axisTicks({ min, max, step, logScale, binSize }) {
    // Narrow log ranges may contain no powers of ten. Label intermediate values.
    if (!logScale || max / min < 5) {
        const first = logScale ? Math.ceil(min / step) * step : min;
        const last = logScale ? Math.floor(max / step) * step : max;
        const count = Math.round((last - first) / step);
        return Array.from({ length: count + 1 }, (_, i) => first + i * step);
    }

    const ticks = [];
    const multiples = max / min > 100 ? [1] : [1, 2, 5];
    for (let power = Math.floor(Math.log10(min)); power <= Math.log10(max); power++) {
        for (const multiple of multiples) {
            const value = multiple * 10 ** power;
            if (value >= Math.max(min, binSize) && value <= max) ticks.push(value);
        }
    }
    return ticks;
}

function chartLayout(canvas, frames, axis) {
    const { min, max, logScale } = axis;
    const { width, height } = canvas.getBoundingClientRect();
    const scale = window.devicePixelRatio || 1;
    const physicalWidth = Math.round(width * scale);
    const physicalHeight = Math.round(height * scale);
    if (canvas.width !== physicalWidth || canvas.height !== physicalHeight) {
        canvas.width = physicalWidth;
        canvas.height = physicalHeight;
    }

    const ctx = canvas.getContext('2d');
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, width, height);

    const left = 46;
    const right = width - 18;
    const top = 13;
    const bottom = height - 33;
    const columnWidth = (right - left) / frames.length;
    const x = index => left + (index + 0.5) * columnWidth;
    const logSpan = logScale && Math.log(max / min);
    const y = logScale
        ? value => bottom - (bottom - top) * Math.log(Math.max(min, value) / min) / logSpan
        : value => bottom - (bottom - top) * (value - min) / (max - min);
    ctx.fillStyle = '#a7b5ab';
    ctx.strokeStyle = '#36413c';
    ctx.lineWidth = 1;
    ctx.font = '11px system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';

    for (const value of axisTicks(axis)) {
        ctx.beginPath();
        ctx.moveTo(left, y(value));
        ctx.lineTo(right, y(value));
        ctx.stroke();
        ctx.fillText(traitNumberFormat.format(value), left - 6, y(value));
    }

    // Center the ticks under their samples, but keep both endpoint labels inside the plot.
    const last = frames.length - 1;
    const labels = last < 5 ? [0, last] : [0, Math.round(last / 2), last];
    for (const index of new Set(labels)) {
        ctx.textAlign = index === 0 && last ? 'left' : index === last && last ? 'right' : 'center';
        ctx.fillText(numberFormat.format(frames[index].tick), x(index), bottom + 21);
    }

    return { ctx, x, y, top, bottom, left, columnWidth };
}

function drawPlayhead({ ctx, x, top, bottom }, index) {
    ctx.strokeStyle = '#c9d5cd';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x(index), top);
    ctx.lineTo(x(index), bottom + 6);
    ctx.stroke();
}

const statsRenderer = {
    traitsCanvas: document.querySelector('#trait-history'),
    populationCanvas: document.querySelector('#population-history'),

    renderTraits(frames, population, trait, lineageId, cursor) {
        const { scale, logScale, max: upperLimit = Infinity } = traitDefinitions[trait];
        const binSize = 1 / scale;
        let smallest = Infinity;
        let largest = 0;
        let busiest = 0;
        for (const frame of frames) {
            for (const [bin, count] of frame.traits[population][trait]) {
                smallest = Math.min(smallest, bin);
                largest = Math.max(largest, bin);
                busiest = Math.max(busiest, count);
            }
        }

        const span = 12 * binSize;
        const minValue = busiest ? Math.max(0, Math.min(smallest - 2.5 * binSize, upperLimit - span)) : 0;
        const maxValue = busiest ? Math.max(largest + 2.5 * binSize, minValue + span) : Math.max(1, span);
        const step = tickStep(maxValue - minValue, 4);
        const layout = chartLayout(this.traitsCanvas, frames, {
            // A positive energy can round to zero. Keep that bin at the lower edge.
            min: logScale ? Math.max(binSize / 2, minValue) : Math.floor(minValue / step) * step,
            max: logScale ? maxValue : Math.min(upperLimit, Math.ceil(maxValue / step) * step),
            step, logScale, binSize,
        });
        const { ctx, x, y, bottom, left, columnWidth } = layout;

        ctx.fillStyle = { rabbits: rabbitColor, wolves: predatorColor, vegetation: '#8bdb74' }[population];
        for (const [i, frame] of frames.entries()) {
            for (const [bin, count] of frame.traits[population][trait]) {
                ctx.globalAlpha = 0.15 + 0.8 * Math.sqrt(count / busiest);
                const top = y(bin + binSize / 2);
                const height = y(bin - binSize / 2) - top;
                const binHeight = Math.max(1.5, height);
                ctx.fillRect(x(i) - columnWidth / 2, top - (binHeight - height) / 2, columnWidth + 0.15, binHeight);
            }
        }
        ctx.globalAlpha = 1;

        if (population === 'rabbits') {
            this.renderLineages(frames, trait, lineageId, cursor, layout);
        }
        const birthMarkers = new Path2D();
        for (const [i, frame] of frames.entries()) {
            for (const tick of frame.predatorBirths) {
                const px = x(i) - columnWidth * (frame.tick - tick) / stats.sampleInterval;
                addChartMarker(birthMarkers, Math.max(left, px), bottom + 7, 3, 'diamond');
            }
        }
        ctx.fillStyle = predatorColor;
        ctx.fill(birthMarkers);
        if (cursor >= 0) {
            drawPlayhead(layout, cursor);
        }
    },

    renderLineages(frames, trait, lineageId, cursor, { ctx, x, y }) {
        const traces = new Map();
        for (const [i, frame] of frames.entries()) {
            for (const lineage of frame.lineages) {
                if (!lineageId || lineage.id === lineageId) {
                    if (!traces.has(lineage.id)) {
                        traces.set(lineage.id, []);
                    }
                    traces.get(lineage.id).push({ index: i, mean: lineage.means[trait] });
                }
            }
        }

        for (const [id, points] of traces) {
            const { color, shape } = lineageStyle(id);
            ctx.strokeStyle = color;
            ctx.fillStyle = color;
            ctx.lineWidth = lineageId ? 2 : 1.25;
            ctx.beginPath();
            let lastIndex = -2;
            let marker = points.at(-1);
            for (const point of points) {
                const px = x(point.index);
                const py = y(point.mean);
                if (point.index === lastIndex + 1) {
                    ctx.lineTo(px, py);
                } else {
                    ctx.moveTo(px, py);
                }
                if (point.index === cursor) {
                    marker = point;
                }
                lastIndex = point.index;
            }
            ctx.stroke();

            const symbol = new Path2D();
            addChartMarker(symbol, x(marker.index), y(marker.mean), 3, shape);
            ctx.fill(symbol);
        }
    },

    renderPopulation(frames, cursor) {
        let maxPopulation = 1;
        for (const frame of frames) {
            maxPopulation = Math.max(maxPopulation, frame.rabbits.length, frame.wolves.length);
        }

        const step = Math.max(1, tickStep(maxPopulation, 3));
        const layout = chartLayout(this.populationCanvas, frames, {
            min: 0,
            max: Math.ceil(maxPopulation / step) * step,
            step,
        });
        const { ctx, x, y } = layout;
        for (const [population, color] of [['rabbits', rabbitColor], ['wolves', predatorColor]]) {
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(x(0), y(frames[0][population].length));
            for (let i = 1; i < frames.length; i++) {
                ctx.lineTo(x(i), y(frames[i][population].length));
            }
            ctx.stroke();
        }
        if (cursor >= 0) {
            drawPlayhead(layout, cursor);
        }
    },
};
