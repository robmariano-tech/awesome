const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file:///home/user/awesome/research/HYROBX-ground-floor-plan.html'); await p.waitForTimeout(500);
await p.pdf({ path: '/home/user/awesome/research/HYROBX-ground-floor-plan.pdf', printBackground: true, preferCSSPageSize: true }); await b.close(); })();
