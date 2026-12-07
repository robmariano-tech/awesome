const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto('file:///home/user/awesome/research/3d-walkthrough-friedrichstrasse-EN.html'); await p.waitForTimeout(3500);
  await p.evaluate(()=>{ document.querySelector('#panel').style.display='none'; document.querySelector('#pad').style.display='none'; document.querySelector('#where').style.display='none'; });
  const shot = async (name, fn, arg) => { await p.evaluate(fn, arg); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${name}.jpg`, quality: 82, timeout: 180000 }); };
  // await shot('01_facade', ()=>window.__go(0));
  // await shot('02_cafe', ()=>window.__go(1));
  // await shot('03_reformer', ()=>window.__go(3));
  // await shot('04_strength', ()=>{window.__scenario('A'); window.__go(6);});
  // await shot('05_turf', ()=>window.__go(8));
  for (const k of ['A','M','B']) await shot('06_cond_'+k, (kk)=>{ window.__scenario(kk); window.__go(7); }, k);
  await shot('07_model', ()=>{ window.__scenario('A'); window.__mode('model'); });
  console.log('errors:', errs); await b.close();
})();
