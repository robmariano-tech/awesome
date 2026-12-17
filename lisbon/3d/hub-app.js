import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* CLUB 1062 × HYROBX — Lisbon shared hub (~300 m², schematic, not a surveyed building).
   Units: metres. x = 0..20 (left → right), z = 0..15 (back wall → street front). Entrance on the front (z = 15). */
const W = 20, D = 15, H = 3.4;
export const ROOMS = [
  { id: 'hyrobx', name: 'HYROBX · Hybrid red-light room', short: 'HYROBX', x0: 0, x1: 12, z0: 0, z1: 10, color: '#E0301E' },
  { id: 'reformer', name: 'CLUB 1062 · Reformer room (8 machines)', short: 'CLUB 1062 · Reformer', x0: 12.2, x1: 20, z0: 0, z1: 10, color: '#B9AFA2' },
  { id: 'corridor', name: 'Corridor · acoustic buffer', short: 'Corridor / buffer', x0: 0, x1: 20, z0: 10.15, z1: 11.25, color: '#6E675D' },
  { id: 'wc', name: 'WC + showers (shared)', short: 'WC + showers', x0: 0, x1: 6.5, z0: 11.4, z1: 15, color: '#F2A23A' },
  { id: 'pt', name: 'PT / assessment (HYROBX)', short: 'PT', x0: 6.6, x1: 9.5, z0: 11.4, z1: 15, color: '#E0301E' },
  { id: 'massage', name: 'Massage (CLUB 1062)', short: 'Massage', x0: 9.6, x1: 12.2, z0: 11.4, z1: 15, color: '#B9AFA2' },
  { id: 'lounge', name: 'Reception · coffee · lounge (shared)', short: 'Reception · coffee', x0: 12.3, x1: 20, z0: 11.4, z1: 15, color: '#F2A23A' },
];
ROOMS.forEach((r) => (r.area = Math.round((r.x1 - r.x0) * (r.z1 - r.z0))));

