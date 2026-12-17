const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
  const errs=[]; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type()==='error') errs.push(m.text()); });
  await p.goto('file:///home/user/awesome/lisbon/CLUB1062-HYROBX-hub-3D.html'); await p.waitForTimeout(2500);
  await p.click('#explore'); await p.waitForTimeout(800);
  await p.screenshot({ path: 'v_overview.png' });
  const shots = [
    ['m_hot', () => { __api.setMode('hot'); __api.enterWalk({ x: 9.6, z: 9.6, yaw: 0.45, pitch: -0.1 }); }],
    ['m_hybrid', () => { __api.setMode('hybrid'); __api.enterWalk({ x: 11.2, z: 9.4, yaw: 1.25, pitch: -0.16 }); }],
    ['m_mobility', () => { __api.setMode('mobility'); __api.enterWalk({ x: 9.6, z: 9.6, yaw: 0.6, pitch: -0.18 }); }],
    ['m_mind', () => { __api.setTheme('ocean'); __api.enterWalk({ x: 2.2, z: 7.2, yaw: -1.35, pitch: -0.02 }); }],
    ['m_reformer', () => { __api.setMode('hot'); __api.enterWalk({ x: 13.9, z: 9.6, yaw: -0.55, pitch: -0.14 }); }],
    ['m_lounge', () => { __api.enterWalk({ x: 12.9, z: 14.6, yaw: -0.85, pitch: -0.1 }); }],
    ['v_plan', () => { __api.planView(); }],
  ];
  for (const [n, fn] of shots) { await p.evaluate(fn); await p.waitForTimeout(1200); await p.screenshot({ path: n + '.png', timeout: 180000 }); }
  console.log('errors', JSON.stringify(errs));
  await b.close();
})();
