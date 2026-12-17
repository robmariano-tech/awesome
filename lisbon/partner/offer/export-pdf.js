const { chromium } = require('playwright');
(async () => { const b = await chromium.launch(); const p = await b.newPage();
for (const [src, out] of [['offer-en.html','HYROBX-partnership-offer-EN.pdf'],['offer-pt.html','HYROBX-proposta-parceria-PT.pdf']]) {
  const fs = require('fs'); if (!fs.existsSync('/home/user/awesome/lisbon/partner/offer/' + src)) continue;
  await p.goto('file:///home/user/awesome/lisbon/partner/offer/' + src); await p.waitForTimeout(600);
  const h = await p.evaluate(() => document.querySelector('.page').scrollHeight); console.log(src, 'content height px', h);
  await p.pdf({ path: '/home/user/awesome/lisbon/partner/offer/' + out, format: 'A4', printBackground: true }); }
await b.close(); })();
