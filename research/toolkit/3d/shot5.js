const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file:///home/user/awesome/research/3d-walkthrough-friedrichstrasse-EN.html'); await p.waitForTimeout(3000);
  await p.evaluate(()=>{document.body.classList.add('collapsed'); window.__go(8);}); await p.waitForTimeout(1500);
  await p.screenshot({ path: process.argv[2]+'/c_turf.png', timeout: 120000 });
  await p.evaluate(()=>{window.__go(6);}); await p.waitForTimeout(1500);
  await p.screenshot({ path: process.argv[2]+'/c_str.png', timeout: 120000 });
  await p.evaluate(()=>{window.__wall(true); window.__mode('model');}); await p.waitForTimeout(1500);
  await p.screenshot({ path: process.argv[2]+'/c_model.png', timeout: 120000 });
  console.log('errors:', errs); await b.close();
})();
