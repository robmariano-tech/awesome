# Toolkit (reusable from the Berlin HYROBX work)

- `3d/app.js` + `app.html` — three.js studio app (edit / walk / tour / styles). Bundle: `npx esbuild app.js --bundle --minify --format=iife`, inject at `/*BUNDLE*/`.
- `3d/plan2d*.js`, `plan_flow.js`, `shot2d.js`, `shot_flow.js` — SVG 2D floor plans + class-flow plans, screenshotted with Playwright.
- `xl/build.py` — business model workbook (openpyxl, live formulas, yellow inputs). `xl/equip2.py` — equipment price options (Lean/Mid/Premium + Nike).
- `offer/` — HTML → A4 PDF proposal (Playwright `page.pdf`).
