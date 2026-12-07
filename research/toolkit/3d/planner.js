import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* HYROBX — top floor planner. Units: metres. x = along the building (back → street/shop window), z = across (brick wall = 0). */
const H = 3.9;
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(app.clientWidth, app.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0e0f12);
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.35;
const camera = new THREE.PerspectiveCamera(55, app.clientWidth / app.clientHeight, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495; controls.target.set(11, 0.8, 3);

// ---------- textures ----------
function canvasTex(w, h, draw, rep = [1, 1]) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
const speckle = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#5d5f63'; x.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = Math.random(); x.fillStyle = v < 0.5 ? 'rgba(30,31,34,.8)' : v < 0.85 ? 'rgba(140,142,146,.8)' : 'rgba(210,210,214,.7)'; x.fillRect(rnd(0, w), rnd(0, h), rnd(1, 2.5), rnd(1, 2.5)); } }, [10, 4]);
const brick = canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#5a4a40'; x.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let c = -1; c < 7; c++) { const k = rnd(0.75, 1.1); x.fillStyle = `rgb(${138 * k | 0},${82 * k | 0},${60 * k | 0})`; x.fillRect(c * 96 + (r % 2) * 48 + 3, r * 32 + 3, 90, 26); } }, [12, 2]);
const turfTex = () => canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#1d2a22'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${40 + rnd(0, 30) | 0},${70 + rnd(0, 40) | 0},${50 + rnd(0, 20) | 0},.6)`; x.fillRect(rnd(0, w), rnd(0, h), 1.5, 3); } });
const oak = canvasTex(256, 256, (x, w, h) => { for (let i = 0; i < 4; i++) { const k = rnd(0.85, 1.1); x.fillStyle = `rgb(${150 * k | 0},${104 * k | 0},${66 * k | 0})`; x.fillRect(i * 64, 0, 62, h); } });

// ---------- materials ----------
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xf2f1ee, roughness: 0.9 }),
  brick: new THREE.MeshStandardMaterial({ map: brick, roughness: 0.95 }),
  ceil: new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.9 }),
  floor: new THREE.MeshStandardMaterial({ map: speckle, roughness: 0.85 }),
  cafe: new THREE.MeshStandardMaterial({ map: oak, roughness: 0.6 }),
  black: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.3 }),
  matte: new THREE.MeshStandardMaterial({ color: 0x232326, roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8e9196, roughness: 0.35, metalness: 0.9 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.2, metalness: 1 }),
  plate: new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.7 }),
  pad: new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ map: oak, roughness: 0.7 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbfd8ea, transparent: true, opacity: 0.25, roughness: 0.05 }),
  led: new THREE.MeshBasicMaterial({ color: 0xf4f6ff }),
  neon: new THREE.MeshBasicMaterial({ color: 0xffffff }),
  screen: new THREE.MeshBasicMaterial({ color: 0x1e2a4a }),
  ball: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.9 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }),
};
function B(g, w, h, d, mat, x, y, z) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; g.add(m); return m; }
function C(g, r, h, mat, x, y, z, axis = 'y', seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); return m; }

// ---------- building ----------
const building = new THREE.Group(); scene.add(building);
function slab(x0, x1, z0, z1, mat, y = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; building.add(m); }
slab(0.29, 22.12, 0, 5.9, M.floor); slab(9.6, 13.5, 5.9, 6.6, M.floor); slab(16.47, 22.12, 6.2, 10.06, M.cafe, 0.001);
slab(2.76, 6.99, 0, 1.3, new THREE.MeshStandardMaterial({ color: 0x060607 }), 0.002);
const WALLS = [[-0.41, 0.29, 0, 5.6], [22.12, 22.6, 0, 2.24], [22.12, 22.6, 5.29, 6.6], [22.12, 22.6, 9.5, 10.45], [20.7, 22.12, 5.6, 6.5],
  [14.24, 14.82, 4.65, 6.53], [14.82, 17.35, 5.53, 6.18], [16.0, 16.5, 6.1, 6.5], [6.99, 7.58, 0, 0.77], [6.99, 7.58, 4.88, 6.0],
  [0.29, 1.35, 5.12, 6.0], [2.5, 4.4, 5.12, 6.0], [5.95, 6.99, 5.12, 6.0], [7.58, 9.6, 5.9, 6.9], [9.0, 9.6, 6.9, 10.4], [9.0, 22.6, 10.06, 10.45],
  [13.82, 16.47, 7.53, 10.06], [9.6, 12.6, 6.6, 6.75], [13.5, 13.82, 6.6, 6.75]];
