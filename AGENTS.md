# Working on Verdant

Verdant is a client-side TypeScript and Three.js application built with Vite. The default branch is `main`.

## Local workflow

- Install dependencies with `npm ci`. Use Node.js 20.19+ on the 20.x line or Node.js 22.12+.
- Run `npm run dev` and open the printed URL in a WebGL 2 browser.
- Run `npm run build` before submitting changes. It runs TypeScript checking and the production build. Use `npm run preview` to serve the built bundle locally.
- For UI or rendering changes, also verify the affected flow in the browser. Check Studio and Forest when changing shared scene code. Use `images/` for README screenshots.

## Code map

| Path | Responsibility |
| --- | --- |
| `src/main.ts` | DOM, editor state, input handling, mode switching, and interaction with the renderer |
| `src/style.css` | Interface layout, themes, responsive styling, and viewport overlays |
| `src/plants.ts` | Seeded geometry generation, L-system parsing and growth, and branch and organ data |
| `src/catalogue.ts` | Preset specimens and wild plant generation |
| `src/stage.ts` | Three.js scene, camera controls, picking, growth playback, and exports |
| `src/woodland.ts` | Seeded forest distribution and streamed terrain |
| `src/atmosphere.ts` | Sky, wind, wildlife, and ambient audio |
| `src/project.ts` | Scene settings, collection types, defaults, and local storage |

Keep seeded generation deterministic so saved specimens and woodland snapshots reproduce. Preserve compatibility with existing collection data, restored sessions, and Studio share links when editing data shapes. Follow the renderer's existing resource ownership and disposal patterns when replacing meshes, materials, or terrain chunks.
