const { EG, KG, DEFAULT, LIB } = require('./plan2d-data.js');
const fs = require('fs');
const K = 56, X0 = -3.0, Z0 = -1.4;               // px per metre, origin
const px = (x) => ((x - X0) * K).toFixed(1), pz = (z) => ((z - Z0) * K).toFixed(1);
const CAT = {
  cardio: ['#3b6ea8', ['treadmill', 'skierg', 'rower', 'assault', 'strengtherg', 'bikeerg']],
  strength: ['#26262a', ['rig', 'rack', 'storage', 'platform', 'bench', 'barbells', 'landmine', 'plyo']],
  hyrox: ['#c0392b', ['wallball', 'sled']],
  turf: ['#2f6b45', ['turf']],
  mat: ['#7d9484', ['yogamat', 'stage', 'props', 'mirror']],
  recovery: ['#b08d6e', ['plinth', 'wallbars', 'roller']],
  furniture: ['#8f8b84', ['lockers', 'sofa', 'plant']],
  media: ['#6b5fd6', ['screen', 'logo']],
};
const catOf = (t) => Object.entries(CAT).find(([, [, l]]) => l.includes(t));
const LABEL = { treadmill: 'Curve treadmill', skierg: 'SkiErg', rower: 'RowErg', assault: 'Air bike', strengtherg: 'StrengthErg', bikeerg: 'BikeErg', rig: 'BLK BOX rig · 3 racks + cables · 2 storage',
  platform: 'Platform', bench: 'Bench', barbells: 'Bars', landmine: 'Landmine', plyo: 'Box', wallball: 'Wall ball', sled: 'Sled', stage: 'Instructor', props: 'Props', mirror: 'Mirror wall',
  plinth: 'Stretch bench', wallbars: 'Wall bars', roller: 'Rollers', lockers: 'Lockers', sofa: 'Sofa', screen: 'Screen', logo: 'Neon HYROBX', rack: 'Rack', storage: 'Storage' };