const wallMeshes = [];
for (const [x0, x1, z0, z1] of WALLS) wallMeshes.push(B(building, x1 - x0, H, z1 - z0, M.wall, (x0 + x1) / 2, H / 2, (z0 + z1) / 2));
const brickWall = B(building, 23, H, 0.3, M.brick, 11.1, H / 2, -0.15); // exposed brick wall
// shop window + entrance + courtyard doors
B(building, 0.06, H - 0.3, 3.05, M.glass, 22.3, (H - 0.3) / 2 + 0.3, 3.765); B(building, 0.48, 0.3, 3.05, M.matte, 22.36, 0.15, 3.765);
B(building, 0.06, 2.6, 2.9, M.glass, 22.3, 1.3, 8.05);
for (const [x0, x1] of [[1.35, 2.5], [4.4, 5.95]]) B(building, x1 - x0, 2.7, 0.05, M.glass, (x0 + x1) / 2, 1.35, 5.5);
// glass partition café | training
B(building, 1.25, 2.6, 0.04, M.glass, 17.98, 1.3, 6.3); B(building, 1.1, 2.6, 0.04, M.glass, 20.15, 1.3, 6.3);
// stair railing
B(building, 3.64, 1.0, 0.04, M.glass, 4.58, 0.5, 1.3); B(building, 0.04, 1.0, 1.3, M.glass, 6.4, 0.5, 0.65);
// black ceiling (visible from below only) + linear LED strips
const ceil = new THREE.Mesh(new THREE.PlaneGeometry(23, 11), M.ceil); ceil.rotation.x = Math.PI / 2; ceil.position.set(11.1, H, 5.1); building.add(ceil);
const strips = [];
for (const z of [1.3, 3.0, 4.7]) { const s = new THREE.Mesh(new THREE.BoxGeometry(21.2, 0.03, 0.05), M.led); s.position.set(11.2, H - 0.02, z); building.add(s); strips.push(s); }
for (const [x, z] of [[4, 3], [11, 2], [11, 4.5], [18, 2], [18, 4.5], [19, 8]]) { const l = new THREE.PointLight(0xf4f2ff, 9, 9, 1.4); l.position.set(x, H - 0.4, z); scene.add(l); }
scene.add(new THREE.HemisphereLight(0xffffff, 0x303034, 0.55));
const sun = new THREE.DirectionalLight(0xfff4e6, 1.2); sun.position.set(30, 12, 8); sun.target.position.set(15, 0, 3); sun.castShadow = true;
Object.assign(sun.shadow.camera, { left: -14, right: 14, top: 8, bottom: -8, near: 1, far: 60 }); sun.shadow.mapSize.set(2048, 2048); scene.add(sun, sun.target);
// labels on the floor (café, stairs)
function floorLabel(txt, x, z, w = 3, col = '#c9b79c') { const t = canvasTex(512, 128, (c, W, Hh) => { c.font = '700 54px Helvetica, Arial'; c.fillStyle = col; c.textAlign = 'center'; c.fillText(txt, W / 2, 80); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.005, z); building.add(m); }
floorLabel('CAFÉ', 19.3, 8.2); floorLabel('STAIRS ↓ CHANGING', 4.9, 0.65, 3.6, '#777');

// ---------- equipment library ----------
const LIB = {
  treadmill: { name: 'Curved treadmill', price: 4500, w: 1.85, d: 0.84, build: (g) => { for (let i = 0; i < 14; i++) { const t = (i + 0.5) / 14, y = 0.2 + 0.16 * (2 * t - 1) ** 2; B(g, 0.14, 0.04, 0.64, M.pad, -0.925 + t * 1.85, y, 0); } B(g, 1.85, 0.18, 0.08, M.black, 0, 0.09, -0.38); B(g, 1.85, 0.18, 0.08, M.black, 0, 0.09, 0.38); for (const z of [-0.4, 0.4]) B(g, 0.06, 1.15, 0.05, M.black, 0.88, 0.75, z); B(g, 0.12, 0.08, 0.84, M.steel, 0.88, 1.3, 0); B(g, 0.06, 0.2, 0.3, M.screen, 0.9, 1.45, 0); } },
  skierg: { name: 'Concept2 SkiErg', price: 1400, w: 0.6, d: 1.1, build: (g) => { B(g, 0.6, 0.04, 1.1, M.black, 0, 0.02, 0); B(g, 0.12, 2.13, 0.16, M.black, 0, 1.07, -0.4); C(g, 0.13, 0.1, M.steel, 0, 1.85, -0.31, 'z'); B(g, 0.2, 0.15, 0.04, M.screen, 0, 1.6, -0.31); } },
  rower: { name: 'Concept2 RowErg', price: 1200, w: 2.44, d: 0.61, build: (g) => { B(g, 2.2, 0.06, 0.12, M.black, 0.1, 0.32, 0); C(g, 0.28, 0.14, M.black, -0.95, 0.42, 0, 'z'); B(g, 0.3, 0.06, 0.3, M.pad, 0.3, 0.38, 0); B(g, 0.08, 0.32, 0.5, M.black, 1.1, 0.16, 0); B(g, 0.1, 0.42, 0.5, M.black, -0.95, 0.15, 0); B(g, 0.15, 0.1, 0.2, M.screen, -0.7, 0.85, 0); } },
  assault: { name: 'Assault / Echo bike', price: 900, w: 1.3, d: 0.65, build: (g) => { C(g, 0.33, 0.1, M.steel, 0.4, 0.45, 0, 'z', 24); B(g, 1.1, 0.06, 0.55, M.black, 0, 0.03, 0); B(g, 0.07, 0.8, 0.07, M.black, -0.3, 0.45, 0); B(g, 0.3, 0.06, 0.18, M.pad, -0.3, 0.86, 0); for (const z of [-0.22, 0.22]) B(g, 0.05, 1.1, 0.05, M.black, 0.1, 0.65, z); B(g, 0.12, 0.08, 0.15, M.screen, 0.25, 1.1, 0); } },
  strengtherg: { name: 'Concept2 StrengthErg', price: 1895, w: 2.4, d: 0.65, build: (g) => { B(g, 2.1, 0.08, 0.14, M.black, 0.1, 0.35, 0); C(g, 0.3, 0.16, M.black, -0.9, 0.45, 0, 'z'); B(g, 0.45, 0.08, 0.38, M.pad, 0.55, 0.45, 0); B(g, 0.08, 0.6, 0.38, M.pad, 0.8, 0.75, 0); B(g, 0.08, 0.35, 0.55, M.black, 1.05, 0.18, 0); B(g, 0.12, 0.5, 0.55, M.black, -0.9, 0.2, 0); for (const z of [-0.2, 0.2]) B(g, 0.05, 0.05, 0.25, M.chrome, -0.5, 0.75, z); } },
  bikeerg: { name: 'Concept2 BikeErg', price: 1300, w: 1.2, d: 0.6, build: (g) => { C(g, 0.3, 0.14, M.black, 0.35, 0.45, 0, 'z'); B(g, 1.1, 0.06, 0.5, M.black, 0, 0.03, 0); B(g, 0.06, 0.9, 0.06, M.black, -0.35, 0.48, 0); B(g, 0.28, 0.05, 0.16, M.pad, -0.35, 0.95, 0); B(g, 0.06, 0.75, 0.06, M.black, 0.15, 0.75, 0); B(g, 0.08, 0.05, 0.5, M.steel, 0.2, 1.12, 0); } },
  rig: { name: 'BLK BOX wall rig (5 bays, 6 m)', price: 12800, w: 6.0, d: 1.2, build: (g) => rigBuild(g, 5) },
  rack: { name: 'Rack bay + cable column', price: 3400, w: 1.25, d: 1.2, build: (g) => bayBuild(g, 0, 'R') },
  storage: { name: 'Storage bay (DB / KB / balls)', price: 1800, w: 1.25, d: 0.7, build: (g) => bayBuild(g, 0, 'S', 0.7) },
  turf: { name: 'Turf carpet (resizable)', price: 60, perM2: true, w: 7.0, d: 3.6, resizable: true, build: (g, it) => turfBuild(g, it) },
  platform: { name: 'Lifting platform', price: 800, w: 2.4, d: 2.0, build: (g) => { B(g, 2.4, 0.04, 2.0, M.matte, 0, 0.02, 0); B(g, 1.0, 0.045, 2.0, M.wood, 0, 0.023, 0); } },
  wallball: { name: 'Wall-ball target (3.0 / 2.7 m)', price: 130, w: 1.0, d: 0.4, build: (g) => { B(g, 0.08, 3.1, 0.08, M.black, -0.3, 1.55, -0.15); B(g, 0.08, 3.1, 0.08, M.black, 0.3, 1.55, -0.15); for (const y of [2.7, 3.0]) B(g, 0.5, 0.05, 0.05, M.red, 0, y, -0.12); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), M.ball); m.position.set(-0.35 + i * 0.35, 0.17, 0.08); m.castShadow = true; g.add(m); } } },
  sled: { name: 'HYROX sled', price: 710, w: 0.9, d: 0.6, build: (g) => { B(g, 0.9, 0.08, 0.6, M.black, 0, 0.06, 0); B(g, 0.06, 0.9, 0.06, M.steel, 0.35, 0.5, -0.22); B(g, 0.06, 0.9, 0.06, M.steel, 0.35, 0.5, 0.22); B(g, 0.06, 0.06, 0.5, M.steel, 0.35, 0.95, 0); C(g, 0.06, 0.4, M.steel, 0, 0.3, 0); for (let i = 0; i < 3; i++) C(g, 0.225, 0.05, M.plate, 0, 0.13 + i * 0.05, 0, 'y', 24); } },
  bench: { name: 'Adjustable bench', price: 350, w: 1.3, d: 0.45, build: (g) => { B(g, 1.2, 0.08, 0.3, M.pad, 0, 0.45, 0); B(g, 1.1, 0.05, 0.4, M.black, 0, 0.03, 0); B(g, 0.06, 0.4, 0.06, M.black, -0.4, 0.22, 0); B(g, 0.06, 0.4, 0.06, M.black, 0.4, 0.22, 0); } },
  plyo: { name: 'Soft plyo box', price: 200, w: 0.75, d: 0.6, build: (g) => B(g, 0.75, 0.6, 0.6, M.matte, 0, 0.3, 0) },
  dbrack: { name: 'Dumbbell rack', price: 2000, w: 2.0, d: 0.6, build: (g) => { B(g, 2.0, 0.7, 0.5, M.black, 0, 0.35, 0); for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { C(g, 0.07 + i * 0.006, 0.28, M.plate, -0.88 + i * 0.25, 0.78 - r * 0.32, (r ? -0.1 : 0.12), 'z', 12); } } },
  barbells: { name: 'Barbell holder (4 bars)', price: 1600, w: 0.5, d: 0.5, build: (g) => { C(g, 0.22, 0.12, M.black, 0, 0.06, 0); for (let i = 0; i < 4; i++) C(g, 0.016, 2.2, M.chrome, Math.cos(i * 1.57) * 0.1, 1.15, Math.sin(i * 1.57) * 0.1, 'y', 8); } },
  landmine: { name: 'Landmine', price: 150, w: 0.5, d: 2.2, build: (g) => { B(g, 0.4, 0.04, 0.4, M.black, 0, 0.02, -0.9); const bar = C(g, 0.016, 2.2, M.chrome, 0, 0.45, 0.05, 'z', 8); bar.rotation.x = Math.PI / 2 - 0.4; C(g, 0.225, 0.05, M.plate, 0, 0.85, 0.95, 'z', 24); } },
  screen: { name: 'Screen 65"', price: 900, w: 1.5, d: 0.1, build: (g) => { B(g, 1.46, 0.84, 0.05, M.black, 0, 1.8, 0); B(g, 1.4, 0.78, 0.01, M.screen, 0, 1.8, 0.03); } },
  logo: { name: 'Neon HYROBX logo', price: 800, w: 2.4, d: 0.1, build: (g) => { const t = canvasTex(1024, 256, (c, W, Hh) => { c.font = '600 170px Helvetica, Arial'; c.textAlign = 'center'; c.shadowColor = '#fff'; c.shadowBlur = 30; c.fillStyle = '#fff'; c.fillText('HYROBX', W / 2, 185); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); m.position.set(0, 2.7, 0.03); g.add(m); } },
};
function bayBuild(g, x, t, depth = 1.2) {
  const h = 2.4, cz = 0;
  for (const dx of [-0.6, 0.6]) for (const dz of [-depth / 2 + 0.04, depth / 2 - 0.04]) B(g, 0.075, h, 0.075, M.steel, x + dx, h / 2, cz + dz);
  B(g, 1.25, 0.075, 0.075, M.black, x, h, -depth / 2 + 0.04); B(g, 1.25, 0.075, 0.075, M.black, x, h, depth / 2 - 0.04);
  if (t === 'R') { C(g, 0.016, 2.2, M.chrome, x, 1.3, depth / 2 - 0.1, 'x', 8); for (const s of [-1, 1]) for (let k = 0; k < 2; k++) C(g, 0.225 - k * 0.04, 0.05, M.plate, x + s * (0.82 + k * 0.06), 1.3, depth / 2 - 0.1, 'x', 24); B(g, 0.12, 2.0, 0.14, M.black, x - 0.5, 1.0, -depth / 2 + 0.1); B(g, 0.06, 0.6, 0.06, M.steel, x - 0.5, 0.35, -depth / 2 + 0.1); for (let i = 0; i < 4; i++) C(g, 0.225, 0.05, M.plate, x + 0.66, 0.4 + i * 0.47, -0.1, 'x', 24); }
  else { for (const y of [0.15, 0.6, 1.05, 1.5]) B(g, 1.15, 0.04, depth - 0.1, M.black, x, y, 0); for (let i = 0; i < 4; i++) { C(g, 0.06, 0.3, M.plate, x - 0.42 + i * 0.28, 0.3, 0, 'z', 12); const kb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), M.plate); kb.position.set(x - 0.42 + i * 0.28, 0.75, 0); g.add(kb); const mb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), M.ball); mb.position.set(x - 0.42 + i * 0.28, 1.21, 0); g.add(mb); } }
}
function rigBuild(g, n) { const pattern = ['R', 'S', 'R', 'S', 'R']; for (let i = 0; i < n; i++) bayBuild(g, -3 + 0.6 + i * 1.2, pattern[i % 5]); }
function turfBuild(g, it) {
  const tex = turfTex(); tex.repeat.set(it.w / 2, it.d / 2);
  B(g, it.w, 0.025, it.d, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), 0, 0.013, 0);
  const lines = new THREE.MeshBasicMaterial({ color: 0xe9e9e4 });
  B(g, it.w, 0.004, 0.06, lines, 0, 0.027, -it.d / 2 + 0.08); B(g, it.w, 0.004, 0.06, lines, 0, 0.027, it.d / 2 - 0.08);
  if (it.w >= 12.5) for (const s of [-1, 1]) B(g, 0.06, 0.004, it.d - 0.16, lines, s * 6.25, 0.027, 0);
  const n = Math.floor(it.w / 2.5); for (let i = 1; i < n; i++) B(g, 0.05, 0.004, 0.25, lines, -it.w / 2 + i * 2.5, 0.027, -it.d / 2 + 0.2);
}

