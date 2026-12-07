const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 1000 } });
for (const f of ['eg', 'kg']) { await p.goto(`file://${__dirname}/plan2d-${f}.html`); await (await p.$('#cap')).screenshot({ path: `${__dirname}/av/plan2d-${f}.png` }); }
await b.close(); })();
