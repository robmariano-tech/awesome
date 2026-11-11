import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';

// Units: metres. Plan x → three x, plan y (down on drawing) → three z, height → three y.
// Origin (0,0) = inner corner, top wall / left wall of the sanitary block (KG plan GE02, scale 1:100).
// Dimensions from the measured survey (Aufmaß Drühl Partner, 19.12.2008 / 06.01.2009) and read off the plan.

const ROOMS = [
  { id: 'A', name: 'Sanitários existentes', sub: 'WC-Anlage · 31,9 m²', use: 'Vestiário feminino + WC', x0: 0, x1: 7.0, z0: 0, z1: 4.7, color: 0x8fb3c9 },
  { id: 'B', name: 'Corredor + Depósito 1', sub: 'Flur + Lagerraum 1 · 29,6 m² · 6,62 × 3,48 m', use: 'Lockers / espera · opção sala PT', x0: 7.0, x1: 14.4, z0: 0, z1: 3.48, color: 0xc9b98f },
  { id: 'B2', name: '', sub: '', use: '', x0: 7.0, x1: 10.2, z0: 3.48, z1: 5.3, color: 0xc9b98f },
  { id: 'C', name: 'Depósito 2', sub: 'Lagerraum 2 · 37,2 m² · 7,25 × 4,99 m', use: 'SALA DE FORÇA', x0: 14.95, x1: 22.18, z0: 0.35, z1: 5.29, color: 0xd98c5f },
  { id: 'D', name: 'Sala técnica / ventilação', sub: 'Technikraum · 40,0 m² · 6,83 × 5,63 m', use: 'SALA HYBRID', x0: 16.54, x1: 22.18, z0: 5.8, z1: 12.71, color: 0xd9c35f },
  { id: 'E1', name: 'Ducha + WC', sub: 'Dusche/WC · 3,83 × 1,29 m', use: '', x0: 10.78, x1: 14.4, z0: 3.88, z1: 5.18, color: 0x9fc99f },
  { id: 'E2', name: 'Vestiário funcionários', sub: 'Umkleide Personal · 22,5 m² (total)', use: 'Vestiário masculino', x0: 9.84, x1: 13.84, z0: 5.8, z1: 9.53, color: 0x9fc99f },
  { id: 'E3', name: 'Depósito (AR)', sub: '', use: '', x0: 13.25, x1: 15.95, z0: 5.8, z1: 7.06, color: 0x9fc99f },
  { id: 'WCa', name: 'WC (GE02)', sub: '≈3,7 m²', use: '', x0: -2.06, x1: -0.4, z0: 3.85, z1: 5.12, color: 0x8fb3c9 },
];

// Common building areas (not part of the unit) — shown in grey
const COMMON = [
  { name: 'Escada SF1 (prédio)', sub: '2ª rota de fuga?', x0: -2.47, x1: -0.4, z0: -0.2, z1: 3.6 },
  { name: 'Corredor do prédio', sub: 'VH Kellerflur · bomba de esgoto', x0: 9.6, x1: 15.95, z0: 9.88, z1: 11.6 },
];