// ---------- items ----------
const items = []; let uid = 1;
const selBox = new THREE.Box3Helper(new THREE.Box3(), 0x4da3ff); selBox.visible = false; scene.add(selBox);
function makeItem(type, x, z, rot = 0, w, d) {
  const L = LIB[type]; const g = new THREE.Group();
  const it = { id: uid++, type, x, z, rot, w: w ?? L.w, d: d ?? L.d, g };
  L.build(g, it); g.position.set(x, 0, z); g.rotation.y = rot; g.userData.item = it;
  scene.add(g); items.push(it); return it;
}
function rebuild(it) { scene.remove(it.g); const g = new THREE.Group(); LIB[it.type].build(g, it); g.position.set(it.x, 0, it.z); g.rotation.y = it.rot; g.userData.item = it; it.g = g; scene.add(g); }
function removeItem(it) { scene.remove(it.g); items.splice(items.indexOf(it), 1); if (sel === it) select(null); refresh(); }
const R = Math.PI / 2;
const DEFAULT = [
  // FRONT (shop window): big turf carpet for sleds, burpee broad jumps, lunges, carries
  ['turf', 18.35, 2.2, 0, 7.3, 3.9], ['sled', 16.0, 0.9, 0], ['sled', 16.0, 2.0, 0], ['logo', 18.0, 0.02, 0], ['screen', 21.4, 5.5, Math.PI],
  // MIDDLE: strength — BLK BOX rig along the kitchen-side wall, platforms, landmines, benches
  ['rig', 11.0, 5.25, Math.PI], ['platform', 9.2, 3.4, 0], ['platform', 12.8, 3.4, 0], ['landmine', 8.0, 1.6, R], ['barbells', 7.9, 3.9, 0],
  ['bench', 11.0, 1.2, 0], ['plyo', 13.6, 1.0, 0], ['plyo', 12.8, 1.0, 0], ['screen', 11.0, 5.92, Math.PI],
  // BACK side of strength: wall-ball station, then conditioning
  ['wallball', 14.1, 0.25, 0], ['wallball', 7.95, 5.3, Math.PI],
  // BACK: conditioning (engine room)
  ['treadmill', 5.9, 2.0, 0], ['treadmill', 5.9, 3.0, 0], ['skierg', 0.65, 1.9, -R], ['skierg', 0.65, 2.8, -R],
  ['rower', 3.0, 1.75, 0], ['rower', 3.0, 2.55, 0], ['strengtherg', 3.0, 3.4, 0], ['strengtherg', 3.0, 4.25, 0],
  ['assault', 6.1, 4.05, 0], ['assault', 1.0, 4.4, 0], ['screen', 0.34, 3.0, R],
];
function loadLayout(arr) { for (const it of [...items]) scene.remove(it.g); items.length = 0; select(null); for (const a of arr) makeItem(...a); refresh(); }
function serialize() { return items.map((i) => [i.type, +i.x.toFixed(2), +i.z.toFixed(2), +i.rot.toFixed(3), +i.w.toFixed(2), +i.d.toFixed(2)]); }

