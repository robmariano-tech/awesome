const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
await p.goto('file://' + __dirname + '/offer.html'); await p.waitForTimeout(800);
await p.pdf({ path: '/home/user/awesome/research/HYROBX-partnership-proposal.pdf', format: 'A4', printBackground: true }); await b.close(); })();