// Walls as axis-aligned boxes [x0,x1,z0,z1]
const WALLS = [
  // exterior top wall (very thick basement wall)
  [-2.7, 14.95, -0.9, 0], [14.32, 23.0, -0.55, 0.35],
  // facade wall (Friedrichstraße) with two window niches (light wells)
  [22.18, 23.0, 0.35, 2.06], [22.56, 23.0, 2.06, 4.94], [22.18, 23.0, 4.94, 6.65], [22.56, 23.0, 6.65, 8.94], [22.18, 23.0, 8.94, 13.3],
  // bottom wall of plant room
  [15.95, 23.0, 12.71, 13.3],
  // wall plant room / building corridor (door gap 11.6–12.6)
  [15.95, 16.54, 5.8, 11.6], [15.95, 16.54, 12.6, 12.71],
  // wall Storage 2 / plant room (opening x 18.37–20.13)
  [13.25, 18.37, 5.23, 5.8], [20.13, 22.18, 5.29, 5.8],
  // pier between Storage 1 and Storage 2 (opening z 1.24–3.48)
  [14.32, 14.95, 0, 1.24],
  // wall Storage 2 left (behind shower block)
  [14.4, 14.95, 3.48, 5.23],
  // shower block: top, left, partitions
  [10.2, 14.4, 3.48, 3.88], [10.2, 10.78, 3.88, 5.18], [12.07, 12.22, 3.88, 5.18], [12.9, 13.0, 3.88, 5.18],
  // wall shower block / staff changing (door gap 12.13–13.07)
  [9.84, 12.13, 5.18, 5.8], [13.07, 13.25, 5.18, 5.8],
  // staff changing: left wall (door gap 5.9–6.9), partition, right wall, AR bottom, bottom wall
  [9.6, 9.84, 5.3, 5.9], [9.6, 9.84, 6.9, 9.88], [11.66, 11.84, 6.94, 9.53], [13.84, 14.13, 7.06, 9.88], [13.13, 15.95, 7.06, 7.24], [9.6, 15.95, 9.53, 9.88],
  // bottom wall of B extension (door to building stair, gap 7.9–8.9)
  [7.0, 7.9, 5.3, 5.9], [8.9, 9.84, 5.3, 5.9],
  // pier between A and B (top)
  [7.0, 7.71, 0, 1.2],
  // A bottom wall (glass-block niche x 1.5–2.6)
  [-2.1, 1.5, 4.7, 5.5], [1.5, 2.6, 5.1, 5.5], [2.6, 7.0, 4.7, 5.5],
  // A left wall / SF1 stair wall
  [-0.4, 0, 0, 3.85],
  // small WC walls
  [-2.47, -0.4, 3.6, 3.85], [-2.47, -2.06, 3.85, 5.5],
  // sanitary internals (approximate)
  [0, 2.65, 1.2, 1.35], [2.6, 2.75, 0, 1.2], [1.35, 1.5, 1.35, 3.6], [0, 1.35, 3.6, 3.75],
  [3.25, 3.35, 1.35, 2.2], [3.25, 3.35, 3.0, 3.8],
  // corridor bottom wall + lift shaft walls
  [9.6, 15.95, 11.6, 12.1],
];

const LIFT = { x0: 14.13, x1: 15.78, z0: 7.41, z1: 9.53 };
const STAIR = { x0: 2.76, x1: 6.4, z0: 0, z1: 1.19, landingX1: 6.96 }; // bottom step at x≈6.4, rising west
const FLOOR_TO_FLOOR = 2.87; // KG floor at −2.870 m below EG floor (plan)

// ---------- scene ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(app.clientWidth, app.clientHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x111214);

const camera = new THREE.PerspectiveCamera(45, app.clientWidth / app.clientHeight, 0.1, 200);
function applyOffset() {
  const w = app.clientWidth, h = app.clientHeight;
  const off = (w > 800 && !document.body.classList.contains('collapsed')) ? 175 : 0;
  camera.aspect = w / h;
  if (off) camera.setViewOffset(w, h, -off, 0, w, h); else camera.clearViewOffset();
  camera.updateProjectionMatrix();
}
applyOffset();
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
const CENTER = new THREE.Vector3(10.3, 0, 6.2);

function viewIso() { camera.position.set(-2, 21, 25); controls.target.copy(CENTER); controls.update(); }
function viewTop() { camera.position.set(CENTER.x, 34, CENTER.z + 0.01); controls.target.copy(CENTER); controls.update(); }
function viewStrength() { camera.position.set(21.7, 1.6, 5.0); controls.target.set(16.8, 1.0, 1.4); controls.update(); }
function viewHybrid() { camera.position.set(21.8, 1.6, 12.4); controls.target.set(17.6, 1.0, 6.4); controls.update(); }
viewIso();

scene.add(new THREE.HemisphereLight(0xffffff, 0x333340, 1.6));
const sun = new THREE.DirectionalLight(0xffffff, 1.6);
sun.position.set(-8, 25, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, near: 1, far: 60 });
sun.shadow.camera.position.set(CENTER.x - 8, 25, CENTER.z + 12);
sun.target.position.copy(CENTER);
scene.add(sun, sun.target);

const world = new THREE.Group();
scene.add(world);

