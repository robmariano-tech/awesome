const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1123, height: 794 }, deviceScaleFactor: 2 });
await p.goto('file:///home/user/awesome/lisbon/CLUB1062-HYROBX-hub-2D-plan.html'); await p.waitForTimeout(500);
await p.screenshot({ path: '/home/user/awesome/lisbon/CLUB1062-HYROBX-hub-2D-plan.png' });
await p.pdf({ path: '/home/user/awesome/lisbon/CLUB1062-HYROBX-hub-2D-plan.pdf', width: '297mm', height: '210mm', printBackground: true });
await b.close(); })();
