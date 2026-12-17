# Lisbon hub — 3D app + 2D plan (sources)

- `hub-app.js` — three.js app (two-room hub, HYROBX room with 4 modes, walk, plan view, guided tour).
- `hub-shell.html` — UI shell; the bundle is injected at `/*BUNDLE*/`.
- Build: `npm i three@0.170.0 esbuild@0.24.0`, then `npx esbuild hub-app.js --bundle --minify --format=iife --outfile=bundle.js` and inject into the shell → `lisbon/CLUB1062-HYROBX-hub-3D.html`.
- `plan2d_hub.py` → `lisbon/CLUB1062-HYROBX-hub-2D-plan.html`; `plan-export.js` renders PNG + PDF.
- `renders.js` → `lisbon/renders/*.jpg` (Playwright with swiftshader WebGL).
- Layout is schematic (20 × 15 m, ~290 m² net), not a surveyed building.
