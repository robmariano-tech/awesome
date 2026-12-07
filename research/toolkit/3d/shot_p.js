const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file:///home/user/awesome/research/HYROBX-top-floor-planner.html'); await p.waitForTimeout(3500);
  for (const v of (process.argv[3]||'iso,top,window,front,strength,back').split(',')) { await p.evaluate((v)=>{ document.body.classList.add('collapsed'); window.__view(v); }, v); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${v}.jpg`, quality: 85, timeout: 180000 }); }
  console.log('errors:', errs); await b.close();
})();
