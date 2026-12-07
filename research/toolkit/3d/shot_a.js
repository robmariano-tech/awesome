const { chromium } = require('playwright');
(async () => {
  const out = process.argv[2];
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file:///home/user/awesome/research/HYROBX-house-3D-app.html'); await p.waitForTimeout(3500);
  await p.screenshot({ path: `${out}/0_welcome.jpg`, quality: 80, timeout: 180000 });
  await p.click('#explore'); await p.evaluate(()=>document.body.classList.add('collapsed')); await p.waitForTimeout(1200);
  const shots = [
    ['1_eg_doll', ()=>{ __api.showFloor('eg'); __api.overview(); }],
    ['2_eg_walk_front', ()=>{ __api.enterWalk({x:21.3, z:7.4, yaw: 0.35, pitch:-0.05}); }],
    ['3_eg_strength', ()=>{ __api.enterWalk({x:15.2, z:1.3, yaw: 2.2, pitch:-0.08}); }],
    ['4_eg_sunset', ()=>{ __api.setTime(0.6); __api.enterWalk({x:9.5, z:2.6, yaw: -2.0, pitch:-0.06}); }],
    ['5_kg_doll', ()=>{ __api.setTime(0.35); __api.showFloor('kg'); __api.overview(); }],
    ['6_kg_mat', ()=>{ __api.enterWalk({x:15.3, z:4.8, yaw: -1.9, pitch:-0.1}); }],
    ['7_eg_light_style', ()=>{ __api.showFloor('eg'); __api.setStyle('light'); __api.enterWalk({x:15.2, z:1.3, yaw: 2.2, pitch:-0.08}); }],
  ];
  for (const [n, fn] of shots) { await p.evaluate(fn); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}/${n}.jpg`, quality: 82, timeout: 180000 }); }
  console.log('errors:', errs); await b.close();
})();
