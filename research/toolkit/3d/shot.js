const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1400, height: 850 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file:///home/user/awesome/research/subsolo-3d-friedrichstrasse.html');
  await p.waitForTimeout(2500);
  await p.screenshot({ path: process.argv[2] + '/iso.png' });
  await p.click('#v-top'); await p.waitForTimeout(1200); await p.screenshot({ path: process.argv[2] + '/top.png' });
  await p.click('#v-str'); await p.waitForTimeout(1200); await p.screenshot({ path: process.argv[2] + '/str.png' });
  await p.click('#v-hyb'); await p.waitForTimeout(1200); await p.screenshot({ path: process.argv[2] + '/hyb.png' });
  console.log('errors:', errs);
  await b.close();
})();
