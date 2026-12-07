const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 960, height: 600 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file:///home/user/awesome/research/passeio-3d-friedrichstrasse.html');
  await p.waitForTimeout(3000);
  await p.evaluate(()=>document.body.classList.add('collapsed'));
  const shots = process.argv[3] ? process.argv[3].split(',').map(Number) : [0,1,2,3,4,5,6,7,8];
  for (const i of shots) { await p.evaluate(i=>window.__go(i), i); await p.waitForTimeout(1500); await p.screenshot({ path: `${process.argv[2]}/t${i}.png`, timeout: 120000 }); }
  await p.evaluate(()=>window.__mode('model')); await p.waitForTimeout(1500); await p.screenshot({ path: `${process.argv[2]}/tm.png`, timeout: 120000 });
  console.log('errors:', errs);
  await b.close();
})();
