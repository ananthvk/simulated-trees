# Verdant

Verdant is a browser-based studio for growing procedural 3D plants and assembling them into woodlands. Start with a species from the tray or generate a wild seed, shape the plant in the viewport, then place copies in a forest or export a model.

![Verdant Studio with an English oak and the tree structure controls open](images/studio.png)

## Run locally

Use Node.js 20.19+ on the 20.x line or Node.js 22.12+, npm, and a browser with WebGL 2 enabled.

```sh
git clone https://github.com/ananthvk/simulated-trees.git
cd simulated-trees
npm ci
npm run dev
```

Open the URL Vite prints, usually `http://localhost:5173`. To build and preview the production bundle, run `npm run build` followed by `npm run preview`.

Verdant runs entirely in the browser. Saved plants, forests, and preferences are stored locally in the browser profile.

## Studio

- Pick a preset from the tray. Open **Tree** to change the plant's architecture, foliage, flowers, and lighting, or grow a specimen from your own L-system grammar.
- Drag the viewport to orbit, scroll to zoom, and right-drag to pan. Click a branch to inspect it, drag a bud to bend it, or graft a leaf, flower, fruit, or cap. Press **H** to toggle the buds and handles.
- Scrub the growth timeline or click the growth label to play it. Use **Save** to keep the specimen in your tray or **Share** to copy a link to it.
- Use **Export** to download a PNG render, a PNG growth strip, or a GLB or OBJ model.

![A flowering Cherry Blossom specimen in the Verdant Studio viewport](images/cherry.png)

## Forest

- Switch to **Forest** to explore seeded terrain populated with trees and understory plants. Open **Woodland** to adjust distribution, sky, fog, and wind.
- Select a specimen and use **Place a copy** to plant it on the terrain. **My trees only** switches to manual planting. Use **W**, **A**, **S**, and **D** to move, and **[** and **]** to change elevation.
- Save a woodland snapshot to reopen it from the tray, or export a render or GLB scene.

![Verdant Forest mode showing procedural woodland terrain and vegetation](images/woodland.png)

Built with TypeScript, Three.js, and Vite.