function item([fl, t, x, z, rot = 0, w, d]) {
  const [W, D] = LIB[t]; w = w ?? W; d = d ?? D; const [, [col]] = catOf(t);
  const deg = (-rot * 180) / Math.PI; let s = `<g transform="translate(${px(x)},${pz(z)}) rotate(${deg.toFixed(1)})">`;
  if (t === 'turf') {
    s += `<rect x="${(-w / 2) * K}" y="${(-d / 2) * K}" width="${w * K}" height="${d * K}" rx="4" fill="#3d7a52" stroke="#2f6b45" stroke-width="2"/>`;
    for (let i = 1; i < Math.floor(w / 2.5); i++) s += `<line x1="${(-w / 2 + i * 2.5) * K}" y1="${(-d / 2) * K}" x2="${(-w / 2 + i * 2.5) * K}" y2="${(d / 2) * K}" stroke="#e9e9e4" stroke-opacity=".55" stroke-dasharray="6 6"/>`;
    return s + '</g>';
  }
  const fill = t === 'platform' ? '#d9cbb0' : t === 'yogamat' ? '#9fb3a5' : col;
  const op = t === 'platform' ? 1 : 0.92;
  s += `<rect x="${(-w / 2) * K}" y="${(-d / 2) * K}" width="${w * K}" height="${Math.max(d * K, 5)}" rx="3" fill="${fill}" fill-opacity="${op}" stroke="#111" stroke-opacity=".35"/>`;
  if (t === 'platform') s += `<rect x="${-0.5 * K}" y="${(-d / 2) * K}" width="${K}" height="${d * K}" fill="#b98a5a"/>`;
  s += '</g>';
  const lab = LABEL[t]; if (lab) {
    const long = Math.max(w, d) * K, vertical = Math.abs(Math.sin(rot)) > 0.7 ? w > d : d > w;
    const fs_ = t === 'rig' ? 12 : 10.5, txtW = lab.length * fs_ * 0.56;
    const fits = txtW < long - 4 && Math.min(w, d) * K > 12;
    const tc = ['platform', 'yogamat', 'plant'].includes(t) ? '#222' : '#fff';
    if (fits) s += `<text x="${px(x)}" y="${pz(z)}" transform="rotate(${vertical ? -90 : 0} ${px(x)} ${pz(z)})" dy="${fs_ * 0.36}" text-anchor="middle" font-size="${fs_}" font-weight="600" fill="${t === 'platform' ? '#3a2a18' : tc}">${lab}</text>`;
  }
  return s;
}
const walls = (arr, col = '#1c1c1e') => arr.map(([x0, x1, z0, z1]) => `<rect x="${px(x0)}" y="${pz(z0)}" width="${((x1 - x0) * K).toFixed(1)}" height="${((z1 - z0) * K).toFixed(1)}" fill="${col}"/>`).join('');
const rect = (x0, x1, z0, z1, fill, extra = '') => `<rect x="${px(x0)}" y="${pz(z0)}" width="${((x1 - x0) * K).toFixed(1)}" height="${((z1 - z0) * K).toFixed(1)}" fill="${fill}" ${extra}/>`;
const glass = (x0, x1, z0, z1) => rect(x0, x1, z0, z1, '#9fd0ef', 'stroke="#3d8ac0" stroke-width="1.5"');
const tag = (x, z, title, m2, sub, anchor = 'middle', dark = false) => `<g font-family="Helvetica Neue,Arial"><text x="${px(x)}" y="${pz(z)}" text-anchor="${anchor}" font-size="17" font-weight="800" letter-spacing="1.2" fill="${dark ? '#fff' : '#1c1c1e'}" paint-order="stroke" stroke="${dark ? '#2f6b45' : '#fff'}" stroke-width="5">${title}<tspan fill="#c47a1e"> ${m2}</tspan></text>${sub ? `<text x="${px(x)}" y="${+pz(z) + 17}" text-anchor="${anchor}" font-size="11.5" fill="${dark ? '#e8f0ea' : '#55534e'}" paint-order="stroke" stroke="${dark ? '#2f6b45' : '#fff'}" stroke-width="4">${sub}</text>` : ''}</g>`;
const note = (x, z, t, rot = 0, size = 11, col = '#8a867e') => `<text x="${px(x)}" y="${pz(z)}" transform="rotate(${rot} ${px(x)} ${pz(z)})" text-anchor="middle" font-size="${size}" letter-spacing="2" fill="${col}" font-weight="600">${t}</text>`;
function stairs(x0, x1, z0, z1, n, label) { let s = rect(x0, x1, z0, z1, '#fff', 'stroke="#555"'); for (let i = 1; i < n; i++) { const x = x0 + ((x1 - x0) * i) / n; s += `<line x1="${px(x)}" y1="${pz(z0)}" x2="${px(x)}" y2="${pz(z1)}" stroke="#777"/>`; } return s + note((x0 + x1) / 2, (z0 + z1) / 2 + 0.1, label, 0, 11, '#333'); }

// ---- workout-flow plan (ground floor) ----
for (const k in CAT) if (k !== 'turf') CAT[k][0] = '#3b3b40';
const its = DEFAULT.filter((a) => a[0] === 'eg');
const Z = { entry: '#8f8b84', warm: '#5f8f4a', str: '#c8743a', eng: '#3b6ea8', hyrox: '#b5483d', rehab: '#2f6f73' };
const zone = (x0, x1, z0, z1, col, op = 0.32) => rect(x0, x1, z0, z1, col, `fill-opacity="${op}" stroke="${col}" stroke-width="3" rx="6"`);
const badge = (x, z, n, col, title, sub = '', dx = 0) => `<g font-family="Helvetica Neue,Arial"><circle cx="${px(x)}" cy="${pz(z)}" r="17" fill="${col}" stroke="#fff" stroke-width="3"/><text x="${px(x)}" y="${+pz(z) + 6}" text-anchor="middle" font-size="17" font-weight="800" fill="#fff">${n}</text>
  <text x="${+px(x) + 24 + dx}" y="${+pz(z) + 1}" font-size="15" font-weight="800" letter-spacing="1" fill="#1c1c1e" paint-order="stroke" stroke="#fff" stroke-width="5">${title}</text>${sub ? `<text x="${+px(x) + 24 + dx}" y="${+pz(z) + 17}" font-size="11.5" fill="#333" paint-order="stroke" stroke="#fff" stroke-width="4">${sub}</text>` : ''}</g>`;
