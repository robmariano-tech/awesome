import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/* HYROBX × Blue and The Bear — Friedrichstraße 122–123 — two-floor 3D app.
   Units: metres. x = along the building (back → street), z = across (exposed brick wall = 0).
   Plan source: 1:100 floor plans BA GE02 + measured survey (Aufmaß 2008/09). Heights: EG ~3.9 m (est.), KG ~2.8 m (measured on site). */
const CONTACT = { name: 'Rob Mariano', role: 'Founder, HYROBX', phone: '' }; // add phone, e.g. '+49 151 …'
const FLOORS = { eg: { name: 'Ground floor · HYROBX', H: 3.9 }, kg: { name: 'Basement · Mat Pilates, Yoga & Stretch', H: 2.8 } };

// ---------- renderer / scene ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.6));
renderer.setSize(app.clientWidth, app.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.1;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
app.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.3;
const camera = new THREE.PerspectiveCamera(60, app.clientWidth / app.clientHeight, 0.05, 200);
const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true; controls.maxPolarAngle = Math.PI * 0.495;

// ---------- textures ----------
function canvasTex(w, h, draw, rep = [1, 1]) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...rep); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
const rnd = (a, b) => a + Math.random() * (b - a);
const speckle = (base) => canvasTex(512, 512, (x, w, h) => { x.fillStyle = base; x.fillRect(0, 0, w, h); for (let i = 0; i < 26000; i++) { const v = Math.random(); x.fillStyle = v < 0.5 ? 'rgba(30,31,34,.75)' : v < 0.85 ? 'rgba(150,152,156,.7)' : 'rgba(225,225,228,.7)'; x.fillRect(rnd(0, w), rnd(0, h), rnd(1, 2.5), rnd(1, 2.5)); } }, [10, 4]);
const TX = {
  speckleGrey: speckle('#5d5f63'), speckleDark: speckle('#2e3033'), speckleLight: speckle('#9a9690'),
  brick: canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#5a4a40'; x.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let c = -1; c < 7; c++) { const k = rnd(0.75, 1.1); x.fillStyle = `rgb(${138 * k | 0},${82 * k | 0},${60 * k | 0})`; x.fillRect(c * 96 + (r % 2) * 48 + 3, r * 32 + 3, 90, 26); } }, [12, 2]),
  whiteBrick: canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#cfccc4'; x.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let c = -1; c < 7; c++) { const k = rnd(0.95, 1.03); x.fillStyle = `rgb(${236 * k | 0},${234 * k | 0},${228 * k | 0})`; x.fillRect(c * 96 + (r % 2) * 48 + 2, r * 32 + 2, 92, 28); } }, [4, 1]),
  concrete: canvasTex(512, 512, (x, w, h) => { x.fillStyle = '#8a8884'; x.fillRect(0, 0, w, h); for (let i = 0; i < 20000; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? 0 : 255},${Math.random() < 0.5 ? 0 : 255},${Math.random() < 0.5 ? 0 : 255},.03)`; x.fillRect(rnd(0, w), rnd(0, h), 2, 2); } for (let i = 0; i < 25; i++) { x.fillStyle = `rgba(0,0,0,${rnd(0.02, 0.06)})`; x.beginPath(); x.arc(rnd(0, w), rnd(0, h), rnd(20, 90), 0, 7); x.fill(); } }, [3, 1]),
  oak: canvasTex(256, 256, (x, w, h) => { for (let i = 0; i < 4; i++) { const k = rnd(0.85, 1.1); x.fillStyle = `rgb(${150 * k | 0},${104 * k | 0},${66 * k | 0})`; x.fillRect(i * 64, 0, 62, h); for (let j = 0; j < 30; j++) { x.strokeStyle = `rgba(60,35,15,${rnd(0.05, 0.15)})`; const xx = i * 64 + rnd(0, 62); x.beginPath(); x.moveTo(xx, 0); x.lineTo(xx + rnd(-3, 3), h); x.stroke(); } } }, [6, 3]),
};
const turfTex = () => canvasTex(256, 256, (x, w, h) => { x.fillStyle = '#1d2a22'; x.fillRect(0, 0, w, h); for (let i = 0; i < 9000; i++) { x.fillStyle = `rgba(${40 + rnd(0, 30) | 0},${70 + rnd(0, 40) | 0},${50 + rnd(0, 20) | 0},.6)`; x.fillRect(rnd(0, w), rnd(0, h), 1.5, 3); } });

// ---------- materials ----------
const M = {
  wall: new THREE.MeshStandardMaterial({ color: 0xf2f1ee, roughness: 0.9 }),
  feature: new THREE.MeshStandardMaterial({ map: TX.brick, roughness: 0.95 }),
  ceil: new THREE.MeshStandardMaterial({ color: 0x141418, roughness: 0.9, side: THREE.DoubleSide }),
  floor: new THREE.MeshStandardMaterial({ map: TX.speckleGrey, roughness: 0.6, metalness: 0.05 }),
  cafe: new THREE.MeshStandardMaterial({ map: TX.oak, roughness: 0.45 }),
  kgFloor: new THREE.MeshStandardMaterial({ map: TX.oak, roughness: 0.5 }),
  kgWall: new THREE.MeshStandardMaterial({ map: TX.whiteBrick, roughness: 0.9 }),
  kgCeil: new THREE.MeshStandardMaterial({ color: 0xe9e6df, roughness: 0.95, side: THREE.DoubleSide }),
  tile: new THREE.MeshStandardMaterial({ color: 0xbab6ae, roughness: 0.35 }),
  black: new THREE.MeshStandardMaterial({ color: 0x18181b, roughness: 0.5, metalness: 0.3 }),
  matte: new THREE.MeshStandardMaterial({ color: 0x232326, roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: 0x8e9196, roughness: 0.35, metalness: 0.9 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xd8d8d8, roughness: 0.2, metalness: 1 }),
  plate: new THREE.MeshStandardMaterial({ color: 0x101012, roughness: 0.7 }),
  pad: new THREE.MeshStandardMaterial({ color: 0x2a2a2d, roughness: 0.7 }),
  wood: new THREE.MeshStandardMaterial({ map: TX.oak, roughness: 0.55 }),
  glass: new THREE.MeshStandardMaterial({ color: 0xbfd8ea, transparent: true, opacity: 0.22, roughness: 0.02, metalness: 0.1 }),
  led: new THREE.MeshBasicMaterial({ color: 0xf4f6ff }),
  screen: new THREE.MeshBasicMaterial({ color: 0x1e2a4a }),
  ball: new THREE.MeshStandardMaterial({ color: 0x1a1a1c, roughness: 0.9 }),
  red: new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.6 }),
  mat: new THREE.MeshStandardMaterial({ color: 0x3f4a44, roughness: 0.9 }),
  mat2: new THREE.MeshStandardMaterial({ color: 0x8c7b6b, roughness: 0.9 }),
  leaf: new THREE.MeshStandardMaterial({ color: 0x2f5d2a, roughness: 0.8 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0x9aa0a6, roughness: 0.03, metalness: 1 }),
  locker: new THREE.MeshStandardMaterial({ color: 0x2b2c30, roughness: 0.6 }),
  fabric: new THREE.MeshStandardMaterial({ color: 0x55504a, roughness: 0.95 }),
  outside: new THREE.MeshBasicMaterial({ color: 0x9fb8cc }),
};
function B(g, w, h, d, mat, x, y, z, shadow = true) { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = shadow; m.receiveShadow = true; g.add(m); return m; }
function C(g, r, h, mat, x, y, z, axis = 'y', seg = 20) { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(x, y, z); if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2; m.castShadow = true; g.add(m); return m; }
function floorText(g, txt, x, z, w = 3, col = '#8f8a80') { const t = canvasTex(512, 128, (c, W) => { c.font = '700 52px Helvetica, Arial'; c.fillStyle = col; c.textAlign = 'center'; c.fillText(txt, W / 2, 80); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(w, w / 4), new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.position.set(x, 0.006, z); g.add(m); return m; }

// ---------- floor building ----------
const F = {};
function makeFloor(key) {
  const g = new THREE.Group(); scene.add(g);
  F[key] = { g, walls: [], coll: [], ceil: [], strips: [], lights: [], items: new THREE.Group(), opt: new THREE.Group() };
  g.add(F[key].items, F[key].opt); return F[key];
}
function slab(f, x0, x1, z0, z1, mat, y = 0) { const m = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, z1 - z0), mat); m.rotation.x = -Math.PI / 2; m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2); m.receiveShadow = true; f.g.add(m); }
function wall(f, x0, x1, z0, z1, mat, H, collide = true, parent) { const m = B(parent || f.g, x1 - x0, H, z1 - z0, mat, (x0 + x1) / 2, H / 2, (z0 + z1) / 2, false); m.castShadow = true; f.walls.push(m); if (collide) f.coll.push([x0, x1, z0, z1]); return m; }
function light(f, x, z, H, int = 8, dist = 9) { const l = new THREE.PointLight(0xf4f2ff, int, dist, 1.4); l.position.set(x, H - 0.35, z); f.g.add(l); f.lights.push(l); }

// ===== GROUND FLOOR (EG) =====
{
  const f = makeFloor('eg'), H = FLOORS.eg.H;
  slab(f, 0.29, 22.12, 0, 5.9, M.floor); slab(f, 9.6, 13.5, 5.9, 6.6, M.floor); slab(f, 16.47, 22.12, 6.2, 10.06, M.cafe, 0.001); slab(f, 9.6, 13.82, 6.75, 10.06, M.tile, 0.001);
  slab(f, 2.76, 6.99, 0, 1.3, new THREE.MeshBasicMaterial({ color: 0x050506 }), 0.002);
  const WALLS = [[-0.41, 0.29, 0, 5.6], [22.12, 22.6, 0, 2.24], [22.12, 22.6, 5.29, 6.6], [22.12, 22.6, 9.5, 10.45], [20.7, 22.12, 5.6, 6.5],
    [14.24, 14.82, 4.65, 6.53], [14.82, 17.35, 5.53, 6.18], [16.0, 16.5, 6.1, 6.5], [6.99, 7.58, 0, 0.77], [6.99, 7.58, 4.88, 6.0],
    [0.29, 1.35, 5.12, 6.0], [2.5, 4.4, 5.12, 6.0], [5.95, 6.99, 5.12, 6.0], [7.58, 9.6, 5.9, 6.9], [9.0, 9.6, 6.9, 10.4], [9.0, 22.6, 10.06, 10.45],
    [13.82, 16.47, 7.53, 10.06], [9.6, 12.6, 6.6, 6.75], [13.5, 13.82, 6.6, 6.75]];
  for (const w of WALLS) wall(f, ...w, M.wall, H);
  f.feature = wall(f, -0.41, 22.6, -0.3, 0, M.feature, H);
  // shop window, entrance, courtyard doors, glass partition, stair rail
  B(f.g, 0.05, H - 0.3, 3.05, M.glass, 22.3, (H - 0.3) / 2 + 0.3, 3.765, false); B(f.g, 0.48, 0.3, 3.05, M.matte, 22.36, 0.15, 3.765); f.coll.push([22.12, 22.6, 2.24, 5.29]);
  B(f.g, 0.05, 2.6, 2.9, M.glass, 22.3, 1.3, 8.05, false); B(f.g, 0.48, H - 2.6, 2.9, M.wall, 22.36, 2.6 + (H - 2.6) / 2, 8.05);
  for (const [x0, x1] of [[1.35, 2.5], [4.4, 5.95]]) { B(f.g, x1 - x0, 2.7, 0.05, M.glass, (x0 + x1) / 2, 1.35, 5.5, false); B(f.g, x1 - x0, H - 2.7, 0.88, M.wall, (x0 + x1) / 2, 2.7 + (H - 2.7) / 2, 5.56); f.coll.push([x0, x1, 5.3, 5.7]); }
  B(f.g, 1.25, 2.6, 0.04, M.glass, 17.98, 1.3, 6.3, false); B(f.g, 1.1, 2.6, 0.04, M.glass, 20.15, 1.3, 6.3, false); f.coll.push([17.35, 18.6, 6.25, 6.35], [19.6, 20.7, 6.25, 6.35]);
  B(f.g, 3.64, 1.0, 0.04, M.glass, 4.58, 0.5, 1.3, false); B(f.g, 0.04, 1.0, 1.3, M.glass, 6.4, 0.5, 0.65, false); f.coll.push([2.76, 6.5, 1.26, 1.34], [6.36, 6.5, 0, 1.3]);
  // outside (street) backdrop seen through the window
  f.sky = new THREE.Mesh(new THREE.PlaneGeometry(40, 20), M.outside); f.sky.position.set(30, 5, 4); f.sky.rotation.y = -Math.PI / 2; f.g.add(f.sky);
  // ceiling + LED strips
  const c = new THREE.Mesh(new THREE.PlaneGeometry(23.4, 10.8), M.ceil); c.rotation.x = Math.PI / 2; c.position.set(11.1, H, 5.1); f.g.add(c); f.ceil.push(c);
  for (const z of [1.3, 3.0, 4.7]) { const s = new THREE.Mesh(new THREE.BoxGeometry(21.2, 0.03, 0.05), M.led); s.position.set(11.2, H - 0.02, z); f.g.add(s); f.strips.push(s); }
  for (const [x, z] of [[3.5, 3], [11, 2], [11, 4.6], [18, 2], [18, 4.6], [19.5, 8]]) light(f, x, z, H);
  floorText(f.g, 'CAFÉ', 19.4, 8.3); floorText(f.g, 'STAIRS ↓', 4.9, 0.65, 2.4, '#666');
  f.zones = [
    { name: 'Café & reception', x: [16.5, 22.1], z: [6.3, 10] }, { name: 'Turf zone', x: [14.8, 22.1], z: [0, 5.5] },
    { name: 'Strength', x: [7.6, 14.8], z: [0, 6.6] }, { name: 'Engine room', x: [0.3, 7.0], z: [0, 5.1] },
  ];
}
// ===== BASEMENT (KG) =====
{
  const f = makeFloor('kg'), H = FLOORS.kg.H;
  slab(f, -2.47, 7.0, 0, 5.5, M.tile); slab(f, 7.0, 22.2, 0, 5.9, M.kgFloor); slab(f, 9.6, 22.2, 5.8, 12.71, M.kgFloor);
  slab(f, 9.84, 14.4, 3.88, 9.53, M.tile, 0.001); slab(f, 0, 7.0, 0, 4.7, M.tile, 0.001);
  const W = [[-2.7, 14.95, -0.9, 0], [14.32, 23.0, -0.55, 0.35], [22.18, 23.0, 0.35, 2.06], [22.56, 23.0, 2.06, 4.94], [22.18, 23.0, 4.94, 6.65], [22.56, 23.0, 6.65, 8.94], [22.18, 23.0, 8.94, 13.3],
    [15.95, 23.0, 12.71, 13.3], [15.95, 16.54, 5.8, 12.71], [13.25, 17.0, 5.23, 5.8], [21.3, 22.18, 5.29, 5.8], [14.32, 14.95, 0, 1.24], [14.4, 14.95, 3.48, 5.23],
    [10.2, 14.4, 3.48, 3.88], [10.2, 10.78, 3.88, 5.18], [12.07, 12.22, 3.88, 5.18], [12.9, 13.0, 3.88, 5.18], [9.84, 12.13, 5.18, 5.8], [13.07, 13.25, 5.18, 5.8],
    [9.6, 9.84, 5.3, 5.9], [9.6, 9.84, 6.9, 9.88], [11.66, 11.84, 6.94, 9.53], [13.84, 14.13, 7.06, 9.88], [13.13, 15.95, 7.06, 7.24], [9.6, 15.95, 9.53, 9.88], [7.0, 9.84, 5.3, 5.9], [7.0, 7.71, 0, 1.2],
    [-2.1, 1.5, 4.7, 5.5], [1.5, 2.6, 5.1, 5.5], [2.6, 7.0, 4.7, 5.5], [-0.4, 0, 0, 3.85], [-2.47, -0.4, 3.6, 3.85], [-2.47, -2.06, 3.85, 5.5],
    [0, 2.65, 1.2, 1.35], [1.35, 1.5, 1.35, 3.6], [0, 1.35, 3.6, 3.75], [3.25, 3.35, 1.35, 2.2], [3.25, 3.35, 3.0, 3.8],
    [9.6, 15.95, 9.88, 12.1], [14.13, 15.78, 7.41, 9.53], [-2.47, -0.4, -0.2, 3.6], [2.6, 2.75, 0, 1.2], [2.76, 6.4, 1.19, 1.3]];
  for (const w of W) wall(f, ...w, M.kgWall, H);
  for (const w of [[17.0, 18.37, 5.23, 5.8], [20.13, 21.3, 5.29, 5.8]]) wall(f, ...w, M.kgWall, H, true, f.opt);
  // stair up (16 steps) + high windows (light wells)
  for (let i = 0; i < 16; i++) { const xr = 6.4 - i * 0.2275; B(f.g, 0.2275, 0.18 * (i + 1), 1.15, M.tile, xr - 0.114, 0.09 * (i + 1), 0.6); }
  f.coll.push([2.76, 6.35, 0, 1.2]);
  for (const [z0, z1] of [[2.06, 4.94], [6.65, 8.94]]) B(f.g, 0.04, 0.62, z1 - z0 - 0.1, new THREE.MeshBasicMaterial({ color: 0xcfe2ef }), 22.53, H - 0.4, (z0 + z1) / 2, false);
  const c = new THREE.Mesh(new THREE.PlaneGeometry(26, 13.6), M.kgCeil); c.rotation.x = Math.PI / 2; c.position.set(10.3, H, 6.4); f.g.add(c); f.ceil.push(c);
  for (const [x, z] of [[18.5, 2.8], [19.3, 7.6], [19.3, 11], [10.5, 1.8], [4, 2.4], [11.8, 7.6]]) light(f, x, z, H, 6, 7);
  floorText(f.g, 'WOMEN · CHANGING', 4.2, 4.1, 3.2); floorText(f.g, 'MEN · CHANGING', 12.2, 8.6, 3.0); floorText(f.g, 'STAIRS ↑', 4.6, 0.6, 2.2, '#666');
  f.zones = [
    { name: 'Mat Pilates & Yoga studio', x: [14.95, 22.2], z: [0.35, 5.3] }, { name: 'Stretch & Recovery', x: [16.54, 22.2], z: [5.8, 12.71] },
    { name: 'Lockers & lounge', x: [7.0, 14.4], z: [0, 3.5] }, { name: 'Changing', x: [0, 7], z: [0, 4.7] },
  ];
}

// ---------- sun + ambient ----------
const hemi = new THREE.HemisphereLight(0xffffff, 0x303034, 0.5); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff4e6, 1.4); sun.castShadow = true; sun.target.position.set(13, 0, 3);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 10, bottom: -10, near: 1, far: 80 }); sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; scene.add(sun, sun.target);
function setTime(t) { // 0 = 07:00 morning, 0.6 = 18:30 sunset, 1 = 22:00 night
  const night = THREE.MathUtils.smoothstep(t, 0.62, 0.82), dusk = Math.max(0, 1 - Math.abs(t - 0.58) / 0.18);
  const ang = THREE.MathUtils.lerp(0.25, Math.PI - 0.05, Math.min(t / 0.7, 1));
  sun.position.set(13 + Math.cos(ang) * 30, Math.max(1.2, Math.sin(ang) * 16), 3 + Math.sin(ang) * 6);
  sun.color.setRGB(1, THREE.MathUtils.lerp(0.95, 0.55, dusk), THREE.MathUtils.lerp(0.88, 0.3, dusk));
  sun.intensity = 1.6 * (1 - night) * (0.6 + 0.4 * (1 - dusk));
  hemi.intensity = 0.55 * (1 - night) + 0.12;
  const sky = new THREE.Color().setRGB(0.62, 0.75, 0.85).lerp(new THREE.Color(0xe9905a), dusk).lerp(new THREE.Color(0x0d1424), night);
  M.outside.color.copy(sky); scene.background = sky.clone().multiplyScalar(0.35);
  const lamp = 6 + 8 * night;
  for (const k in F) for (const l of F[k].lights) { l.intensity = (k === 'kg' ? lamp * 0.85 : lamp); l.color.setHSL(0.09, night * 0.35, 0.92); }
  M.led.color.setRGB(0.95 + 0.05 * night, 0.96 - 0.05 * night, 1 - 0.15 * night);
  $('tod-label').textContent = ['Morning', 'Midday', 'Afternoon', 'Sunset', 'Evening', 'Night'][Math.min(5, Math.floor(t * 6))];
}

// ---------- styles ----------
const STYLES = {
  performance: { label: 'Dark performance', ceil: 0x141418, wall: 0xf2f1ee, floor: TX.speckleGrey, feature: TX.brick, kgWall: 0xffffff, rig: 0x8e9196 },
  industrial: { label: 'Raw industrial', ceil: 0x55555a, wall: 0x9b9893, floor: TX.speckleDark, feature: TX.concrete, kgWall: 0xd6d2ca, rig: 0x2b2b2e },
  light: { label: 'Light Scandi', ceil: 0xf3f1ec, wall: 0xfaf8f4, floor: TX.speckleLight, feature: TX.whiteBrick, kgWall: 0xfffdf8, rig: 0xd8d6d2 },
};
let style = 'performance';
function setStyle(k) { style = k; const s = STYLES[k]; M.ceil.color.setHex(s.ceil); M.wall.color.setHex(s.wall); M.floor.map = s.floor; M.floor.needsUpdate = true; M.feature.map = s.feature; M.feature.needsUpdate = true; M.kgWall.color.setHex(s.kgWall); M.steel.color.setHex(s.rig); document.querySelectorAll('[data-style]').forEach((b) => b.classList.toggle('on', b.dataset.style === k)); }

// ---------- equipment library ----------
const LIB = {
  treadmill: { name: 'Curved treadmill', price: 4500, w: 1.85, d: 0.84, build: (g) => { for (let i = 0; i < 14; i++) { const t = (i + 0.5) / 14, y = 0.2 + 0.16 * (2 * t - 1) ** 2; B(g, 0.14, 0.04, 0.64, M.pad, -0.925 + t * 1.85, y, 0); } B(g, 1.85, 0.18, 0.08, M.black, 0, 0.09, -0.38); B(g, 1.85, 0.18, 0.08, M.black, 0, 0.09, 0.38); for (const z of [-0.4, 0.4]) B(g, 0.06, 1.15, 0.05, M.black, 0.88, 0.75, z); B(g, 0.12, 0.08, 0.84, M.steel, 0.88, 1.3, 0); B(g, 0.06, 0.2, 0.3, M.screen, 0.9, 1.45, 0); } },
  skierg: { name: 'Concept2 SkiErg', price: 1400, w: 0.6, d: 1.1, build: (g) => { B(g, 0.6, 0.04, 1.1, M.black, 0, 0.02, 0); B(g, 0.12, 2.13, 0.16, M.black, 0, 1.07, -0.4); C(g, 0.13, 0.1, M.steel, 0, 1.85, -0.31, 'z'); B(g, 0.2, 0.15, 0.04, M.screen, 0, 1.6, -0.31); } },
  rower: { name: 'Concept2 RowErg', price: 1200, w: 2.44, d: 0.61, build: (g) => { B(g, 2.2, 0.06, 0.12, M.black, 0.1, 0.32, 0); C(g, 0.28, 0.14, M.black, -0.95, 0.42, 0, 'z'); B(g, 0.3, 0.06, 0.3, M.pad, 0.3, 0.38, 0); B(g, 0.08, 0.32, 0.5, M.black, 1.1, 0.16, 0); B(g, 0.1, 0.42, 0.5, M.black, -0.95, 0.15, 0); B(g, 0.15, 0.1, 0.2, M.screen, -0.7, 0.85, 0); } },
  assault: { name: 'Assault / Echo bike', price: 900, w: 1.3, d: 0.65, build: (g) => { C(g, 0.33, 0.1, M.steel, 0.4, 0.45, 0, 'z', 24); B(g, 1.1, 0.06, 0.55, M.black, 0, 0.03, 0); B(g, 0.07, 0.8, 0.07, M.black, -0.3, 0.45, 0); B(g, 0.3, 0.06, 0.18, M.pad, -0.3, 0.86, 0); for (const z of [-0.22, 0.22]) B(g, 0.05, 1.1, 0.05, M.black, 0.1, 0.65, z); B(g, 0.12, 0.08, 0.15, M.screen, 0.25, 1.1, 0); } },
  strengtherg: { name: 'Concept2 StrengthErg', price: 1895, w: 2.4, d: 0.65, build: (g) => { B(g, 2.1, 0.08, 0.14, M.black, 0.1, 0.35, 0); C(g, 0.3, 0.16, M.black, -0.9, 0.45, 0, 'z'); B(g, 0.45, 0.08, 0.38, M.pad, 0.55, 0.45, 0); B(g, 0.08, 0.6, 0.38, M.pad, 0.8, 0.75, 0); B(g, 0.08, 0.35, 0.55, M.black, 1.05, 0.18, 0); B(g, 0.12, 0.5, 0.55, M.black, -0.9, 0.2, 0); } },
  bikeerg: { name: 'Concept2 BikeErg', price: 1300, w: 1.2, d: 0.6, build: (g) => { C(g, 0.3, 0.14, M.black, 0.35, 0.45, 0, 'z'); B(g, 1.1, 0.06, 0.5, M.black, 0, 0.03, 0); B(g, 0.06, 0.9, 0.06, M.black, -0.35, 0.48, 0); B(g, 0.28, 0.05, 0.16, M.pad, -0.35, 0.95, 0); B(g, 0.06, 0.75, 0.06, M.black, 0.15, 0.75, 0); } },
  rig: { name: 'BLK BOX wall rig (5 bays, 6 m)', price: 12800, w: 6.0, d: 1.2, build: (g) => { ['R', 'S', 'R', 'S', 'R'].forEach((t, i) => bay(g, -2.4 + i * 1.2, t)); } },
  rack: { name: 'Rack bay + cable column', price: 3400, w: 1.25, d: 1.2, build: (g) => bay(g, 0, 'R') },
  storage: { name: 'Storage bay (DB / KB / balls)', price: 1800, w: 1.25, d: 0.7, build: (g) => bay(g, 0, 'S', 0.7) },
  turf: { name: 'Turf carpet (resizable)', price: 60, perM2: true, w: 7.0, d: 3.6, resizable: true, build: (g, it) => turfB(g, it) },
  platform: { name: 'Lifting platform', price: 800, w: 2.4, d: 2.0, build: (g) => { B(g, 2.4, 0.04, 2.0, M.matte, 0, 0.02, 0); B(g, 1.0, 0.045, 2.0, M.wood, 0, 0.023, 0); } },
  wallball: { name: 'Wall-ball target 2.7/3.0 m', price: 130, w: 1.0, d: 0.4, build: (g) => { for (const x of [-0.3, 0.3]) B(g, 0.08, 3.1, 0.08, M.black, x, 1.55, -0.15); for (const y of [2.7, 3.0]) B(g, 0.5, 0.05, 0.05, M.red, 0, y, -0.12); for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.17, 18, 12), M.ball); m.position.set(-0.35 + i * 0.35, 0.17, 0.08); m.castShadow = true; g.add(m); } } },
  sled: { name: 'HYROX sled', price: 710, w: 0.9, d: 0.6, build: (g) => { B(g, 0.9, 0.08, 0.6, M.black, 0, 0.06, 0); for (const z of [-0.22, 0.22]) B(g, 0.06, 0.9, 0.06, M.steel, 0.35, 0.5, z); B(g, 0.06, 0.06, 0.5, M.steel, 0.35, 0.95, 0); for (let i = 0; i < 3; i++) C(g, 0.225, 0.05, M.plate, 0, 0.13 + i * 0.05, 0, 'y', 24); } },
  bench: { name: 'Adjustable bench', price: 350, w: 1.3, d: 0.45, build: (g) => { B(g, 1.2, 0.08, 0.3, M.pad, 0, 0.45, 0); B(g, 1.1, 0.05, 0.4, M.black, 0, 0.03, 0); for (const x of [-0.4, 0.4]) B(g, 0.06, 0.4, 0.06, M.black, x, 0.22, 0); } },
  plyo: { name: 'Soft plyo box', price: 200, w: 0.75, d: 0.6, build: (g) => B(g, 0.75, 0.6, 0.6, M.matte, 0, 0.3, 0) },
  barbells: { name: 'Barbell holder (4 bars)', price: 1600, w: 0.5, d: 0.5, build: (g) => { C(g, 0.22, 0.12, M.black, 0, 0.06, 0); for (let i = 0; i < 4; i++) C(g, 0.016, 2.2, M.chrome, Math.cos(i * 1.57) * 0.1, 1.15, Math.sin(i * 1.57) * 0.1, 'y', 8); } },
  landmine: { name: 'Landmine', price: 150, w: 0.5, d: 2.2, build: (g) => { B(g, 0.4, 0.04, 0.4, M.black, 0, 0.02, -0.9); const b = C(g, 0.016, 2.2, M.chrome, 0, 0.45, 0.05, 'z', 8); b.rotation.x = Math.PI / 2 - 0.4; C(g, 0.225, 0.05, M.plate, 0, 0.85, 0.95, 'z', 24); } },
  screen: { name: 'Screen 65"', price: 900, w: 1.5, d: 0.1, build: (g) => { B(g, 1.46, 0.84, 0.05, M.black, 0, 1.8, 0); B(g, 1.4, 0.78, 0.01, M.screen, 0, 1.8, 0.03); } },
  logo: { name: 'Neon HYROBX logo', price: 800, w: 2.4, d: 0.1, build: (g) => { const t = canvasTex(1024, 256, (c, W) => { c.font = '600 170px Helvetica, Arial'; c.textAlign = 'center'; c.shadowColor = '#fff'; c.shadowBlur = 30; c.fillStyle = '#fff'; c.fillText('HYROBX', W / 2, 185); }); const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 0.6), new THREE.MeshBasicMaterial({ map: t, transparent: true, toneMapped: false })); m.position.set(0, 2.7, 0.03); g.add(m); } },
  // basement: mat Pilates, yoga, stretch, changing
  yogamat: { name: 'Pilates / yoga mat', price: 60, w: 1.83, d: 0.61, build: (g) => { B(g, 1.83, 0.012, 0.61, M.mat, 0, 0.006, 0); C(g, 0.09, 0.61, M.mat2, -0.85, 0.09, 0, 'z', 14); } },
  stage: { name: 'Instructor platform', price: 600, w: 2.4, d: 1.2, build: (g) => { B(g, 2.4, 0.15, 1.2, M.wood, 0, 0.075, 0); B(g, 1.83, 0.012, 0.61, M.mat, 0, 0.16, 0); } },
  mirror: { name: 'Mirror wall 3 m', price: 900, w: 3.0, d: 0.06, build: (g) => { B(g, 3.0, 2.0, 0.03, M.mirror, 0, 1.15, 0); } },
  props: { name: 'Props shelf (blocks, bands, rings)', price: 700, w: 1.6, d: 0.4, build: (g) => { for (const y of [0.05, 0.6, 1.15]) B(g, 1.6, 0.04, 0.4, M.wood, 0, y, 0); for (let i = 0; i < 6; i++) { B(g, 0.22, 0.12, 0.15, M.mat2, -0.6 + i * 0.24, 0.13, 0); C(g, 0.14, 0.03, M.black, -0.6 + i * 0.24, 0.75, 0, 'z', 18); } } },
  roller: { name: 'Foam roller rack', price: 350, w: 0.9, d: 0.4, build: (g) => { B(g, 0.9, 1.2, 0.04, M.wood, 0, 0.6, -0.18); for (let r = 0; r < 3; r++) for (let i = 0; i < 4; i++) C(g, 0.075, 0.35, M.mat, -0.33 + i * 0.22, 0.25 + r * 0.35, 0, 'z', 14); } },
  plinth: { name: 'Stretch / treatment bench', price: 900, w: 1.95, d: 0.7, build: (g) => { B(g, 1.95, 0.12, 0.7, M.fabric, 0, 0.65, 0); for (const x of [-0.8, 0.8]) B(g, 0.08, 0.6, 0.6, M.black, x, 0.3, 0); } },
  wallbars: { name: 'Wall bars (stall bars)', price: 450, w: 0.9, d: 0.15, build: (g) => { for (const x of [-0.42, 0.42]) B(g, 0.06, 2.45, 0.08, M.wood, x, 1.22, 0); for (let i = 0; i < 14; i++) C(g, 0.016, 0.84, M.wood, 0, 0.2 + i * 0.16, 0, 'x', 8); } },
  lockers: { name: 'Lockers (bank of 6)', price: 1200, w: 1.8, d: 0.5, build: (g) => { for (let i = 0; i < 3; i++) { B(g, 0.58, 1.9, 0.48, M.locker, -0.6 + i * 0.6, 0.95, 0); B(g, 0.02, 0.02, 0.1, M.chrome, -0.4 + i * 0.6, 1.4, 0.25); B(g, 0.02, 0.02, 0.1, M.chrome, -0.4 + i * 0.6, 0.5, 0.25); } } },
  sofa: { name: 'Lounge sofa', price: 1400, w: 2.2, d: 0.9, build: (g) => { B(g, 2.2, 0.42, 0.9, M.fabric, 0, 0.21, 0); B(g, 2.2, 0.45, 0.2, M.fabric, 0, 0.6, -0.35); } },
  plant: { name: 'Plant', price: 120, w: 0.5, d: 0.5, build: (g) => { C(g, 0.2, 0.45, M.black, 0, 0.22, 0); for (let i = 0; i < 12; i++) { const m = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), M.leaf); m.position.set(rnd(-0.18, 0.18), 0.6 + rnd(0, 0.8), rnd(-0.18, 0.18)); g.add(m); } } },
};
function bay(g, x, t, depth = 1.2) {
  const h = 2.4;
  for (const dx of [-0.6, 0.6]) for (const dz of [-depth / 2 + 0.04, depth / 2 - 0.04]) B(g, 0.075, h, 0.075, M.steel, x + dx, h / 2, dz);
  B(g, 1.25, 0.075, 0.075, M.black, x, h, -depth / 2 + 0.04); B(g, 1.25, 0.075, 0.075, M.black, x, h, depth / 2 - 0.04);
  if (t === 'R') { C(g, 0.016, 2.2, M.chrome, x, 1.3, depth / 2 - 0.1, 'x', 8); for (const s of [-1, 1]) for (let k = 0; k < 2; k++) C(g, 0.225 - k * 0.04, 0.05, M.plate, x + s * (0.82 + k * 0.06), 1.3, depth / 2 - 0.1, 'x', 24); B(g, 0.12, 2.0, 0.14, M.black, x - 0.5, 1.0, -depth / 2 + 0.1); for (let i = 0; i < 4; i++) C(g, 0.225, 0.05, M.plate, x + 0.66, 0.4 + i * 0.47, -0.1, 'x', 24); }
  else { for (const y of [0.15, 0.6, 1.05, 1.5]) B(g, 1.15, 0.04, depth - 0.1, M.black, x, y, 0); for (let i = 0; i < 4; i++) { C(g, 0.06, 0.3, M.plate, x - 0.42 + i * 0.28, 0.3, 0, 'z', 12); const kb = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), M.plate); kb.position.set(x - 0.42 + i * 0.28, 0.75, 0); g.add(kb); const mb = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), M.ball); mb.position.set(x - 0.42 + i * 0.28, 1.21, 0); g.add(mb); } }
}
function turfB(g, it) { const tex = turfTex(); tex.repeat.set(it.w / 2, it.d / 2); B(g, it.w, 0.025, it.d, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.95 }), 0, 0.013, 0); const ln = new THREE.MeshBasicMaterial({ color: 0xe9e9e4 }); B(g, it.w, 0.004, 0.06, ln, 0, 0.027, -it.d / 2 + 0.08); B(g, it.w, 0.004, 0.06, ln, 0, 0.027, it.d / 2 - 0.08); const n = Math.floor(it.w / 2.5); for (let i = 1; i < n; i++) B(g, 0.05, 0.004, 0.25, ln, -it.w / 2 + i * 2.5, 0.027, -it.d / 2 + 0.2); }

// ---------- items ----------
const items = []; let uid = 1;
const selBox = new THREE.Box3Helper(new THREE.Box3(), 0x4da3ff); selBox.visible = false; scene.add(selBox);
function makeItem(floor, type, x, z, rot = 0, w, d) { if (!LIB[type] || !F[floor]) return null; const L = LIB[type]; const g = new THREE.Group(); const it = { id: uid++, floor, type, x, z, rot, w: w ?? L.w, d: d ?? L.d, g }; L.build(g, it); g.position.set(x, 0, z); g.rotation.y = rot; g.userData.item = it; F[floor].items.add(g); items.push(it); return it; }
function rebuild(it) { F[it.floor].items.remove(it.g); const g = new THREE.Group(); LIB[it.type].build(g, it); g.position.set(it.x, 0, it.z); g.rotation.y = it.rot; g.userData.item = it; it.g = g; F[it.floor].items.add(g); }
function removeItem(it) { F[it.floor].items.remove(it.g); items.splice(items.indexOf(it), 1); if (sel === it) select(null); refresh(); save(); }
const R = Math.PI / 2;
const DEFAULT = [
  // EG — FRONT: big turf carpet for sleds / burpee broad jumps / lunges / carries
  ['eg', 'turf', 18.35, 2.2, 0, 7.3, 3.9], ['eg', 'sled', 16.0, 0.9, 0], ['eg', 'sled', 16.0, 2.0, 0], ['eg', 'logo', 18.0, 0.02, 0], ['eg', 'screen', 21.4, 5.5, Math.PI],
  // EG — MIDDLE: strength rig + platforms
  ['eg', 'rig', 11.0, 5.25, Math.PI], ['eg', 'platform', 9.2, 3.4, 0], ['eg', 'platform', 12.8, 3.4, 0], ['eg', 'landmine', 8.0, 1.6, R], ['eg', 'barbells', 7.9, 3.9, 0],
  ['eg', 'bench', 11.0, 1.2, 0], ['eg', 'plyo', 13.6, 1.0, 0], ['eg', 'plyo', 12.8, 1.0, 0], ['eg', 'screen', 11.0, 5.92, Math.PI],
  // EG — wall balls between strength and conditioning
  ['eg', 'wallball', 14.1, 0.25, 0], ['eg', 'wallball', 7.95, 5.3, Math.PI],
  // EG — BACK: conditioning
  ['eg', 'treadmill', 5.9, 2.0, 0], ['eg', 'treadmill', 5.9, 3.0, 0], ['eg', 'skierg', 0.65, 1.9, -R], ['eg', 'skierg', 0.65, 2.8, -R],
  ['eg', 'rower', 3.0, 1.75, 0], ['eg', 'rower', 3.0, 2.55, 0], ['eg', 'strengtherg', 3.0, 3.4, 0], ['eg', 'strengtherg', 3.0, 4.25, 0],
  ['eg', 'assault', 6.1, 4.05, 0], ['eg', 'assault', 1.0, 4.4, 0], ['eg', 'screen', 0.34, 3.0, R], ['eg', 'plant', 21.6, 9.6, 0], ['eg', 'sofa', 17.3, 9.4, Math.PI],
  // KG — mat Pilates & yoga studio (12 mats facing the instructor at the window wall)
  ...[15.9, 17.9, 19.9].flatMap((x) => [1.05, 2.05, 3.05, 4.05].map((z) => ['kg', 'yogamat', x, z, 0])), ['kg', 'stage', 21.5, 2.6, R], ['kg', 'mirror', 18.5, 0.39, 0],
  ['kg', 'props', 15.9, 5.0, Math.PI], ['kg', 'plant', 21.6, 0.75, 0], ['kg', 'plant', 21.6, 4.8, 0],
  // KG — stretch & recovery
  ['kg', 'yogamat', 18.0, 7.0, 0], ['kg', 'yogamat', 20.4, 7.0, 0], ['kg', 'yogamat', 18.0, 8.2, 0], ['kg', 'yogamat', 20.4, 8.2, 0],
  ['kg', 'plinth', 18.3, 10.6, 0], ['kg', 'plinth', 20.6, 10.6, 0], ['kg', 'wallbars', 16.62, 7.6, R], ['kg', 'wallbars', 16.62, 8.7, R], ['kg', 'roller', 16.8, 12.3, 0], ['kg', 'plant', 21.7, 12.2, 0],
  // KG — lockers & lounge
  ['kg', 'lockers', 8.8, 0.3, 0], ['kg', 'lockers', 10.7, 0.3, 0], ['kg', 'lockers', 12.6, 0.3, 0], ['kg', 'sofa', 11.0, 2.9, Math.PI], ['kg', 'bench', 4.5, 3.2, 0],
];
function serialize() { return items.map((i) => [i.floor, i.type, +i.x.toFixed(2), +i.z.toFixed(2), +i.rot.toFixed(3), +i.w.toFixed(2), +i.d.toFixed(2)]); }
function loadLayout(arr) { for (const it of [...items]) F[it.floor].items.remove(it.g); items.length = 0; select(null); for (const a of arr) makeItem(...a); refresh(); }
function save() { try { localStorage.setItem('hyrobx-house-v2', JSON.stringify(serialize())); } catch (e) {} }

// ---------- state: floor, view, modes ----------
const $ = (id) => document.getElementById(id);
let floor = 'eg', mode = 'edit', dollhouse = true;
function showFloor(k) {
  floor = k; for (const f in F) F[f].g.visible = f === k;
  document.querySelectorAll('[data-floor]').forEach((b) => b.classList.toggle('on', b.dataset.floor === k));
  $('floor-name').textContent = FLOORS[k].name; select(null); applyDoll(); refresh();
}
function applyDoll() {
  const H = FLOORS[floor].H, on = dollhouse && mode !== 'walk', f = F[floor];
  for (const m of f.walls) { const h = on ? Math.min(1.15, H) : H; m.scale.y = h / H; m.position.y = h / 2; }
  for (const c of f.ceil) c.visible = !on; for (const s of f.strips) s.visible = !on;
}
function overview() { dollhouse = true; mode = 'edit'; setModeUI(); applyDoll(); camera.position.set(20, 15, 16); controls.target.set(11, 0.3, floor === 'kg' ? 5.5 : 3); controls.update(); }
function planView() { dollhouse = true; mode = 'edit'; setModeUI(); applyDoll(); camera.position.set(11.1, 26, floor === 'kg' ? 6.5 : 4.2); controls.target.set(11.1, 0, floor === 'kg' ? 6.3 : 4.0); controls.update(); }
function setModeUI() { document.body.dataset.mode = mode; controls.enabled = mode === 'edit'; $('pad').style.display = mode === 'walk' ? 'grid' : 'none'; }

// ---------- edit: select / drag / rotate ----------
const ray = new THREE.Raycaster(), mouse = new THREE.Vector2(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
let sel = null, drag = null;
function setMouse(e) { const r = renderer.domElement.getBoundingClientRect(); mouse.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(mouse, camera); }
function pick(e) { setMouse(e); const hs = ray.intersectObjects(F[floor].items.children, true); if (!hs.length) return null; let o = hs[0].object; while (o && !o.userData.item) o = o.parent; return o ? o.userData.item : null; }
function select(it) {
  sel = it; selBox.visible = !!it; if (it) selBox.box.setFromObject(it.g);
  $('sel').style.display = it && mode === 'edit' ? 'block' : 'none'; if (!it) return;
  $('sel-name').textContent = LIB[it.type].name; $('sel-size').textContent = `${it.w.toFixed(2)} × ${it.d.toFixed(2)} m`;
  $('resize').style.display = LIB[it.type].resizable ? 'flex' : 'none'; $('rw').value = it.w.toFixed(1); $('rd').value = it.d.toFixed(1);
}
function rotate(deg) { if (!sel) return; sel.rot += (deg * Math.PI) / 180; sel.g.rotation.y = sel.rot; select(sel); save(); }
function duplicate() { if (!sel) return; const n = makeItem(sel.floor, sel.type, sel.x + 0.4, sel.z + 0.4, sel.rot, sel.w, sel.d); select(n); refresh(); save(); }

// ---------- walk (first person) ----------
const P = { x: 21.2, z: 7.6, yaw: Math.PI / 2, pitch: 0, eye: 1.65 }; const keys = {}, pad = {};
function collides(x, z) { for (const [x0, x1, z0, z1] of F[floor].coll) if (x > x0 - 0.22 && x < x1 + 0.22 && z > z0 - 0.22 && z < z1 + 0.22) return true; return false; }
function moveP(fw, side) {
  const dx = -Math.sin(P.yaw) * fw + Math.cos(P.yaw) * side, dz = -Math.cos(P.yaw) * fw - Math.sin(P.yaw) * side;
  if (!collides(P.x + dx, P.z)) P.x += dx; if (!collides(P.x, P.z + dz)) P.z += dz;
  // stairs: walk into the stair zone to change floor
  if (floor === 'eg' && P.x > 2.4 && P.x < 2.9 && P.z < 1.2) { showFloor('kg'); mode = 'walk'; setModeUI(); applyDoll(); P.x = 6.9; P.z = 0.65; P.yaw = -Math.PI / 2; }
  else if (floor === 'kg' && P.x > 6.4 && P.x < 6.75 && P.z < 1.2 && dx < 0) { showFloor('eg'); mode = 'walk'; setModeUI(); applyDoll(); P.x = 2.0; P.z = 0.65; P.yaw = Math.PI / 2; }
}
function enterWalk(at) { mode = 'walk'; dollhouse = false; setModeUI(); applyDoll(); select(null); if (at) Object.assign(P, at); }
window.addEventListener('keydown', (e) => {
  if (e.target.tagName === 'INPUT') return; keys[e.key.toLowerCase()] = true;
  if (mode !== 'edit' || !sel) return;
  if (e.key === 'Delete' || e.key === 'Backspace') removeItem(sel);
  if (e.key === 'r' || e.key === 'R') rotate(e.shiftKey ? -15 : 15);
  if (e.key === 'd' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); duplicate(); }
  const st = e.shiftKey ? 0.5 : 0.05, mv = { ArrowLeft: [-st, 0], ArrowRight: [st, 0], ArrowUp: [0, -st], ArrowDown: [0, st] }[e.key];
  if (mv) { e.preventDefault(); sel.x += mv[0]; sel.z += mv[1]; sel.g.position.set(sel.x, 0, sel.z); select(sel); save(); }
});
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });
let look = null;
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (mode === 'walk') { look = { x: e.clientX, y: e.clientY, yaw: P.yaw, pitch: P.pitch }; renderer.domElement.setPointerCapture(e.pointerId); return; }
  if (mode !== 'edit') return;
  const it = pick(e);
  if (it) { e.stopImmediatePropagation(); select(it); controls.enabled = false; ray.ray.intersectPlane(plane, hit); drag = { it, dx: it.x - hit.x, dz: it.z - hit.z }; renderer.domElement.setPointerCapture(e.pointerId); }
  else select(null);
}, { capture: true });
renderer.domElement.addEventListener('pointermove', (e) => {
  if (look) { P.yaw = look.yaw - (e.clientX - look.x) * 0.004; P.pitch = Math.max(-1.1, Math.min(1.1, look.pitch - (e.clientY - look.y) * 0.004)); return; }
  if (!drag) return; setMouse(e); if (!ray.ray.intersectPlane(plane, hit)) return;
  const s = 0.05; drag.it.x = Math.round((hit.x + drag.dx) / s) * s; drag.it.z = Math.round((hit.z + drag.dz) / s) * s; drag.it.g.position.set(drag.it.x, 0, drag.it.z); select(drag.it);
});
window.addEventListener('pointerup', () => { look = null; if (drag) { drag = null; controls.enabled = mode === 'edit'; save(); } });
document.querySelectorAll('[data-move]').forEach((b) => { const k = b.dataset.move; b.addEventListener('pointerdown', (e) => { e.preventDefault(); pad[k] = true; }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => { pad[k] = false; }); });

// ---------- guided tour ----------
const TOUR = [
  { f: 'eg', p: [21.4, 1.65, 7.9], l: [16, 1.4, 8.6], t: 'Entrance & café', m: '≈ 33 m²', s: 'Coffee, shakes and the community table — everyone starts here.' },
  { f: 'eg', p: [17.4, 1.7, 7.0], l: [19, 1.0, 2.2], t: 'Turf zone at the shop window', m: '≈ 40 m²', s: 'Sled push & pull, burpee broad jumps, lunges — visible from Friedrichstraße.' },
  { f: 'eg', p: [15.0, 1.7, 1.4], l: [9, 1.2, 5], t: 'Strength — BLK BOX rig', m: '≈ 39 m²', s: '3 rack bays with cables, platforms, landmines. 3.9 m ceiling: wall balls to 3 m.' },
  { f: 'eg', p: [9.0, 1.7, 2.6], l: [2, 1.0, 3], t: 'Engine room', m: '≈ 28 m²', s: '2 curved treadmills, 2 SkiErg, 2 RowErg, 2 air bikes, 2 StrengthErg.' },
  { f: 'kg', p: [14.6, 1.6, 2.6], l: [21, 0.6, 2.6], t: 'Mat Pilates & Yoga studio', m: '≈ 37 m²', s: '12 mats, warm wood floor, quiet and calm below the street.' },
  { f: 'kg', p: [21.6, 1.6, 12.2], l: [17, 0.7, 7.5], t: 'Stretch & Recovery', m: '≈ 40 m²', s: 'Mobility, stretching and treatment benches after training.' },
  { f: 'kg', p: [7.6, 1.6, 2.6], l: [13, 1.0, 1.0], t: 'Lockers & changing rooms', m: '≈ 85 m²', s: 'Lockers, lounge, separate women’s and men’s changing rooms with showers.' },
];
let tour = null;
function startTour() { select(null); mode = 'tour'; dollhouse = false; setModeUI(); tour = { i: 0, t: 0, from: { p: camera.position.clone(), l: controls.target.clone() } }; goStop(0); music(true); $('tour-ui').style.display = 'flex'; }
function goStop(i) { const s = TOUR[i]; if (floor !== s.f) showFloor(s.f); applyDoll(); tour.i = i; tour.t = 0; tour.from = { p: camera.position.clone(), l: controls.target.clone() }; $('label').innerHTML = `<b>${s.t}</b><span>${s.m}</span><p>${s.s}</p>`; $('label').style.opacity = 0; }
function endTour() { tour = null; $('tour-ui').style.display = 'none'; $('label').style.opacity = 0; overview(); }
function tourStep(dt) {
  if (!tour) return; const s = TOUR[tour.i]; tour.t += dt; const k = Math.min(1, tour.t / 3.2), e = k * k * (3 - 2 * k);
  camera.position.lerpVectors(tour.from.p, new THREE.Vector3(...s.p), e); controls.target.lerpVectors(tour.from.l, new THREE.Vector3(...s.l), e); camera.lookAt(controls.target);
  $('label').style.opacity = k > 0.6 ? 1 : 0;
  if (tour.t > 7.2) { if (tour.i + 1 < TOUR.length) goStop(tour.i + 1); else { $('label').style.opacity = 0; dollhouse = true; applyDoll(); tour.final = (tour.final || 0) + dt; camera.position.lerp(new THREE.Vector3(20, 15, 16), 0.02); controls.target.lerp(new THREE.Vector3(11, 0.3, 5), 0.02); camera.lookAt(controls.target); if (tour.final > 4) endTour(); } }
}
// background music generated in code (Web Audio), soft pad
let audio = null, muted = false;
function music(on) {
  if (on && !audio) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(); const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(ctx.destination);
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.value = 900; filt.connect(gain);
    const chords = [[220, 277.18, 329.63], [196, 246.94, 293.66], [174.61, 220, 261.63], [196, 246.94, 329.63]]; const osc = [];
    for (let i = 0; i < 3; i++) { const o = ctx.createOscillator(); o.type = i === 0 ? 'triangle' : 'sine'; o.connect(filt); o.start(); osc.push(o); }
    let ci = 0; const next = () => { const c = chords[ci++ % chords.length]; osc.forEach((o, i) => o.frequency.setTargetAtTime(c[i] / (i === 0 ? 2 : 1), ctx.currentTime, 0.6)); };
    next(); const timer = setInterval(next, 4000); gain.gain.setTargetAtTime(muted ? 0 : 0.06, ctx.currentTime, 1.5);
    audio = { ctx, gain, timer };
  } else if (audio) audio.gain.gain.setTargetAtTime(on && !muted ? 0.06 : 0, audio.ctx.currentTime, 0.4);
}

// ---------- UI wiring ----------
function refresh() {
  const counts = {}; let total = 0;
  for (const it of items) { if (it.floor !== floor) continue; counts[it.type] = (counts[it.type] || 0) + 1; total += LIB[it.type].perM2 ? LIB[it.type].price * it.w * it.d : LIB[it.type].price; }
  $('list').innerHTML = Object.entries(counts).map(([t, n]) => `<tr><td>${LIB[t].name}</td><td class="r">${n}</td></tr>`).join('');
  $('total').textContent = '€' + Math.round(total).toLocaleString('en');
}
for (const [k, L] of Object.entries(LIB)) { const b = document.createElement('button'); b.textContent = '+ ' + L.name; b.onclick = () => { if (mode !== 'edit') overview(); const t = controls.target; const it = makeItem(floor, k, +t.x.toFixed(2), +Math.min(floor === 'kg' ? 11 : 5, Math.max(0.8, t.z)).toFixed(2), 0); select(it); refresh(); save(); }; $('palette').appendChild(b); }
$('b-rotl').onclick = () => rotate(-90); $('b-rotr').onclick = () => rotate(90); $('b-rot15').onclick = () => rotate(15);
$('b-dup').onclick = duplicate; $('b-del').onclick = () => sel && removeItem(sel);
$('b-apply').onclick = () => { if (!sel) return; sel.w = Math.max(0.5, +$('rw').value); sel.d = Math.max(0.5, +$('rd').value); rebuild(sel); select(sel); refresh(); save(); };
$('b-reset').onclick = () => { if (confirm('Reset both floors to the starting layout?')) { loadLayout(DEFAULT); save(); } };
$('b-export').onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(serialize())], { type: 'application/json' })); a.download = 'hyrobx-layout.json'; a.click(); };
$('b-import').onclick = () => $('file').click(); $('file').onchange = async (e) => { const f = e.target.files[0]; if (f) { loadLayout(JSON.parse(await f.text())); save(); } };
$('b-shot').onclick = () => { renderer.render(scene, camera); const a = document.createElement('a'); a.href = renderer.domElement.toDataURL('image/png'); a.download = 'hyrobx-view.png'; a.click(); };
document.querySelectorAll('[data-floor]').forEach((b) => (b.onclick = () => { const wasWalk = mode === 'walk'; showFloor(b.dataset.floor); if (wasWalk) enterWalk(b.dataset.floor === 'kg' ? { x: 7.6, z: 2.6, yaw: -Math.PI / 2 } : { x: 21.2, z: 7.6, yaw: Math.PI / 2 }); else overview(); }));
document.querySelectorAll('[data-style]').forEach((b) => (b.onclick = () => setStyle(b.dataset.style)));
$('m-edit').onclick = overview; $('m-plan').onclick = planView; $('m-walk').onclick = () => enterWalk(floor === 'kg' ? { x: 7.6, z: 2.6, yaw: -Math.PI / 2 } : { x: 21.2, z: 7.6, yaw: Math.PI / 2 });
$('m-tour').onclick = startTour; $('tour-stop').onclick = endTour; $('tour-next').onclick = () => tour && (tour.i + 1 < TOUR.length ? goStop(tour.i + 1) : endTour());
$('mute').onclick = () => { muted = !muted; $('mute').textContent = muted ? '🔇' : '🔊'; music(mode === 'tour'); };
$('tod').oninput = (e) => setTime(+e.target.value);
$('open-wall').onchange = (e) => { F.kg.opt.visible = !e.target.checked; const o = [[17.0, 18.37, 5.23, 5.8], [20.13, 21.3, 5.29, 5.8]]; F.kg.coll = F.kg.coll.filter((c) => !o.some((q) => q.every((v, i) => v === c[i]))); if (!e.target.checked) F.kg.coll.push(...o); };
$('toggle').onclick = () => document.body.classList.toggle('collapsed');
$('contact').onclick = () => $('contact-card').classList.toggle('show');
$('c-name').textContent = CONTACT.name; $('c-role').textContent = CONTACT.role;
if (CONTACT.phone) { $('c-call').href = 'tel:' + CONTACT.phone.replace(/\s/g, ''); $('c-wa').href = 'https://wa.me/' + CONTACT.phone.replace(/[^\d]/g, ''); $('c-phone').textContent = CONTACT.phone; } else { $('c-actions').style.display = 'none'; $('c-phone').textContent = 'Phone number to be added'; }
$('start').onclick = () => { $('welcome').style.display = 'none'; startTour(); };
$('explore').onclick = () => { $('welcome').style.display = 'none'; overview(); };

// ---------- init ----------
let stored = null; try { stored = JSON.parse(localStorage.getItem('hyrobx-house-v2')); } catch (e) {}
loadLayout(stored && stored.length ? stored : DEFAULT);
setStyle('performance'); setTime(0.35); showFloor('eg'); overview();
window.__api = { overview, planView, enterWalk, showFloor, setStyle, setTime, startTour, P, goStop: (i) => { if (!tour) startTour(); goStop(i); }, cam: camera, controls, endTour };

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mode === 'walk') {
    const sp = (keys.shift ? 3 : 1.6) * dt, fw = (keys.w || keys.arrowup || pad.f ? 1 : 0) - (keys.s || keys.arrowdown || pad.b ? 1 : 0), sd = (keys.d || pad.r ? 1 : 0) - (keys.a || pad.l ? 1 : 0);
    P.yaw -= ((keys.arrowright || pad.tr ? 1 : 0) - (keys.arrowleft || pad.tl ? 1 : 0)) * 1.6 * dt;
    if (fw || sd) moveP(fw * sp, sd * sp);
    camera.position.set(P.x, P.eye, P.z);
    camera.lookAt(P.x - Math.sin(P.yaw) * Math.cos(P.pitch), P.eye + Math.sin(P.pitch), P.z - Math.cos(P.yaw) * Math.cos(P.pitch));
  } else if (mode === 'tour') tourStep(dt);
  else controls.update();
  renderer.render(scene, camera);
});
window.addEventListener('resize', () => { camera.aspect = app.clientWidth / app.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(app.clientWidth, app.clientHeight); });
