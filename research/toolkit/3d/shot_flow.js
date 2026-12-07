const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ deviceScaleFactor: 2, viewport: { width: 1600, height: 1000 } });
await p.goto(`file://${__dirname}/plan-flow.html`); await (await p.$('#cap')).screenshot({ path: `${__dirname}/av/plan-flow.png` }); await b.close(); })();