// ---------- helpers ----------
const mat = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85, ...o });
function box(x0, x1, y0, y1, z0, z1, material, parent = world) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0);
  const m = new THREE.Mesh(g, material);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  m.castShadow = true; m.receiveShadow = true;
  parent.add(m);
  return m;
}
function label(lines, x, y, z, opts = {}, parent = world) {
  const size = opts.size || 1;
  const c = document.createElement('canvas');
  const ctx = c.getContext('2d');
  const fs = [46, 30, 30];
  c.width = 1024; c.height = 64 + lines.length * 52;
  ctx.fillStyle = opts.bg || 'rgba(12,12,14,0.78)';
  const r = 18; ctx.beginPath(); ctx.roundRect(4, 4, c.width - 8, c.height - 8, r); ctx.fill();
  lines.forEach((t, i) => {
    ctx.font = `${i === 0 ? 700 : 400} ${fs[Math.min(i, 2)]}px Helvetica, Arial, sans-serif`;
    ctx.fillStyle = i === 0 ? (opts.color || '#ffffff') : '#c9c9c4';
    ctx.textAlign = 'center';
    ctx.fillText(t, c.width / 2, 58 + i * 50);
  });
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  const w = 4.6 * size;
  s.scale.set(w, w * c.height / c.width, 1);
  s.position.set(x, y, z);
  s.renderOrder = 10;
  parent.add(s);
  return s;
}

// ---------- build ----------
const state = { H: 2.55, equip: true, ceiling: false, labels: true };
let equipGroup, labelGroup, ceilingGroup;

function clear(g) { while (g.children.length) { const c = g.children.pop(); c.geometry?.dispose(); c.material?.map?.dispose(); c.material?.dispose?.(); } }

function build() {
  clear(world);
  const H = state.H;
  equipGroup = new THREE.Group(); labelGroup = new THREE.Group(); ceilingGroup = new THREE.Group();
  world.add(equipGroup, labelGroup, ceilingGroup);

  // ground (outside footprint)
  box(-5, 26, -0.06, -0.05, -3, 16, mat(0x1a1b1e), world).receiveShadow = true;

  // floors
  for (const r of ROOMS) box(r.x0, r.x1, -0.05, 0, r.z0, r.z1, mat(r.color, { roughness: 0.95 }));
  // fill floor under thin gaps (doorways)
  box(-2.47, 22.2, -0.049, -0.001, 0, 12.71, mat(0x2a2b2f));
  for (const c of COMMON) box(c.x0, c.x1, -0.05, 0.001, c.z0, c.z1, mat(0x55565c));

  // walls
  const wallMat = mat(0xe9e6df);
  for (const [x0, x1, z0, z1] of WALLS) box(x0, x1, 0, H, z0, z1, wallMat);
  // lift shaft (common)
  box(LIFT.x0, LIFT.x1, 0, H, LIFT.z0, LIFT.z1, mat(0x6a6b70));

  // window glass + light wells outside
  const glass = mat(0x9fd3ff, { transparent: true, opacity: 0.45, roughness: 0.1 });
  for (const [z0, z1] of [[2.06, 4.94], [6.65, 8.94]]) {
    box(22.5, 22.56, Math.max(H - 0.75, 1.4), H - 0.1, z0 + 0.1, z1 - 0.1, glass);
    box(23.0, 24.1, 0, H + 0.6, z0, z1, mat(0x3a3b40)); // light well (Lichtschacht)
  }
  box(1.5, 2.6, H - 0.7, H - 0.15, 5.05, 5.1, glass); // glass-block niche

  // stair from EG (rising west); steps up to EG floor level
  const nSteps = 16, rise = FLOOR_TO_FLOOR / nSteps, run = (STAIR.x1 - STAIR.x0) / nSteps;
  const stairMat = mat(0x8a8780);
  for (let i = 0; i < nSteps; i++) {
    const xR = STAIR.x1 - i * run;
    box(xR - run, xR, 0, rise * (i + 1), STAIR.z0 + 0.02, STAIR.z1 - 0.02, stairMat);
  }

  // plant-room downstand beam (approx. 30 cm, from dashed line on plan)
  box(16.54, 22.18, H - 0.30, H, 9.8, 10.1, mat(0xb7b2a8));
  // ventilation shafts (Zuluft / Abluft)
  box(17.72, 18.85, 0, H, 12.18, 12.71, mat(0x7d8088));
  box(18.88, 20.01, 0, H, 12.18, 12.71, mat(0x7d8088));

  // ceiling (optional)
  const ceilMat = mat(0xdedbd3, { transparent: true, opacity: 0.35, side: THREE.DoubleSide });
  for (const r of ROOMS) box(r.x0, r.x1, H, H + 0.02, r.z0, r.z1, ceilMat, ceilingGroup);
  ceilingGroup.visible = state.ceiling;

  // ----- labels -----
  const y = H + 0.9;
  for (const r of ROOMS) {
    if (!r.name) continue;
    const lines = [r.use || r.name, r.use ? `${r.name}` : '', r.sub].filter(Boolean);
    label(lines, (r.x0 + r.x1) / 2, y, (r.z0 + r.z1) / 2, { size: r.id === 'C' || r.id === 'D' ? 1.15 : 0.85, color: r.id === 'C' ? '#ffb48a' : r.id === 'D' ? '#ffe27a' : '#fff' }, labelGroup);
  }
  for (const c of COMMON) label([c.name, c.sub], (c.x0 + c.x1) / 2, y - 0.4, (c.z0 + c.z1) / 2, { size: 0.7, color: '#aab' }, labelGroup);
  label(['Escada ↑ térreo', '4,20 × 1,19 m'], 4.6, y + 0.4, 0.6, { size: 0.75 }, labelGroup);
  label(['Elevador (prédio)'], 14.95, y - 0.6, 8.5, { size: 0.6, color: '#aab' }, labelGroup);
  label(['Fachada Friedrichstraße', 'poços de luz (janelas altas)'], 24.4, y + 0.3, 6.5, { size: 0.8, color: '#9fd3ff' }, labelGroup);
  label([`Viga ≈ ${(H - 0.3).toFixed(2)} m livre`], 19.4, H + 0.35, 9.95, { size: 0.65, color: '#ff8a7a' }, labelGroup);
  label([`Pé-direito livre: ${H.toFixed(2)} m`], 18.6, H + 1.9, 2.8, { size: 0.8, color: '#ff8a7a' }, labelGroup);
  labelGroup.visible = state.labels;

  // ----- equipment proposal -----
  buildEquipment(H);
  equipGroup.visible = state.equip;

  // scale person (1,80 m) in strength room
  person(17.6, 3.6, 0x2f6fd6);
}