const arrow = (pts, dashed = false, col = '#1c1c1e') => `<polyline points="${pts.map(([x, z]) => `${px(x)},${pz(z)}`).join(' ')}" fill="none" stroke="${col}" stroke-width="${dashed ? 3 : 5}" ${dashed ? 'stroke-dasharray="9 7"' : ''} stroke-linejoin="round" marker-end="url(#${dashed ? 'ad' : 'a'})" opacity=".9"/>`;
const warn = (x, z, t) => `<g><rect x="${+px(x) - 4}" y="${+pz(z) - 15}" width="${t.length * 6.6 + 30}" height="22" rx="3" fill="#fff" stroke="#b5483d" stroke-width="2" stroke-dasharray="5 3"/><text x="${+px(x) + 4}" y="${+pz(z) + 1}" font-size="13" fill="#b5483d" font-weight="800">⚠</text><text x="${+px(x) + 22}" y="${+pz(z)}" font-size="10.5" font-weight="700" fill="#b5483d" letter-spacing=".5">${t}</text></g>`;
let svg = `<defs><marker id="a" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="4.2" markerHeight="4.2" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#1c1c1e"/></marker><marker id="ad" viewBox="0 0 10 10" refX="7" refY="5" markerWidth="5" markerHeight="5" orient="auto"><path d="M0,0 L10,5 L0,10 z" fill="#2f6f73"/></marker></defs>`;
svg += rect(0.29, 22.12, 0, 5.9, '#e6e4e0') + rect(9.6, 13.5, 5.9, 6.6, '#e6e4e0') + rect(16.47, 22.12, 6.2, 10.06, '#e8d3b5') + rect(9.6, 13.82, 6.75, 10.06, '#f1efeb') + rect(7.58, 16.47, 6.6, 10.06, '#f1efeb');
svg += rect(-0.41, 22.6, -0.3, 0, '#9a5b42');
svg += its.filter((a) => a[1] === 'turf').map(item).join('');
// zones
svg += zone(16.6, 22.0, 6.45, 9.95, Z.entry, 0.22);
svg += zone(14.7, 22.0, 0.2, 4.2, Z.warm, 0.18);
for (const [a, b] of [[7.7, 9.85], [9.95, 12.1], [12.2, 14.2]]) svg += zone(a, b, 2.3, 5.95, Z.str, 0.28);
svg += zone(0.35, 6.95, 1.4, 5.05, Z.eng, 0.25);
svg += zone(13.45, 14.75, 0.05, 1.5, Z.hyrox, 0.35) + zone(7.4, 8.55, 4.8, 5.95, Z.hyrox, 0.35);
svg += zone(7.7, 12.1, 0.12, 2.15, Z.rehab, 0.22);
svg += walls(EG);
svg += glass(22.25, 22.38, 2.24, 5.29) + glass(22.25, 22.38, 6.6, 9.5) + glass(1.35, 2.5, 5.45, 5.55) + glass(4.4, 5.95, 5.45, 5.55) + glass(17.35, 18.6, 6.27, 6.33) + glass(19.6, 20.7, 6.27, 6.33);
svg += stairs(2.76, 6.4, 0.05, 1.25, 16, '');
svg += its.filter((a) => a[1] !== 'turf' && a[1] !== 'logo').map(item).join('');
// flow
svg += arrow([[19.1, 8.6], [19.1, 4.6]]);
svg += arrow([[15.3, 3.1], [13.95, 3.1]]);
svg += arrow([[7.95, 2.6], [6.6, 2.6]]);
// side paths
svg += arrow([[11.0, 2.4], [11.0, 2.05]], true);
svg += arrow([[16.0, 0.35], [7.2, 0.35], [6.55, 0.7]], true);
// labels
svg += badge(17.0, 8.9, 1, Z.entry, 'ENTRY / CHECK-IN', 'café · screens show the session');
svg += badge(19.6, 3.55, 2, Z.warm, 'WARM-UP', 'all 12 · turf', -2);
svg += badge(16.0, 3.0, 5, Z.hyrox, '', '');
svg += `<text x="${+px(15.25)}" y="${pz(1.1)}" font-size="11" font-weight="700" fill="#b5483d" text-anchor="middle"> </text>`;
svg += badge(9.95, 6.28, 3, Z.str, 'STRENGTH · 3 RACKS', '1 rack per group of 4', 0);
for (const [x, t] of [[8.77, 'A'], [11.02, 'B'], [13.2, 'C']]) svg += `<text x="${px(x)}" y="${pz(2.75)}" text-anchor="middle" font-size="15" font-weight="800" fill="#c8743a" paint-order="stroke" stroke="#fff" stroke-width="4">GROUP ${t}</text>`;
svg += `<text x="${px(3.6)}" y="${pz(4.85)}" text-anchor="middle" font-size="1" fill="none"></text>`;
svg += badge(2.0, 4.85, 4, Z.eng, 'ENGINE · 10 MACHINES', '');
svg += badge(14.1, 1.75, 6, Z.hyrox, '', '');
svg += badge(8.0, 4.5, 6, Z.hyrox, '', '');
svg += `<text x="${px(19.4)}" y="${pz(0.75)}" text-anchor="middle" font-size="13" font-weight="800" fill="#fff" letter-spacing="1">5 · SLEDS &amp; BURPEE BROAD JUMPS</text>`;
svg += badge(9.2, 1.2, 7, Z.rehab, 'PT / REHAB / MODIFIED', 'side path · does not stop the flow', 0);
svg += note(11.0, -0.62, 'EXPOSED BRICK WALL', 0, 11, '#9a5b42');
svg += note(23.25, 5.2, 'FRIEDRICHSTRASSE · SHOP WINDOW', 90, 12, '#555');
svg += note(4.6, 0.72, 'STAIRS ↓ CHANGING', 0, 10, '#222');
svg += note(11.7, 8.6, 'WC · STORAGE', 0, 10.5);
svg += warn(15.75, 1.65, '2 SLEDS · WORK IN PAIRS');
svg += warn(14.9, 4.62, '2 WALL-BALL TARGETS · PAIRS');
svg += `<text x="${px(18.4)}" y="${pz(5.5)}" text-anchor="middle" font-size="14" font-weight="800" fill="#b5483d" letter-spacing="1">↻ 4 · 5 · 6 ROTATE EVERY 6′</text>`;
svg += warn(0.4, 6.4, 'STAIRS CROSS THE ENGINE ROOM · ARRIVE BEFORE CLASS');
const W = (26.6 * K) | 0, Hh = (11.9 * K) | 0;
const rows = [
  ['0–5′', '1', 'Check-in & briefing', 'All 12', 'Café · plan on the screens'],
  ['5–15′', '2', 'Warm-up', 'All 12', 'Turf'],
  ['15–35′', '3', 'Strength block', '3 groups of 4 · 1 rack each', 'Same lift, load and variation per athlete'],
  ['35–53′', '4 · 5 · 6', 'HYROX rotation, 3 × 6′', 'Groups rotate together', 'Engine · Sled & burpees · Wall balls & lunges'],
  ['53–60′', '2', 'Cool-down & stretch', 'All 12', 'Turf → stairs to changing'],
];
const rot = [['Round 1', 'A', 'B', 'C'], ['Round 2', 'C', 'A', 'B'], ['Round 3', 'B', 'C', 'A']];
const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;background:#fff;font-family:'Helvetica Neue',Arial,sans-serif;color:#1c1c1e}
.wrap{padding:34px 40px 28px;width:${W}px}.k{font-size:12px;letter-spacing:.28em;color:#2f6f73;text-transform:uppercase;font-weight:700}h1{font-size:44px;margin:6px 0 0;font-weight:800;letter-spacing:-.01em;line-height:1.02}h1 span{color:#c8743a}.sub{color:#444;font-size:17px;margin-top:6px}
.grid{display:grid;grid-template-columns:1.6fr 1fr 1fr;gap:26px;margin-top:8px;font-size:13.5px}table{width:100%;border-collapse:collapse}th{text-align:left;font-size:10.5px;letter-spacing:.14em;text-transform:uppercase;color:#8a867e;border-bottom:2px solid #1c1c1e;padding:5px 6px}td{border-bottom:1px solid #e3e0d9;padding:6px}td.t{font-weight:800;white-space:nowrap}
.dot{display:inline-block;width:12px;height:12px;border-radius:50%;margin-right:7px;vertical-align:-1px}.lg div{margin:5px 0}.foot{display:flex;justify-content:space-between;margin-top:14px;font-size:11px;color:#a5a198;letter-spacing:.1em}</style></head><body><div class="wrap" id="cap">
<div class="k">HYROBX · Friedrichstraße 122–123 · ground floor · class flow</div><h1>12 athletes. <span>3 racks.</span> One flow.</h1>
<div class="sub">The floor is laid out in the order of the workout: three groups of four, one rack per group, and every station holds a full group at once.</div>
<svg width="${W}" height="${Hh}" viewBox="0 0 ${W} ${Hh}" font-family="Helvetica Neue,Arial" style="margin-top:6px">${svg}
<g transform="translate(${W - 150},${Hh - 30})"><line x1="0" y1="0" x2="${5 * K}" y2="0" stroke="#333" stroke-width="2"/><line x1="0" y1="-5" x2="0" y2="5" stroke="#333" stroke-width="2"/><line x1="${5 * K}" y1="-5" x2="${5 * K}" y2="5" stroke="#333" stroke-width="2"/><text x="${2.5 * K}" y="18" text-anchor="middle" font-size="11" fill="#333">5 m</text></g></svg>
<div class="grid"><div><table><tr><th>Time</th><th>Zone</th><th>Block</th><th>Who</th><th>Where / how</th></tr>${rows.map((r) => `<tr><td class="t">${r[0]}</td><td class="t">${r[1]}</td><td><b>${r[2]}</b></td><td>${r[3]}</td><td>${r[4]}</td></tr>`).join('')}</table></div>
<div><table><tr><th>HYROX rotation</th><th style="color:#3b6ea8">4 Engine</th><th style="color:#b5483d">5 Sled</th><th style="color:#b5483d">6 Wall balls</th></tr>${rot.map((r) => `<tr><td class="t">${r[0]}</td><td>Group ${r[1]}</td><td>Group ${r[2]}</td><td>Group ${r[3]}</td></tr>`).join('')}</table>
<div style="margin-top:10px;color:#444">Each station is sized for 4: <b>10 machines</b> in the engine room, <b>2 sleds</b> (pairs: push / burpees), <b>2 wall-ball targets</b> (pairs: throw / lunges).</div></div>
<div class="lg"><div><span class="dot" style="background:${Z.entry}"></span>1 Entry / check-in</div><div><span class="dot" style="background:${Z.warm}"></span>2 Warm-up &amp; cool-down</div><div><span class="dot" style="background:${Z.str}"></span>3 Strength · racks A B C</div><div><span class="dot" style="background:${Z.eng}"></span>4 Engine (conditioning)</div><div><span class="dot" style="background:${Z.hyrox}"></span>5 Sled · 6 Wall balls</div><div><span class="dot" style="background:${Z.rehab}"></span>7 PT / rehab / modified</div>
<div style="margin-top:8px"><b>━▶</b> flow path &nbsp; <b style="color:#2f6f73">- - ▶</b> side path &nbsp; <b style="color:#b5483d">⚠</b> bottleneck</div></div></div>
<div class="foot"><span>LAYOUT DRAFT · BASED ON 2008/09 SURVEY — RE-MEASURE ON SITE</span><span>HYROBX</span></div></div></body></html>`;
fs.writeFileSync('plan-flow.html', html);
