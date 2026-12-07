const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  await p.goto('file:///home/user/awesome/research/HYROBX-deal-options-for-advice.html'); await p.waitForTimeout(1000);
  await p.pdf({ path: '/home/user/awesome/research/HYROBX-deal-options-for-advice.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
  await b.close();
})();
