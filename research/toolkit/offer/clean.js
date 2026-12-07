const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1200, height: 700 } });
  await p.goto('file:///home/user/awesome/research/HYROBX-house-3D-app.html'); await p.waitForTimeout(3000);
  await p.click('#explore'); await p.addStyleTag({ content: '#panel,#top-right,#pad,#sel,#label{display:none!important}' });
  const shots = [['c_strength', ()=>{ __api.showFloor('eg'); __api.enterWalk({x:15.2, z:1.3, yaw: 2.2, pitch:-0.08}); }],
    ['c_turf', ()=>{ __api.enterWalk({x:13.6, z:4.6, yaw: -1.2, pitch:-0.12}); }],
    ['c_mat', ()=>{ __api.showFloor('kg'); __api.enterWalk({x:15.4, z:2.6, yaw: -1.57, pitch:-0.12}); }]];
  for (const [n, fn] of shots) { await p.evaluate(fn); await p.waitForTimeout(1500); await p.screenshot({ path: `${n}.jpg`, quality: 84, timeout: 180000 }); }
  await b.close();
})();
