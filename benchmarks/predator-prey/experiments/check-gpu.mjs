import { experiment } from './variants.mjs';
import { simulation, local } from '../simulation.mjs';
import { fixture } from '../fixtures.mjs';
import { runPage } from '../chrome.mjs';

const saved = [300, 600].map(width => fixture(width).saved);
const mode = process.argv[2] ?? 'live';
const report = runPage(`<!doctype html><body><script>
try {
    const verify = ((Math) => {
        ${mode === 'live' ? simulation() : experiment(simulation('ccdf65f'), mode)}
        ${local('layers.js')}
        return saved => {
            const world = restore(saved);
            const { width, height } = world;
            const cpu = canvasLayers(width, height);
            const gpu = typeof gpuLayers === 'function' ? gpuLayers(width, height) : liveLayersForTest(width, height);
            const diffs = [0, 0];
            const endpoints = [0, 0];
            const maxChannelError = [0, 0];
            for (let i = 0; i <= 20; i++) {
                if (i) stepWorld(world);
                const tones = i && world.tick % stats.sampleInterval === 0 ? stats.measureWorldState(world) : undefined;
                for (let j = 0; j < 2; j++) {
                    cpu[j].render(world, tones);
                    gpu[j].render(world, tones);
                    const a = cpu[j].pixels(), b = gpu[j].pixels();
                    for (let k = 0; k < a.length; k++) {
                        if (a[k] === b[k]) continue;
                        diffs[j]++;
                        if (i === 0 || i === 20) endpoints[j]++;
                        for (let bit = 0; bit < 32; bit += 8) {
                            const delta = Math.abs(((a[k] >>> bit) & 255) - ((b[k] >>> bit) & 255));
                            maxChannelError[j] = Math.max(maxChannelError[j], delta);
                        }
                    }
                }
            }
            return { width, diffs, endpoints, maxChannelError };
        };
    })(Object.create(Math));
    const checks = JSON.parse('${JSON.stringify(saved)}').map(verify);
    document.body.textContent = JSON.stringify({ renderer: globalThis.renderer, checks });
} catch(error) {
    document.body.textContent = JSON.stringify({ error: error.stack });
}
</script>`);
console.log(JSON.stringify(report, null, 2));