function person(x, z, color, parent = world) {
  const m = mat(color);
  const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 1.0, 6, 12), m);
  body.position.set(x, 0.7, z); body.castShadow = true; parent.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 12), m);
  head.position.set(x, 1.67, z); head.castShadow = true; parent.add(head);
}

function buildEquipment(H) {
  const g = equipGroup;
  const black = mat(0x232326, { roughness: 0.5 });
  const steel = mat(0x5a5d63, { metalness: 0.6, roughness: 0.4 });
  const rubber = mat(0x18181a);
  const turf = mat(0x2f6b3a);
  const wood = mat(0x8d6a45);

  // --- STRENGTH (Storage 2, 7.25 × 4.99) ---
  // 2 lifting platforms 2.0 × 2.0 + half racks against top wall
  for (const x of [15.5, 18.2]) {
    box(x, x + 2.4, 0, 0.04, 0.45, 2.45, wood, g);
    const rackH = Math.min(2.3, H - 0.05);
    for (const [px, pz] of [[x + 0.45, 0.5], [x + 1.95, 0.5], [x + 0.45, 1.3], [x + 1.95, 1.3]]) box(px - 0.04, px + 0.04, 0, rackH, pz - 0.04, pz + 0.04, steel, g);
    box(x + 0.41, x + 1.99, rackH - 0.06, rackH, 0.46, 1.34, steel, g);
    box(x + 0.1, x + 2.3, 1.0, 1.05, 1.55, 1.6, steel, g); // barbell
    person(x + 1.2, 1.9, 0xd6602f, g);
  }
  // dumbbell rack + bench + kettlebells along bottom side
  box(15.2, 17.7, 0, 0.85, 4.35, 5.05, black, g);
  box(18.2, 19.4, 0, 0.45, 4.55, 4.9, black, g);
  box(19.8, 21.0, 0, 0.45, 4.55, 4.9, black, g);
  for (let i = 0; i < 6; i++) box(21.0 + (i % 2) * 0.45, 21.3 + (i % 2) * 0.45, 0, 0.28, 1.0 + Math.floor(i / 2) * 0.55, 1.3 + Math.floor(i / 2) * 0.55, black, g);
  // rubber floor zone
  box(15.0, 22.15, 0.002, 0.012, 0.4, 5.25, rubber, g);

  // --- HYBRID (plant room, 5.63 × 6.83) ---
  box(16.6, 22.15, 0.002, 0.012, 5.85, 12.15, rubber, g);
  // turf strip along facade 1.4 × 6.0
  box(20.6, 22.0, 0.012, 0.03, 6.0, 12.0, turf, g);
  // sled
  box(21.0, 21.6, 0.03, 0.55, 6.3, 7.0, black, g);
  // ergs along inner wall (x ≈ 16.7–18.1)
  for (let i = 0; i < 2; i++) box(16.8, 19.2, 0, 0.5, 6.1 + i * 0.85, 6.6 + i * 0.85, black, g); // RowErg 2.4 × 0.6
  for (let i = 0; i < 2; i++) box(16.8, 17.4, 0, Math.min(2.1, H - 0.05), 8.0 + i * 0.85, 8.6 + i * 0.85, black, g); // SkiErg
  for (let i = 0; i < 2; i++) box(16.8, 18.0, 0, 1.2, 10.4 + i * 0.85, 10.95 + i * 0.85, black, g); // BikeErg / AirBike
  // wall-ball targets on wall shared with storage (HYROX approx. 2.70 m / 3.00 m)
  const red = mat(0xe0563f, { emissive: 0x551a10 });
  const ok = mat(0x5fd38a, { emissive: 0x10331d });
  for (const [h, xx] of [[2.7, 19.0], [3.0, 19.6]]) {
    const m = h <= H - 0.05 ? ok : red;
    box(xx - 0.2, xx + 0.2, h - 0.04, h + 0.04, 5.82, 5.9, m, g);
    box(xx - 0.01, xx + 0.01, 0, h, 5.86, 5.88, m, g);
  }
  label([`Alvo wall ball 2,70 / 3,00 m`, H >= 3.05 ? 'cabe ✅' : H >= 2.75 ? 'só 2,70 m cabe ⚠️' : 'NÃO cabe ❌'], 19.3, Math.max(H, 3.0) + 0.55, 6.3, { size: 0.65, color: H >= 3.05 ? '#5fd38a' : '#ff8a7a' }, g);
  person(19.3, 8.4, 0xd6602f, g);

  // --- changing / lockers ---
  box(7.2, 7.6, 0, 1.8, 1.4, 3.4, mat(0x444a55), g); // lockers B
  box(13.4, 14.2, 0, 1.8, 0.2, 3.3, mat(0x444a55), g);
  box(10.0, 12.6, 0, 0.45, 2.9, 3.3, wood, g); // bench
  box(10.0, 11.5, 0, 0.45, 6.2, 6.55, wood, g);
  box(3.5, 6.8, 0, 0.45, 4.2, 4.6, wood, g);
}

build();

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
$('h').addEventListener('input', (e) => { state.H = parseFloat(e.target.value); $('hv').textContent = state.H.toFixed(2) + ' m'; build(); });
$('equip').addEventListener('change', (e) => { state.equip = e.target.checked; equipGroup.visible = state.equip; });
$('ceil').addEventListener('change', (e) => { state.ceiling = e.target.checked; ceilingGroup.visible = state.ceiling; });
$('lab').addEventListener('change', (e) => { state.labels = e.target.checked; labelGroup.visible = state.labels; });
const setLabels = (v) => { state.labels = v; $('lab').checked = v; labelGroup.visible = v; };
$('v-iso').onclick = () => { setLabels(true); viewIso(); }; $('v-top').onclick = () => { setLabels(true); viewTop(); };
$('v-str').onclick = () => { setLabels(false); viewStrength(); }; $('v-hyb').onclick = () => { setLabels(false); viewHybrid(); };
$('toggle').onclick = () => { document.body.classList.toggle('collapsed'); applyOffset(); };

window.addEventListener('resize', () => {
  applyOffset();
  renderer.setSize(app.clientWidth, app.clientHeight);
});
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