// ---------- interaction ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
let sel = null, drag = null;
function setMouse(e) { const r = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera); }
function pick(e) { setMouse(e); const hs = ray.intersectObjects(items.map((i) => i.g), true); if (!hs.length) return null; let o = hs[0].object; while (o && !o.userData.item) o = o.parent; return o ? o.userData.item : null; }
renderer.domElement.addEventListener('pointerdown', (e) => {
  const it = pick(e);
  if (it) { e.stopImmediatePropagation(); select(it); controls.enabled = false; ray.ray.intersectPlane(plane, hit); drag = { it, dx: it.x - hit.x, dz: it.z - hit.z }; renderer.domElement.setPointerCapture(e.pointerId); }
  else if (!e.shiftKey) select(null);
}, { capture: true });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (!drag) return; setMouse(e); if (!ray.ray.intersectPlane(plane, hit)) return;
  const snap = $('snap').checked ? 0.05 : 0.001;
  drag.it.x = Math.round((hit.x + drag.dx) / snap) * snap; drag.it.z = Math.round((hit.z + drag.dz) / snap) * snap;
  drag.it.g.position.set(drag.it.x, 0, drag.it.z); updateSel();
});
window.addEventListener('pointerup', () => { if (drag) { drag = null; controls.enabled = true; save(); } });
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return;
  if (!sel) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { removeItem(sel); save(); }
  if (e.key === 'r' || e.key === 'R') rotate(e.shiftKey ? -15 : 15);
  if (e.key === 'd' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); duplicate(); }
  const step = e.shiftKey ? 0.5 : 0.05, mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv) { e.preventDefault(); sel.x += mv[0]; sel.z += mv[1]; sel.g.position.set(sel.x, 0, sel.z); updateSel(); save(); }
});
function rotate(deg) { if (!sel) return; sel.rot += (deg * Math.PI) / 180; sel.g.rotation.y = sel.rot; updateSel(); save(); }
function duplicate() { if (!sel) return; const n = makeItem(sel.type, sel.x + 0.4, sel.z + 0.4, sel.rot, sel.w, sel.d); select(n); refresh(); save(); }
function updateSel() { if (!sel) { selBox.visible = false; return; } selBox.box.setFromObject(sel.g); selBox.visible = true; }

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
function select(it) {
  sel = it; updateSel();
  $('sel').style.display = it ? 'block' : 'none';
  if (!it) return;
  $('sel-name').textContent = LIB[it.type].name;
  $('sel-size').textContent = `${it.w.toFixed(2)} × ${it.d.toFixed(2)} m`;
  $('resize').style.display = LIB[it.type].resizable ? 'flex' : 'none';
  $('rw').value = it.w.toFixed(1); $('rd').value = it.d.toFixed(1);
}
function refresh() {
  const counts = {}; let total = 0;
  for (const it of items) { counts[it.type] = (counts[it.type] || 0) + 1; total += LIB[it.type].perM2 ? LIB[it.type].price * it.w * it.d : LIB[it.type].price; }
  $('list').innerHTML = Object.entries(counts).map(([t, n]) => `<tr><td>${LIB[t].name}</td><td class="r">${n}</td></tr>`).join('');
  $('total').textContent = '€' + Math.round(total).toLocaleString('en');
}
const pal = $('palette');
for (const [k, L] of Object.entries(LIB)) { const b = document.createElement('button'); b.textContent = '+ ' + L.name; b.onclick = () => { const t = controls.target; const it = makeItem(k, +t.x.toFixed(2), Math.min(5, Math.max(0.8, +t.z.toFixed(2))), 0); select(it); refresh(); save(); }; pal.appendChild(b); }
$('b-rotl').onclick = () => rotate(-90); $('b-rotr').onclick = () => rotate(90); $('b-rot15').onclick = () => rotate(15);
$('b-dup').onclick = duplicate; $('b-del').onclick = () => { if (sel) { removeItem(sel); save(); } };
$('b-apply').onclick = () => { if (!sel) return; sel.w = Math.max(0.5, +$('rw').value); sel.d = Math.max(0.5, +$('rd').value); rebuild(sel); select(sel); refresh(); save(); };
$('b-reset').onclick = () => { if (confirm('Reset to the starting layout?')) { loadLayout(DEFAULT); save(); } };
$('b-export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(serialize())], { type: 'application/json' })); a.download = 'hyrobx-layout.json'; a.click(); };
$('b-import').onclick = () => $('file').click();
$('file').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; loadLayout(JSON.parse(await f.text())); save(); };
$('b-shot').onclick = () => { renderer.render(scene, camera); const a = document.createElement('a'); a.href = renderer.domElement.toDataURL('image/png'); a.download = 'hyrobx-view.png'; a.click(); };
$('toggle').onclick = () => document.body.classList.toggle('collapsed');
$('ceil').onchange = (e) => { ceil.visible = e.target.checked; for (const s of strips) s.visible = e.target.checked; };
const VIEWS = {
  top: [[11.1, 24, 3.2], [11.1, 0, 3.0]], iso: [[20, 13, 15], [11, 0.3, 2.6]],
  window: [[26.5, 1.7, 3.8], [12, 1.2, 2.6]], strength: [[15.2, 1.65, 1.2], [9, 1.2, 5]],
  back: [[8.6, 1.65, 3.0], [1.5, 1.0, 3.0]], front: [[9.5, 1.65, 2.5], [21, 1.0, 2.4]],
};
function cutaway(on) {
  const h = on ? 1.1 : H;
  for (const m of wallMeshes) { m.scale.y = h / H; m.position.y = h / 2; }
  brickWall.scale.y = on ? 3.2 / H : 1; brickWall.position.y = (on ? 3.2 : H) / 2;
  for (const s of strips) s.visible = !on && $('ceil').checked; ceil.visible = !on && $('ceil').checked;
}
function view(k) { const [p, t] = VIEWS[k]; camera.position.set(...p); controls.target.set(...t); cutaway(k === 'top' || k === 'iso'); controls.update(); }
document.querySelectorAll('[data-view]').forEach((b) => (b.onclick = () => view(b.dataset.view)));
window.__view = view; window.__select = select;

function save() { try { localStorage.setItem('hyrobx-layout-v1', JSON.stringify(serialize())); } catch (e) {} }
let stored = null; try { stored = JSON.parse(localStorage.getItem('hyrobx-layout-v1')); } catch (e) {}
loadLayout(stored && stored.length ? stored : DEFAULT);
view('iso');
window.addEventListener('resize', () => { camera.aspect = app.clientWidth / app.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(app.clientWidth, app.clientHeight); });
renderer.setAnimationLoop(() => { controls.update(); renderer.render(scene, camera); });