// ---------- renderer / scene ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.setSize(app.clientWidth, app.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0a09);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.25;
const camera = new THREE.PerspectiveCamera(58, app.clientWidth / app.clientHeight, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495;

// ---------- textures ----------
function canvasTex(w, h, draw, rep = [1, 1]) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
let seed = 7; const rnd = (a, b) => { seed = (seed * 16807) % 2147483647; return a + ((seed - 1) / 2147483646) * (b - a); };
const TX = {
  rubber: canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#26262a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 22000; i++) { const v = rnd(0, 1); x.fillStyle = v < 0.6 ? 'rgba(10,10,12,.6)' : v < 0.9 ? 'rgba(80,80,86,.5)' : 'rgba(150,60,50,.45)'; x.fillRect(rnd(0, w), rnd(0, h), rnd(1, 2.4), rnd(1, 2.4)); } x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 2; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 128, 0); x.lineTo(i * 128, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 128); x.lineTo(w, i * 128); x.stroke(); } }, [6, 5]),
  concrete: canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#3a3836'; x.fillRect(0, 0, w, h); for (let i = 0; i < 18000; i++) { x.fillStyle = `rgba(${rnd(0, 1) < 0.5 ? 0 : 255},${rnd(0, 1) < 0.5 ? 0 : 255},${rnd(0, 1) < 0.5 ? 0 : 255},.03)`; x.fillRect(rnd(0, w), rnd(0, h), 2, 2); } for (let i = 0; i < 30; i++) { x.fillStyle = `rgba(0,0,0,${rnd(0.03, 0.08)})`; x.beginPath(); x.arc(rnd(0, w), rnd(0, h), rnd(20, 90), 0, 7); x.fill(); } }, [3, 1]),
  oak: canvasTex(256, 256, (x, w, h) => { for (let i = 0; i < 4; i++) { const k = rnd(0.9, 1.08); x.fillStyle = `rgb(${196 * k | 0},${160 * k | 0},${118 * k | 0})`; x.fillRect(i * 64, 0, 62, h); for (let j = 0; j < 30; j++) { x.strokeStyle = `rgba(90,60,30,${rnd(0.05, 0.13)})`; const xx = i * 64 + rnd(0, 62); x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx + rnd(-3, 3), h); x.stroke(); } } }, [5, 4]),
  turf: canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#1f4a2a'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${30 + rnd(0, 40) | 0},${90 + rnd(0, 60) | 0},${45 + rnd(0, 25) | 0},.6)`; x.fillRect(rnd(0, w), rnd(0, h), 1.5, 3); } x.fillStyle = 'rgba(240,240,235,.85)'; x.fillRect(0, h / 2 - 2, w, 4); }, [6, 1]),
  tile: canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#d8d4cc'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b9b4aa'; x.lineWidth = 3; for (let i = 0; i <= 4; i++) { x.beginPath(); x.moveTo(i * 64, 0); x.lineTo(i * 64, h); x.stroke(); x.beginPath(); x.moveTo(0, i * 64); x.lineTo(w, i * 64); x.stroke(); } }, [4, 4]),
  terrazzo: canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#cdc5b8'; x.fillRect(0, 0, w, h); for (let i = 0; i < 2500; i++) { const c = ['#9b8f80', '#e9e3d9', '#b2552e', '#7c7266'][i % 4]; x.fillStyle = c; x.beginPath(); x.arc(rnd(0, w), rnd(0, h), rnd(1, 4), 0, 7); x.fill(); } }, [4, 2]),
};
function labelTex(lines, color = '#F3EEE6', sub = '#A39C91') {
  return canvasTex(1024, 256, (x, w, h) => { x.clearRect(0, 0, w, h); x.textAlign = 'center'; x.fillStyle = color; x.font = 'bold 64px Helvetica, Arial'; x.fillText(lines[0], w / 2, 100); if (lines[1]) { x.fillStyle = sub; x.font = '44px Helvetica, Arial'; x.fillText(lines[1], w / 2, 175); } });
}
function projTex(theme) {
  return canvasTex(1024, 512, (x, w, h) => {
    if (theme === 'ocean') { const g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0a3d62'); g.addColorStop(0.55, '#0e6a8a'); g.addColorStop(1, '#0b2236'); x.fillStyle = g; x.fillRect(0, 0, w, h); for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(180,230,255,${rnd(0.05, 0.25)})`; x.lineWidth = rnd(1, 4); x.beginPath(); const y = rnd(h * 0.3, h); for (let xx = 0; xx <= w; xx += 20) x.lineTo(xx, y + Math.sin(xx / rnd(40, 90)) * rnd(4, 14)); x.stroke(); } }
    else if (theme === 'jungle') { x.fillStyle = '#0b2a14'; x.fillRect(0, 0, w, h); for (let i = 0; i < 260; i++) { x.fillStyle = `rgba(${20 + rnd(0, 60) | 0},${90 + rnd(0, 110) | 0},${30 + rnd(0, 50) | 0},${rnd(0.35, 0.8)})`; x.save(); x.translate(rnd(0, w), rnd(0, h)); x.rotate(rnd(0, 6.3)); x.beginPath(); x.ellipse(0, 0, rnd(18, 70), rnd(6, 20), 0, 0, 7); x.fill(); x.restore(); } const g = x.createRadialGradient(w * 0.6, h * 0.2, 10, w * 0.6, h * 0.2, 300); g.addColorStop(0, 'rgba(255,240,180,.35)'); g.addColorStop(1, 'rgba(255,240,180,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); }
    else if (theme === 'cosmic') { x.fillStyle = '#05030c'; x.fillRect(0, 0, w, h); for (let i = 0; i < 5; i++) { const g = x.createRadialGradient(rnd(0, w), rnd(0, h), 5, rnd(0, w), rnd(0, h), rnd(120, 280)); g.addColorStop(0, ['rgba(224,48,30,.45)', 'rgba(120,60,220,.4)', 'rgba(242,162,58,.35)'][i % 3]); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, w, h); } for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(255,255,255,${rnd(0.3, 1)})`; x.fillRect(rnd(0, w), rnd(0, h), rnd(0.8, 2.2), rnd(0.8, 2.2)); } }
    else if (theme === 'timer') { x.fillStyle = '#0d0d0f'; x.fillRect(0, 0, w, h); x.fillStyle = '#E0301E'; x.font = 'bold 200px Helvetica, Arial'; x.textAlign = 'center'; x.fillText('12:48', w / 2, 270); x.fillStyle = '#F3EEE6'; x.font = 'bold 54px Helvetica, Arial'; x.fillText('ROUND 3 / 8 · SLED PUSH', w / 2, 380); x.fillStyle = '#F2A23A'; x.font = '40px Helvetica, Arial'; x.fillText('HYBRID ARENA', w / 2, 450); }
    else { x.fillStyle = '#141210'; x.fillRect(0, 0, w, h); x.fillStyle = '#F3EEE6'; x.font = '300 120px Helvetica, Arial'; x.textAlign = 'center'; x.fillText('HYROBX', w / 2, 270); x.fillStyle = '#E0301E'; x.fillRect(w / 2 - 80, 310, 160, 6); x.fillStyle = '#A39C91'; x.font = '38px Helvetica, Arial'; x.fillText('PERFORMANCE · FLOW · MIND', w / 2, 380); }
  });
}

// ---------- materials ----------
const M = {
  wall: new THREE.MeshStandardMaterial({ map: TX.concrete, roughness: 0.95 }),
  wallLight: new THREE.MeshStandardMaterial({ color: 0xe8e2d8, roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x9fb4c0, roughness: 0.05, metalness: 0.1, transparent: true, opacity: 0.25 }),
  rubber: new THREE.MeshStandardMaterial({ map: TX.rubber, roughness: 0.85 }),
  oak: new THREE.MeshStandardMaterial({ map: TX.oak, roughness: 0.5 }),
  tile: new THREE.MeshStandardMaterial({ map: TX.tile, roughness: 0.4 }),
  terrazzo: new THREE.MeshStandardMaterial({ map: TX.terrazzo, roughness: 0.45 }),
  turf: new THREE.MeshStandardMaterial({ map: TX.turf, roughness: 1 }),
  black: new THREE.MeshStandardMaterial({ color: 0x141414, roughness: 0.5, metalness: 0.4 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.35, metalness: 0.8 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8a5a36, roughness: 0.55 }),
  beige: new THREE.MeshStandardMaterial({ color: 0xd9cbb6, roughness: 0.8 }),
  cream: new THREE.MeshStandardMaterial({ color: 0xf1ebe0, roughness: 0.7 }),
  red: new THREE.MeshStandardMaterial({ color: 0x8e1c12, emissive: 0xff2a10, emissiveIntensity: 2.2 }),
  amberLed: new THREE.MeshStandardMaterial({ color: 0xffb060, emissive: 0xffa040, emissiveIntensity: 2.0 }),
  curtain: new THREE.MeshStandardMaterial({ color: 0x5a1712, roughness: 1, side: THREE.DoubleSide }),
  mat: new THREE.MeshStandardMaterial({ color: 0x9a4a32, roughness: 0.9 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x2f6b3a, roughness: 0.9 }),
  ceil: new THREE.MeshStandardMaterial({ color: 0x151413, roughness: 0.9, side: THREE.DoubleSide }),
  proj: new THREE.MeshBasicMaterial({ map: projTex('logo') }),
  mirror: new THREE.MeshStandardMaterial({ color: 0xcfd8de, roughness: 0.02, metalness: 1 }),
};

const world = new THREE.Group(); scene.add(world);
const box = (w, h, d, mat, x, y, z, parent = world, cast = true) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = cast; m.receiveShadow = true; parent.add(m); return m; };
const cyl = (r, h, mat, x, y, z, parent = world, rx = 0, rz = 0, seg = 20) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); m.rotation.x = rx; m.rotation.z = rz; m.castShadow = true; parent.add(m); return m; };
const COLL = []; // walls for walk mode: [x0,x1,z0,z1]

// ---------- floors ----------
function floorPlane(r, mat, rep) { const g = new THREE.PlaneGeometry(r.x1 - r.x0, r.z1 - r.z0); const m = new THREE.Mesh(g, mat.clone()); if (m.material.map) { m.material.map = m.material.map.clone(); m.material.map.needsUpdate = true; m.material.map.repeat.set(...rep); } m.rotation.x = -Math.PI / 2; m.position.set((r.x0 + r.x1) / 2, 0.001, (r.z0 + r.z1) / 2); m.receiveShadow = true; world.add(m); return m; }
const R = Object.fromEntries(ROOMS.map((r) => [r.id, r]));
floorPlane(R.hyrobx, M.rubber, [6, 5]);
floorPlane(R.reformer, M.oak, [4, 5]);
floorPlane(R.corridor, M.terrazzo, [8, 1]);
floorPlane(R.wc, M.tile, [3, 2]);
floorPlane(R.pt, M.rubber, [2, 2]);
floorPlane(R.massage, M.oak, [2, 2]);
floorPlane(R.lounge, M.terrazzo, [4, 2]);

// ---------- walls ----------
const walls = new THREE.Group(); world.add(walls);
function wall(x0, z0, x1, z1, mat = M.wall, t = 0.15, h = H, gaps = []) {
  // straight wall along x or z with door gaps [[a,b]] measured along the wall
  const alongX = Math.abs(z1 - z0) < 1e-6; const L = alongX ? x1 - x0 : z1 - z0; let cuts = [[0, L]];
  for (const [a, b] of gaps) cuts = cuts.flatMap(([s, e]) => (b <= s || a >= e ? [[s, e]] : [[s, a], [b, e]].filter(([p, q]) => q - p > 0.01)));
  for (const [s, e] of cuts) {
    const len = e - s; const cx = alongX ? x0 + s + len / 2 : x0; const cz = alongX ? z0 : z0 + s + len / 2;
    box(alongX ? len : t, h, alongX ? t : len, mat, cx, h / 2, cz, walls);
    COLL.push(alongX ? [x0 + s, x0 + e, z0 - t, z0 + t] : [x0 - t, x0 + t, z0 + s, z0 + e]);
  }
  for (const [a, b] of gaps) { const len = b - a; const cx = alongX ? x0 + a + len / 2 : x0; const cz = alongX ? z0 : z0 + a + len / 2; box(alongX ? len : t, h - 2.2, alongX ? t : len, mat, cx, 2.2 + (h - 2.2) / 2, cz, walls); }
}
// outer shell
wall(0, 0, W, 0); wall(0, 0, 0, D); wall(W, 0, W, D);
// front facade: glass with entrance
for (const [a, b] of [[0, 6.5], [6.6, 9.5], [9.6, 12.2]]) box(b - a, H, 0.15, M.wall, (a + b) / 2, H / 2, D, walls);
COLL.push([0, 12.2, D - 0.15, D + 0.15]);
box(7.8, H, 0.06, M.glass, 16.1, H / 2, D, walls, false); COLL.push([12.2, 17.4, D - 0.1, D + 0.1], [18.8, 20, D - 0.1, D + 0.1]);
box(7.8, 0.12, 0.2, M.black, 16.1, H - 0.06, D, walls); box(0.08, H, 0.2, M.black, 17.4, H / 2, D, walls); box(0.08, H, 0.2, M.black, 18.8, H / 2, D, walls);
// partitions
wall(12.1, 0, 12.1, 10.15, M.wall, 0.25);                 // acoustic wall HYROBX | Reformer
wall(0, 10.15, 12.1, 10.15, M.glass, 0.08, H, [[8.6, 10.4]]); // HYROBX glass front with door
wall(12.1, 10.15, W, 10.15, M.wallLight, 0.12, H, [[1.1, 2.5]]); // Reformer front with door
wall(0, 11.3, 12.2, 11.3, M.wallLight, 0.12, H, [[4.4, 5.4], [7.4, 8.4], [10.4, 11.4]]); // front rooms
wall(6.55, 11.3, 6.55, D, M.wallLight, 0.1); wall(9.55, 11.3, 9.55, D, M.wallLight, 0.1); wall(12.25, 11.3, 12.25, D, M.wallLight, 0.1, H, [[0.4, 2.9]]);
// ceilings (hidden in dollhouse)
const ceiling = new THREE.Group(); world.add(ceiling);
const cg = new THREE.Mesh(new THREE.PlaneGeometry(W, D), M.ceil); cg.rotation.x = Math.PI / 2; cg.position.set(W / 2, H, D / 2); ceiling.add(cg);

// ---------- HYROBX room ----------
const hy = new THREE.Group(); world.add(hy);
// red-light / infrared ceiling panels (3 × 4)
const panels = [];
for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const p = box(1.9, 0.06, 0.9, M.red.clone(), 1.6 + i * 2.9, H - 0.25, 1.8 + j * 3.0, hy, false); box(2.0, 0.08, 1.0, M.black, p.position.x, H - 0.2, p.position.z, hy, false); panels.push(p); }
const redLights = panels.filter((_, k) => k % 2 === 0).map((p) => { const l = new THREE.PointLight(0xff3018, 0, 9, 1.6); l.position.set(p.position.x, H - 0.4, p.position.z); hy.add(l); return l; });
// wall rig along back wall
for (let i = 0; i < 6; i++) { box(0.08, 3.0, 0.08, M.steel, 1.0 + i * 1.6, 1.5, 0.35, hy); }
for (const y of [2.4, 2.9]) box(8.1, 0.05, 0.05, M.steel, 5.0, y, 0.55, hy);
for (let i = 0; i < 3; i++) { const x = 1.8 + i * 3.2; cyl(0.012, 1.1, M.black, x - 0.25, 2.3, 0.75, hy); cyl(0.012, 1.1, M.black, x + 0.25, 2.3, 0.75, hy); for (const dx of [-0.25, 0.25]) { const t = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.018, 8, 24), M.wood); t.position.set(x + dx, 1.68, 0.75); hy.add(t); } }
// KB / DB shelving with amber LED (left wall)
for (const zz of [2.2, 4.6]) { box(0.5, 1.6, 2.2, M.black, 0.4, 0.8, zz, hy); for (const y of [0.42, 0.92]) { box(0.04, 0.02, 2.1, M.amberLed, 0.66, y + 0.18, zz, hy, false); for (let k = 0; k < 6; k++) { const kb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 10), M.black); kb.position.set(0.42, y + 0.12, zz - 0.9 + k * 0.36); hy.add(kb); } } }
// ergs (right side)
const ergs = new THREE.Group(); hy.add(ergs);
for (let k = 0; k < 2; k++) { box(0.5, 2.1, 0.12, M.black, 11.5, 1.05, 1.2 + k * 1.0, ergs); }          // SkiErgs on wall
for (let k = 0; k < 2; k++) { box(0.5, 0.35, 2.3, M.black, 10.9, 0.18, 3.6 + k * 0.9, ergs); }          // RowErgs
// projection wall (right partition)
const screen = new THREE.Mesh(new THREE.PlaneGeometry(5.2, 2.6), M.proj); screen.rotation.y = -Math.PI / 2; screen.position.set(11.95, 1.9, 6.9); hy.add(screen);
box(0.35, 0.18, 0.45, M.cream, 6.5, H - 0.4, 6.9, hy); // projector
// turf lane (unrolled / rolled)
const turf = new THREE.Mesh(new THREE.PlaneGeometry(10, 1.9), M.turf); turf.rotation.x = -Math.PI / 2; turf.position.set(5.5, 0.012, 8.6); turf.receiveShadow = true; hy.add(turf);
const turfRoll = cyl(0.28, 1.9, M.turf, 10.9, 0.28, 8.6, hy, Math.PI / 2);
const sleds = new THREE.Group(); hy.add(sleds);
for (let k = 0; k < 2; k++) { const s = new THREE.Group(); box(0.7, 0.08, 0.6, M.steel, 0, 0.05, 0, s); cyl(0.03, 1.1, M.steel, -0.3, 0.6, -0.22, s, 0, 0.2); cyl(0.03, 1.1, M.steel, -0.3, 0.6, 0.22, s, 0, 0.2); cyl(0.2, 0.1, M.black, 0.1, 0.15, 0, s); s.position.set(1.3, 0, 8.2 + k * 0.8); sleds.add(s); }
// wall balls + sandbags by turf
const hybridProps = new THREE.Group(); hy.add(hybridProps);
for (let k = 0; k < 4; k++) { const b = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), M.black); b.position.set(3.2 + k * 0.45, 0.17, 7.4); hybridProps.add(b); }
for (let k = 0; k < 3; k++) box(0.7, 0.25, 0.3, new THREE.MeshStandardMaterial({ color: 0x3b3a33 }), 6.2 + k * 0.8, 0.13, 7.45, hybridProps);
// floor KBs (hot strength) and mats (mobility / mind)
const kbFloor = new THREE.Group(); hy.add(kbFloor);
const mats = new THREE.Group(); hy.add(mats);
for (let r = 0; r < 3; r++) for (let c = 0; c < 5; c++) { const x = 2.0 + c * 1.9, z = 2.4 + r * 1.75; const kb = new THREE.Mesh(new THREE.SphereGeometry(0.13, 14, 10), M.black); kb.position.set(x + 0.55, 0.13, z); kbFloor.add(kb); box(0.6, 0.012, 1.7, M.mat, x, 0.006, z, mats, false); box(0.6, 0.012, 1.7, M.mat, x, 0.006, z, kbFloor, false); }
// curtains (front glass + left wall)
const curtains = new THREE.Group(); hy.add(curtains);
function curtain(x, z, len, alongX) { const g = new THREE.PlaneGeometry(len, H - 0.3, 40, 1); const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 9) * 0.05); g.computeVertexNormals(); const m = new THREE.Mesh(g, M.curtain); m.position.set(x, (H - 0.3) / 2, z); if (!alongX) m.rotation.y = Math.PI / 2; curtains.add(m); }
curtain(4.3, 9.95, 8.4, true); curtain(0.95, 5.0, 5.0, false);
const curtainOpen = new THREE.Group(); hy.add(curtainOpen); // gathered curtains when open
for (const x of [0.3, 8.4]) { const g = new THREE.CylinderGeometry(0.14, 0.18, H - 0.3, 12); const m = new THREE.Mesh(g, M.curtain); m.position.set(x, (H - 0.3) / 2, 9.9); curtainOpen.add(m); }
// plants
for (const [x, z] of [[0.5, 9.4], [11.5, 9.4]]) { cyl(0.22, 0.45, M.black, x, 0.22, z); const p = new THREE.Mesh(new THREE.SphereGeometry(0.45, 10, 8), M.plant); p.position.set(x, 0.95, z); world.add(p); }
// room lights
const hyWhite = new THREE.PointLight(0xffffff, 0, 16, 1.2); hyWhite.position.set(6, H - 0.5, 5); hy.add(hyWhite);
const hyWhite2 = new THREE.PointLight(0xffffff, 0, 16, 1.2); hyWhite2.position.set(3, H - 0.5, 8); hy.add(hyWhite2);
const hyAmber = new THREE.PointLight(0xffa050, 0, 14, 1.4); hyAmber.position.set(4, H - 0.6, 4); hy.add(hyAmber);
const projGlow = new THREE.PointLight(0x88aaff, 0, 8, 1.5); projGlow.position.set(10.5, 1.8, 6.9); hy.add(projGlow);

// ---------- CLUB 1062 Reformer room ----------
const rf = new THREE.Group(); world.add(rf);
function reformer(x, z) { const g = new THREE.Group(); box(0.65, 0.32, 2.4, M.wood, 0, 0.36, 0, g); box(0.62, 0.1, 0.9, M.cream, 0, 0.57, 0.3, g); box(0.6, 0.06, 0.6, M.beige, 0, 0.55, -0.6, g); box(0.08, 0.9, 0.08, M.steel, 0.28, 0.6, -1.15, g); box(0.08, 0.9, 0.08, M.steel, -0.28, 0.6, -1.15, g); box(0.62, 0.06, 0.06, M.steel, 0, 1.05, -1.15, g); for (const [dx, dz] of [[-0.28, -1], [0.28, -1], [-0.28, 1], [0.28, 1]]) box(0.06, 0.2, 0.06, M.steel, dx, 0.1, dz, g); g.position.set(x, 0, z); g.traverse((o) => (o.castShadow = true)); rf.add(g); }
for (let i = 0; i < 4; i++) { reformer(13.6 + i * 1.75, 2.9); reformer(13.6 + i * 1.75, 6.6); }
box(7.4, 2.2, 0.03, M.mirror, 16.1, 1.4, 0.12, rf, false);
for (let i = 0; i < 6; i++) box(0.05, 2.4, 0.05, M.amberLed, 12.6 + i * 1.45, 1.3, 0.2, rf, false);
const rfLight = new THREE.PointLight(0xfff0dc, 1.2, 14, 1.2); rfLight.position.set(16, H - 0.4, 5); rf.add(rfLight);
const rfLight2 = new THREE.PointLight(0xfff0dc, 0.8, 12, 1.2); rfLight2.position.set(16, H - 0.4, 8.5); rf.add(rfLight2);

// ---------- front: reception, coffee, lounge, WC, PT, massage ----------
const fr = new THREE.Group(); world.add(fr);
box(2.6, 1.05, 0.7, M.wood, 15.0, 0.53, 12.3, fr); box(2.7, 0.05, 0.8, M.cream, 15.0, 1.07, 12.3, fr);          // reception desk
box(3.0, 0.95, 0.6, M.black, 18.4, 0.48, 11.75, fr); box(3.1, 0.05, 0.7, M.terrazzo, 18.4, 0.98, 11.75, fr);    // coffee counter
box(0.5, 0.45, 0.45, M.steel, 18.9, 1.23, 11.75, fr); box(0.4, 0.5, 0.35, M.cream, 17.7, 1.25, 11.8, fr);        // machine + display
box(2.2, 0.42, 0.85, M.beige, 14.2, 0.21, 14.3, fr); box(2.2, 0.45, 0.2, M.beige, 14.2, 0.55, 14.68, fr);       // sofa
for (const x of [16.6, 18.4]) { cyl(0.32, 0.72, M.wood, x, 0.36, 13.6, fr); for (const dx of [-0.6, 0.6]) box(0.45, 0.45, 0.45, M.beige, x + dx, 0.23, 13.6, fr); }
const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 0.65), new THREE.MeshBasicMaterial({ map: labelTex(['CLUB 1062 × HYROBX', 'two studios · one home'], '#F3EEE6', '#F2A23A'), transparent: true })); sign.position.set(15.0, 2.45, 11.42); fr.add(sign);
const frLight = new THREE.PointLight(0xffd7a8, 1.1, 12, 1.3); frLight.position.set(16, H - 0.4, 13); fr.add(frLight);
// WC + showers: cubicles
for (let i = 0; i < 4; i++) { box(0.06, 2.1, 1.5, M.wallLight, 0.9 + i * 1.5, 1.05, 14.2, fr); }
for (let i = 0; i < 3; i++) { box(0.9, 0.06, 0.9, M.steel, 1.65 + i * 1.5, 2.3, 14.2, fr); }
box(2.0, 0.85, 0.5, M.cream, 4.9, 0.43, 11.7, fr); // basins
box(0.06, 2.1, 1.8, M.wallLight, 3.25, 1.05, 12.3, fr);
// PT
box(0.6, 0.45, 1.6, M.black, 8.0, 0.23, 13.6, fr); box(0.1, 2.2, 0.1, M.steel, 7.2, 1.1, 14.6, fr); box(0.1, 2.2, 0.1, M.steel, 8.8, 1.1, 14.6, fr); box(1.7, 0.05, 0.05, M.steel, 8.0, 1.6, 14.6, fr);
// massage
box(0.75, 0.7, 1.9, M.cream, 10.9, 0.35, 13.4, fr); cyl(0.2, 0.5, M.wood, 11.7, 0.25, 14.6, fr);

// ---------- labels ----------
const labels = new THREE.Group(); scene.add(labels);
for (const r of ROOMS) { if (r.id === 'corridor') continue; const t = labelTex([r.short, `~${r.area} m²`], '#F3EEE6', r.color); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false })); const big = r.area > 60; s.scale.set(big ? 5 : 3.2, big ? 1.25 : 0.8, 1); s.position.set((r.x0 + r.x1) / 2, H + 0.6, (r.z0 + r.z1) / 2); s.renderOrder = 10; labels.add(s); }

// ---------- lights ----------
const amb = new THREE.AmbientLight(0xffffff, 0.12); scene.add(amb);
const sun = new THREE.DirectionalLight(0xfff1dd, 0.6); sun.position.set(14, 18, 26); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 12, bottom: -12 }); sun.target.position.set(10, 0, 7); scene.add(sun, sun.target);

// ---------- modes ----------
export const MODES = {
  hot: { name: 'HOT PERFORMANCE', sub: 'Red light on · 30–34 °C', text: 'Hot Strength, Hot Kettlebell, Hot Calisthenics. Small coached groups under the infrared / red-light ceiling.' },
  hybrid: { name: 'HYBRID ARENA', sub: 'Turf down · heat off', text: 'HYROX-inspired: sleds on the turf lane, SkiErg, RowErg, wall balls, sandbags + outdoor run loops.' },
  mobility: { name: 'MOBILITY', sub: 'Turf rolled away · warm', text: 'Hot Mobility, stretching and joint prep on mats. Bridges HYROBX and Reformer clients.' },
  mind: { name: 'MIND & RECOVERY', sub: 'Curtains closed · projection', text: 'Breathwork and red-light recovery with immersive projection: ocean, jungle or cosmic.' },
};
let mode = 'hot', theme = 'ocean';
export function setMode(m) {
  mode = m;
  const hot = m === 'hot', hyb = m === 'hybrid', mob = m === 'mobility', mind = m === 'mind';
  panels.forEach((p) => (p.material.emissiveIntensity = hot ? 2.6 : mob ? 1.0 : mind ? 0.55 : 0.0));
  panels.forEach((p) => p.material.color.set(hyb ? 0x2a2a2a : 0x8e1c12));
  redLights.forEach((l) => (l.intensity = hot ? 9 : mob ? 3 : mind ? 1.6 : 0));
  hyWhite.intensity = hyb ? 22 : 0; hyWhite2.intensity = hyb ? 14 : 0;
  hyAmber.intensity = mob ? 8 : hot ? 1.5 : 0;
  turf.visible = hyb; turfRoll.visible = !hyb; sleds.visible = hyb; hybridProps.visible = hyb;
  kbFloor.visible = hot; mats.visible = mob || mind;
  curtains.visible = mind; curtainOpen.visible = !mind;
  M.proj.map = projTex(mind ? theme : hyb ? 'timer' : 'logo'); M.proj.needsUpdate = true;
  projGlow.color.set(theme === 'jungle' ? 0x66ff88 : theme === 'cosmic' ? 0xaa66ff : 0x66aaff); projGlow.intensity = mind ? 4 : 0;
  amb.intensity = mind ? 0.05 : 0.12;
  document.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === m));
  const info = MODES[m]; const el = document.getElementById('mode-info'); if (el) el.innerHTML = `<b>${info.name}</b><span>${info.sub}</span><p>${info.text}</p>`;
  document.getElementById('themes').style.display = mind ? 'grid' : 'none';
}
export function setTheme(t) { theme = t; document.querySelectorAll('[data-theme]').forEach((b) => b.classList.toggle('on', b.dataset.theme === t)); setMode('mind'); }

// ---------- views ----------
let view = 'orbit'; const P = { x: 9.5, z: 13.5, yaw: 0, pitch: -0.05, eye: 1.65 };
function setDoll(on) { ceiling.visible = !on; labels.visible = on && document.getElementById('lbl').checked; }
export function overview() { view = 'orbit'; document.body.dataset.view = 'orbit'; setDoll(true); controls.enabled = true; camera.position.set(10, 23, 24); controls.target.set(10, 0, 7.5); controls.update(); hl('v-orbit'); }
export function planView() { view = 'orbit'; document.body.dataset.view = 'orbit'; setDoll(true); controls.enabled = true; camera.position.set(10, 30, 7.6); controls.target.set(10, 0, 7.5); controls.update(); hl('v-plan'); }
export function enterWalk(p) { view = 'walk'; document.body.dataset.view = 'walk'; setDoll(false); controls.enabled = false; Object.assign(P, p || { x: 9.5, z: 13.2, yaw: 0, pitch: -0.05 }); hl('v-walk'); }
function hl(id) { document.querySelectorAll('.views button').forEach((b) => b.classList.toggle('on', b.id === id)); }
const blocked = (x, z) => x < 0.3 || x > W - 0.3 || z < 0.3 || z > D - 0.3 || COLL.some(([a, b, c, d]) => x > a - 0.22 && x < b + 0.22 && z > c - 0.22 && z < d + 0.22);
function moveP(f, s) { const dx = -Math.sin(P.yaw) * f + Math.cos(P.yaw) * s, dz = -Math.cos(P.yaw) * f - Math.sin(P.yaw) * s; if (!blocked(P.x + dx, P.z)) P.x += dx; if (!blocked(P.x, P.z + dz)) P.z += dz; }
const keys = {}; addEventListener('keydown', (e) => (keys[e.key.toLowerCase()] = true)); addEventListener('keyup', (e) => (keys[e.key.toLowerCase()] = false));
let drag = null; renderer.domElement.addEventListener('pointerdown', (e) => { if (view === 'walk') drag = { x: e.clientX, y: e.clientY }; });
addEventListener('pointermove', (e) => { if (drag && view === 'walk') { P.yaw -= (e.clientX - drag.x) * 0.004; P.pitch = Math.max(-0.9, Math.min(0.6, P.pitch - (e.clientY - drag.y) * 0.003)); drag = { x: e.clientX, y: e.clientY }; } });
addEventListener('pointerup', () => (drag = null));
const pad = {}; document.querySelectorAll('#pad [data-k]').forEach((b) => { b.addEventListener('pointerdown', (e) => { e.preventDefault(); pad[b.dataset.k] = true; }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => (pad[b.dataset.k] = false)); });

// ---------- guided tour ----------
const TOUR = [
  { t: 'Welcome', s: 'CLUB 1062 × HYROBX · ~300 m²', p: 'Two independent studios under one roof, with shared reception, coffee and showers.', cam: [10, 23, 24], tgt: [10, 0, 7.5], m: 'hot' },
  { t: 'Reception · coffee · lounge', s: 'Shared · one entrance', p: 'One check-in for both studios. Coffee as a pop-up counter.', walk: { x: 12.9, z: 14.6, yaw: -0.85, pitch: -0.1 }, m: 'hot' },
  { t: 'HYROBX · Hot Performance', s: 'Red light on · 30–34 °C', p: 'Hot Strength and Hot Kettlebell under the infrared / red-light ceiling.', walk: { x: 9.6, z: 9.6, yaw: 0.35, pitch: -0.12 }, m: 'hot' },
  { t: 'HYROBX · Hybrid Arena', s: 'Turf down · heat off', p: 'HYROX-inspired: sleds, SkiErg, RowErg, wall balls, sandbags + outdoor runs.', walk: { x: 11.2, z: 9.3, yaw: 1.2, pitch: -0.18 }, m: 'hybrid' },
  { t: 'HYROBX · Mobility', s: 'Turf rolled away · warm', p: 'Hot Mobility and stretching on mats.', walk: { x: 9.6, z: 9.6, yaw: 0.6, pitch: -0.2 }, m: 'mobility' },
  { t: 'HYROBX · Mind & Recovery', s: 'Curtains closed · projection', p: 'Breathwork and red-light recovery with immersive projection.', walk: { x: 2.2, z: 7.2, yaw: -1.35, pitch: -0.02 }, m: 'mind' },
  { t: 'CLUB 1062 · Reformer', s: '8 Megaformer-style machines', p: 'Calm, premium machine-based strength. Separate room, separate business.', walk: { x: 13.9, z: 9.6, yaw: -0.55, pitch: -0.16 }, m: 'hot' },
  { t: 'Two studios. One home.', s: 'Independent businesses · shared infrastructure', p: 'Rooms, costs and brands stay clear. The community is shared.', cam: [10, 30, 7.6], tgt: [10, 0, 7.5], m: 'hot' },
];
let tour = null;
function caption(st) { const l = document.getElementById('cap'); l.innerHTML = `<span>${st.s}</span><b>${st.t}</b><p>${st.p}</p>`; l.style.opacity = 1; }
function goStop(i) { tour.i = i; tour.t = 0; const st = TOUR[i]; setMode(st.m); if (st.walk) { setDoll(false); tour.walk = { ...st.walk }; tour.cam = null; } else { setDoll(true); tour.walk = null; tour.cam = { p: new THREE.Vector3(...st.cam), t: new THREE.Vector3(...st.tgt) }; } caption(st); }
export function startTour() { view = 'tour'; document.body.dataset.view = 'tour'; controls.enabled = false; tour = { i: 0, t: 0 }; goStop(0); hl('v-tour'); }
export function endTour() { tour = null; document.getElementById('cap').style.opacity = 0; overview(); }
function tourStep(dt) {
  tour.t += dt; const st = TOUR[tour.i];
  if (tour.walk) { const w = tour.walk; P.x += (w.x - P.x) * 0.05; P.z += (w.z - P.z) * 0.05; P.yaw += (w.yaw - P.yaw) * 0.05; P.pitch += (w.pitch - P.pitch) * 0.05; w.yaw += dt * 0.05; camera.position.set(P.x, P.eye, P.z); camera.lookAt(P.x - Math.sin(P.yaw) * Math.cos(P.pitch), P.eye + Math.sin(P.pitch), P.z - Math.cos(P.yaw) * Math.cos(P.pitch)); }
  else { camera.position.lerp(tour.cam.p, 0.04); controls.target.lerp(tour.cam.t, 0.04); camera.lookAt(controls.target); }
  if (tour.t > 7 && !tour.hold) { if (tour.i + 1 < TOUR.length) goStop(tour.i + 1); else endTour(); }
}

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
document.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => setMode(b.dataset.mode)));
document.querySelectorAll('[data-theme]').forEach((b) => (b.onclick = () => setTheme(b.dataset.theme)));
$('v-orbit').onclick = overview; $('v-plan').onclick = planView; $('v-walk').onclick = () => enterWalk(); $('v-tour').onclick = startTour;
$('tour-next').onclick = () => tour && (tour.i + 1 < TOUR.length ? goStop(tour.i + 1) : endTour()); $('tour-stop').onclick = endTour;
$('lbl').onchange = () => setDoll(view !== 'walk');
$('toggle').onclick = () => document.body.classList.toggle('collapsed');
$('shot').onclick = () => { renderer.render(scene, camera); const a = document.createElement('a'); a.href = renderer.domElement.toDataURL('image/png'); a.download = 'club1062-hyrobx-view.png'; a.click(); };
$('rooms').innerHTML = ROOMS.map((r) => `<tr><td><i style="background:${r.color}"></i>${r.name}</td><td class="r">~${r.area}</td></tr>`).join('') + `<tr class="t"><td>Total</td><td class="r">~${ROOMS.reduce((a, r) => a + r.area, 0)} m²</td></tr>`;
$('start').onclick = () => { $('welcome').style.display = 'none'; startTour(); };
$('explore').onclick = () => { $('welcome').style.display = 'none'; overview(); };

setMode('hot'); overview();
window.__api = { setMode, setTheme, overview, planView, enterWalk, startTour, endTour, goStop: (i) => { if (!tour) startTour(); goStop(i); tour.hold = true; }, P, camera, controls, setDoll, scene };

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (view === 'walk') {
    const sp = (keys.shift ? 3 : 1.6) * dt, fw = (keys.w || keys.arrowup || pad.f ? 1 : 0) - (keys.s || keys.arrowdown || pad.b ? 1 : 0), sd = (keys.d || pad.r ? 1 : 0) - (keys.a || pad.l ? 1 : 0);
    P.yaw -= ((keys.arrowright || pad.tr ? 1 : 0) - (keys.arrowleft || pad.tl ? 1 : 0)) * 1.6 * dt;
    if (fw || sd) moveP(fw * sp, sd * sp);
    camera.position.set(P.x, P.eye, P.z);
    camera.lookAt(P.x - Math.sin(P.yaw) * Math.cos(P.pitch), P.eye + Math.sin(P.pitch), P.z - Math.cos(P.yaw) * Math.cos(P.pitch));
  } else if (view === 'tour') tourStep(dt);
  else controls.update();
  renderer.render(scene, camera);
});
addEventListener('resize', () => { camera.aspect = app.clientWidth / app.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(app.clientWidth, app.clientHeight); });
