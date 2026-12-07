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

function page(floor) {
  const its = DEFAULT.filter((a) => a[0] === floor);
  let svg = '';
  if (floor === 'eg') {
    svg += rect(0.29, 22.12, 0, 5.9, '#e6e4e0') + rect(9.6, 13.5, 5.9, 6.6, '#e6e4e0') + rect(16.47, 22.12, 6.2, 10.06, '#e8d3b5') + rect(9.6, 13.82, 6.75, 10.06, '#f1efeb') + rect(7.58, 16.47, 6.6, 10.06, '#f1efeb');
    svg += rect(-0.41, 22.6, -0.3, 0, '#9a5b42');
    svg += its.filter((a) => a[1] === 'turf').map(item).join('');
    svg += walls(EG);
    svg += glass(22.25, 22.38, 2.24, 5.29) + glass(22.25, 22.38, 6.6, 9.5) + glass(1.35, 2.5, 5.45, 5.55) + glass(4.4, 5.95, 5.45, 5.55) + glass(17.35, 18.6, 6.27, 6.33) + glass(19.6, 20.7, 6.27, 6.33);
    svg += stairs(2.76, 6.4, 0.05, 1.25, 16, '');
    svg += its.filter((a) => a[1] !== 'turf').map(item).join('');
    svg += note(4.6, 0.75, 'STAIRS ↓ BASEMENT', 0, 10.5, '#222');
    svg += note(11, -0.62, 'EXPOSED BRICK WALL', 0, 11, '#9a5b42');
    svg += note(23.25, 5.2, 'FRIEDRICHSTRASSE · SHOP WINDOW & ENTRANCE', 90, 12, '#555');
    svg += note(3.6, 6.7, 'COURTYARD (HINTERHOF) DOORS', 0, 10.5);
    svg += note(12, 8.6, 'WC · STORAGE · STAFF', 0, 10.5);
    svg += tag(19.3, 2.3, 'TURF ZONE', '~40 m²', 'Sled push & pull · burpee broad jumps · lunges', 'middle', true);
    svg += tag(3.6, -0.75, 'ENGINE ROOM', '~28 m²', '');
    svg += tag(11, 2.15, 'STRENGTH', '~39 m²', '');
    svg += tag(19.3, 7.25, 'CAFÉ & RECEPTION', '~33 m²', 'Coffee · açaí · shakes', 'middle');
  } else {
    svg += rect(-2.47, 7.0, 0, 5.5, '#ecebe7') + rect(7.0, 22.2, 0, 5.9, '#e3c9a4') + rect(9.6, 22.2, 5.8, 12.71, '#e3c9a4') + rect(9.84, 14.4, 3.88, 9.53, '#ecebe7') + rect(0, 7.0, 0, 4.7, '#ecebe7');
    svg += walls(KG);
    svg += walls([[17.0, 18.37, 5.23, 5.8], [20.13, 21.3, 5.29, 5.8]], '#c9c5bc');
    svg += `<rect x="${px(17.0)}" y="${pz(5.23)}" width="${(4.3 * K).toFixed(1)}" height="${(0.57 * K).toFixed(1)}" fill="none" stroke="#c47a1e" stroke-width="2" stroke-dasharray="6 4"/>`;
    for (const [z0, z1] of [[2.06, 4.94], [6.65, 8.94]]) svg += glass(22.2, 22.5, z0, z1);
    svg += stairs(2.76, 6.4, 0.02, 1.17, 16, '');
    svg += its.map(item).join('');
    svg += note(4.6, 0.68, 'STAIRS ↑ CAFÉ & HYROBX', 0, 10.5, '#222');
    svg += note(19.2, 6.2, 'REMOVABLE WALL (landlord OK) → one big studio', 0, 10, '#c47a1e');
    svg += note(23.25, 6, 'FRIEDRICHSTRASSE · HIGH LIGHT-WELL WINDOWS', 90, 12, '#555');
    svg += note(12.5, 11.1, 'BUILDING CORRIDOR · LIFT', 0, 10.5);
    svg += note(-1.4, 1.9, 'FIRE STAIR', 90, 10.5);
    svg += tag(18.5, -0.75, 'MAT PILATES & YOGA', '~37 m²', '');
    svg += tag(19.35, 9.6, 'STRETCH & RECOVERY', '~40 m²', 'Mobility · stretching · treatment');
    svg += tag(10.7, 2.05, 'LOCKERS & LOUNGE', '', '');
    svg += tag(4.6, 2.05, 'WOMEN', '', 'Changing · showers · WC');
    svg += tag(12.4, 6.6, 'MEN', '', 'Changing · showers');
  }
  // legend
  const used = new Set(its.map((a) => catOf(a[1])[0]));
  const names = { cardio: 'Engine machines', strength: 'Strength', hyrox: 'HYROX (sleds, wall balls)', turf: 'Turf', mat: 'Mat studio', recovery: 'Recovery', furniture: 'Lockers & furniture', media: 'Screens & neon' };
  let leg = '', lx = 0; for (const c of Object.keys(CAT)) if (used.has(c)) { leg += `<rect x="${lx}" y="0" width="14" height="14" rx="3" fill="${CAT[c][0]}"/><text x="${lx + 20}" y="11.5" font-size="12.5" fill="#333">${names[c]}</text>`; lx += 34 + names[c].length * 7; }
  // equipment counts
  const cnt = {}; for (const a of its) cnt[a[1]] = (cnt[a[1]] || 0) + 1;
  const LN = { treadmill: 'curved treadmills', skierg: 'SkiErg', rower: 'RowErg', assault: 'air bikes', strengtherg: 'StrengthErg', rig: 'BLK BOX wall rig', platform: 'lifting platforms', wallball: 'wall-ball targets', sled: 'HYROX sleds', bench: 'bench', plyo: 'plyo boxes', landmine: 'landmine', barbells: 'barbell holder', screen: 'screens', yogamat: 'mats', stage: 'instructor platform', plinth: 'stretch benches', wallbars: 'wall bars', lockers: 'locker banks (6 each)', props: 'props shelf', roller: 'foam-roller rack', mirror: 'mirror wall' };
  const list = Object.entries(cnt).filter(([t]) => LN[t]).map(([t, n]) => `${n} ${LN[t]}`).join(' · ');
  const W = (26.6 * K) | 0, H = (floor === 'eg' ? 12.2 : 15.2) * K | 0;
  const title = floor === 'eg' ? 'Ground floor — HYROBX training + café' : 'Basement — mat Pilates, yoga, stretch & changing';
  const sub = floor === 'eg' ? 'Ceiling ~3.9 m · black ceiling with LED strips · grey speckle sports floor · 12 athletes per class' : 'Ceiling ~2.8 m · warm wood floor · white brick · calm and quiet below the street';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>body{margin:0;background:#fff;font-family:'Helvetica Neue',Arial,sans-serif;color:#1c1c1e}
  .wrap{padding:34px 40px 28px;width:${W}px}.k{font-size:12px;letter-spacing:.28em;color:#8a867e;text-transform:uppercase}h1{font-size:34px;margin:6px 0 4px;font-weight:800;text-transform:uppercase;letter-spacing:-.01em}.sub{color:#55534e;font-size:15px}
  .eq{margin-top:10px;font-size:13.5px;color:#333;line-height:1.5}.foot{display:flex;justify-content:space-between;margin-top:14px;font-size:11px;color:#a5a198;letter-spacing:.1em}</style></head><body><div class="wrap" id="cap">
  <div class="k">HYROBX × Blue and The Bear · Friedrichstraße 122–123 · Berlin-Mitte</div><h1>${title}</h1><div class="sub">${sub}</div>
  <svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Helvetica Neue,Arial" style="margin-top:14px">${svg}
  <g transform="translate(${W - 150},${H - 40})"><line x1="0" y1="0" x2="${5 * K}" y2="0" stroke="#333" stroke-width="2"/><line x1="0" y1="-5" x2="0" y2="5" stroke="#333" stroke-width="2"/><line x1="${5 * K}" y1="-5" x2="${5 * K}" y2="5" stroke="#333" stroke-width="2"/><text x="${2.5 * K}" y="18" text-anchor="middle" font-size="11" fill="#333">5 m</text></g></svg>
  <svg width="${W}" height="18">${leg}</svg>
  <div class="eq"><b>On this floor:</b> ${list}</div>
  <div class="foot"><span>LAYOUT DRAFT · BASED ON 2008/09 SURVEY — RE-MEASURE ON SITE</span><span>HYROBX</span></div></div></body></html>`;
}
for (const f of ['eg', 'kg']) fs.writeFileSync(`plan2d-${f}.html`, page(f));
