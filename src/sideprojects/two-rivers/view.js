import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { landscape } from './land.js';
import { models } from './models.js';
export function view(canvas, select, hover) {
    const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(),
        camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 250);
    camera.position.set(11, 31, 49);
    const controls = new OrbitControls(camera, canvas);
    controls.target.set(0, 3.0, 0);
    controls.minPolarAngle = 0.1;
    controls.maxPolarAngle = 1.34;
    controls.minZoom = 0.65;
    controls.maxZoom = 5;
    controls.update();
    controls.saveState();
    const sun = new T.DirectionalLight('#fff1cd', 2.08);
    sun.position.set(-16, 28, 12);
    sun.castShadow = true;
    Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 0.1, far: 80 });
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.025;
    const sky = new T.HemisphereLight('#fffaff', '#c0d8e6', 1.72);
    scene.add(sun, sky);
    function resize() {
        const { clientWidth: w, clientHeight: h } = canvas;
        if (!w || !h) return;
        renderer.setSize(w, h, false);
        const height = Math.max(30, (38 * h) / w);
        camera.top = height / 2;
        camera.bottom = -camera.top;
        camera.right = (height * w) / h / 2;
        camera.left = -camera.right;
        camera.updateProjectionMatrix();
    }
    new ResizeObserver(resize).observe(canvas);
    resize();
    const ray = new T.Raycaster(),
        pointer = new T.Vector2();
    let land,
        water,
        surfaces,
        rotors,
        foam,
        foamObj,
        ids,
        root,
        grid,
        selected = -1;
    const outline = new T.LineLoop(
        new T.BufferGeometry(),
        new T.LineBasicMaterial({ color: 0xffffff, depthTest: false }),
    );
    outline.renderOrder = 10;
    outline.visible = false;
    scene.add(outline);
    const previewLine = new T.LineSegments(
        new T.BufferGeometry(),
        new T.LineBasicMaterial({ depthTest: false, transparent: true, opacity: 0.93 }),
    );
    previewLine.renderOrder = 9;
    scene.add(previewLine);
    function preview(valid, edges = [], color = '#ffee75') {
        outline.material.color.set(valid ? '#ffffff' : '#ff623f');
        previewLine.material.color.set(color);
        previewLine.geometry.dispose();
        previewLine.geometry = new T.BufferGeometry().setFromPoints(
            edges.map((i) => surfaces[i].center),
        );
    }
    function highlight(i) {
        selected = i;
        outline.visible = i >= 0;
        if (i < 0) return;
        outline.geometry.dispose();
        outline.geometry = new T.BufferGeometry().setFromPoints(surfaces[i].outline);
    }
    function pick(e) {
        pointer.set((e.clientX / canvas.clientWidth) * 2 - 1, 1 - (e.clientY / canvas.clientHeight) * 2);
        ray.setFromCamera(pointer, camera);
        const hit = ray.intersectObjects([land, water])[0];
        if (!hit) return -1;
        if (hit.object === land) return ids[hit.faceIndex];
        const p = hit.point;
        let near = Infinity,
            index = -1;
        surfaces.forEach(({ center: c }, i) => {
            const d = (p.x - c.x) ** 2 + (p.z - c.z) ** 2;
            if (d < near) {
                near = d;
                index = i;
            }
        });
        return index;
    }
    let down;
    canvas.addEventListener('pointerdown', (e) => {
        down = e.isPrimary && e.button === 0 ? e : null;
    });
    canvas.addEventListener('pointermove', (e) => {
        if (down && Math.hypot(down.clientX - e.clientX, down.clientY - e.clientY) > 5) down = null;
        if (e.buttons || e.pointerType === 'touch') {
            highlight(-1);
            hover(-1);
            return;
        }
        const i = pick(e);
        if (selected !== i) {
            highlight(i);
            hover(i);
        }
    });
    canvas.addEventListener('pointerleave', () => {
        highlight(-1);
        hover(-1);
    });
    canvas.addEventListener('pointerup', (e) => {
        if (down && e.pointerId === down.pointerId) {
            const i = pick(e);
            if (i >= 0) {
                highlight(i);
                select(i);
            }
        }
        down = null;
    });
    function build(w, overlay) {
        if (root) {
            scene.remove(root);
            root.traverse((obj) => {
                obj.geometry?.dispose();
                obj.material?.dispose();
            });
        }
        root = new T.Group();
        scene.add(root);
        const data = landscape(w);
        ({ surfaces, ids, foam } = data);
        const mat = new T.MeshStandardMaterial({
            vertexColors: true,
            flatShading: true,
            side: T.DoubleSide,
            roughness: 0.91,
        });
        land = data.ground.mesh(mat);
        land.castShadow = true;
        water = data.water.mesh(
            new T.MeshStandardMaterial({ vertexColors: true, side: T.DoubleSide, roughness: 0.32 }),
        );
        grid = new T.LineSegments(
            new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(data.lines, 3)),
            new T.LineBasicMaterial({ color: '#31574a', transparent: true, opacity: 0.23 }),
        );
        const assets = models(w, surfaces, mat, overlay === 'grid');
        rotors = assets.rotors;
        foamObj = new T.Points(
            new T.BufferGeometry().setAttribute(
                'position',
                new T.BufferAttribute(new Float32Array(foam.length * 3), 3),
            ),
            new T.PointsMaterial({
                color: '#e4ffff',
                size: 2 * renderer.getPixelRatio(),
                sizeAttenuation: false,
            }),
        );
        foamObj.frustumCulled = false;
        root.add(land, water, grid, assets.group, foamObj);
        highlight(selected);
    }
    function draw(skyState, time, speed, showGrid) {
        const light = 0.12 + 0.88 * Math.min(1, 1.35 * Math.sqrt(skyState.sun));
        sun.intensity = 2.1 * light;
        sky.intensity = 1.19 + 0.57 * light;
        sky.color.set('#abbefa').lerp(new T.Color('#fffaff'), light);

        grid.visible = showGrid;
        for (const { obj, wheel } of rotors)
            obj.rotation.z -= speed * (wheel ? 0.55 : skyState.wind * 2);
        const pos = foamObj.geometry.attributes.position;
        foam.forEach(([a, b], i) => {
            const p = a.clone().lerp(b, (time + i * 0.37) % 1);
            pos.setXYZ(i, p.x, p.y + 0.065, p.z);
        });
        pos.needsUpdate = true;
        renderer.render(scene, camera);
    }
    function cameraAction(id) {
        if (id === 'home') controls.reset();
        else {
            camera.zoom = T.MathUtils.clamp(camera.zoom * (id === 'in' ? 1.25 : 0.8), 0.65, 5);
            camera.updateProjectionMatrix();
        }
    }
    return { build, draw, cameraAction, preview };
}
