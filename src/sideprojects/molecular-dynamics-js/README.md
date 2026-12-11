# molecular-dynamics-js
Simple Molecular Dynamics Simulator in JavaScript

## Rebuild the bundle

From this directory, install the demo's dependencies with `npm ci` and run `npm run build` to update `public/bundle.js`. Then run `bun run build` from the site root to copy the updated demo to `docs/sideprojects/molecular-dynamics-js/`.

# TODOs:
- Add Barnes-Hut algorithm. O(n^2) -> O(nlogn)
- Use PIXI.js as renderer
- Add video recording capabilities?
- Use number arrays instead of objects to represent particles (should speed up object copying for web workers)
- Add benchmarking capabilities (fps)
- Add manual particle creator
- Add world edge (particle going over the edge will be deleted from the world)
- Add center-of-mass or average x/y position camera option

# Done
- Add controllable camera
