const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'] });
  const p = await b.newPage({ viewport: { width: 1600, height: 900 } });
  await p.goto('file:///home/user/awesome/lisbon/CLUB1062-HYROBX-hub-3D.html'); await p.waitForTimeout(2500);
  await p.click('#explore'); await p.addStyleTag({ content: '#panel,#pad,#cap,#tour-ui{display:none!important}' });
  const shots = [
    ['01-overview', () => { __api.setMode('hot'); __api.overview(); }],
    ['02-hot-performance', () => { __api.setMode('hot'); __api.enterWalk({ x: 9.6, z: 9.6, yaw: 0.45, pitch: -0.1 }); }],
    ['03-hybrid-arena', () => { __api.setMode('hybrid'); __api.enterWalk({ x: 11.2, z: 9.4, yaw: 1.25, pitch: -0.16 }); }],
    ['04-mobility', () => { __api.setMode('mobility'); __api.enterWalk({ x: 9.6, z: 9.6, yaw: 0.6, pitch: -0.18 }); }],
    ['05-mind-ocean', () => { __api.setTheme('ocean'); __api.enterWalk({ x: 2.2, z: 7.2, yaw: -1.35, pitch: -0.02 }); }],
    ['06-mind-cosmic', () => { __api.setTheme('cosmic'); __api.enterWalk({ x: 2.2, z: 7.2, yaw: -1.35, pitch: -0.02 }); }],
    ['07-reformer-club1062', () => { __api.setMode('hot'); __api.enterWalk({ x: 13.9, z: 9.6, yaw: -0.55, pitch: -0.14 }); }],
    ['08-reception-lounge', () => { __api.enterWalk({ x: 12.9, z: 14.6, yaw: -0.85, pitch: -0.1 }); }],
  ];
  for (const [n, fn] of shots) { await p.evaluate(fn); await p.waitForTimeout(1300); await p.screenshot({ path: '/home/user/awesome/lisbon/renders/' + n + '.jpg', type: 'jpeg', quality: 85, timeout: 180000 }); }
  await b.close();
})();
