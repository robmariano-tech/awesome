import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { IMGS } from './imgs.js';

/* =====================================================================
   Friedrichstraße 122–123 (GE 02) — walk-through
   Units: metres. x = along building (back → street), z = across (brick/top wall = 0),
   y = up. Basement floor y = 0, ground-floor floor y = 2.87 (plan: KG at −2,870).
   Room sizes: Aufmaß Drühl Partner 2008/09 + plan 1:100. Heights partly estimated.
   ===================================================================== */
const EG = 2.87;          // ground floor level
const H0 = 2.55;          // basement clear height (estimate — to be measured)
const H1 = 3.90;          // ground floor clear height (estimate — Altbau)
const EYE = 1.65;

// ---------- renderer / scene ----------
const app = document.getElementById('app');
const renderer = new THREE.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(app.clientWidth, app.clientHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.3;
renderer.outputColorSpace = THREE.SRGBColorSpace;
app.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x0b0c10);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.22;

const camera = new THREE.PerspectiveCamera(68, app.clientWidth / app.clientHeight, 0.05, 300);
const hemi = new THREE.HemisphereLight(0xfff1e0, 0x202024, 0.45); scene.add(hemi);

// ---------- procedural textures ----------
function canvasTex(w, h, draw, repeat = [1, 1], srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const rnd = (a, b) => a + Math.random() * (b - a);
function noise(ctx, w, h, n, alpha, light = true) {
  for (let i = 0; i < n; i++) { const v = light ? 255 : 0; ctx.fillStyle = `rgba(${v},${v},${v},${Math.random() * alpha})`; ctx.fillRect(Math.random() * w, Math.random() * h, rnd(1, 3), rnd(1, 3)); }
}
const TEX = {
  brick: () => canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#5a4a40'; ctx.fillRect(0, 0, w, h);
    const bh = 32, bw = 96;
    for (let r = 0; r < h / bh; r++) for (let c = -1; c < w / bw + 1; c++) {
      const x = c * bw + (r % 2) * bw / 2, y = r * bh;
      const k = rnd(0.75, 1.1);
      ctx.fillStyle = `rgb(${Math.floor(138 * k)},${Math.floor(82 * k)},${Math.floor(60 * k)})`;
      ctx.fillRect(x + 3, y + 3, bw - 6, bh - 6);
    }
    noise(ctx, w, h, 9000, 0.12); noise(ctx, w, h, 9000, 0.15, false);
  }),
  whiteBrick: () => canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = '#cfccc4'; ctx.fillRect(0, 0, w, h);
    const bh = 32, bw = 96;
    for (let r = 0; r < h / bh; r++) for (let c = -1; c < w / bw + 1; c++) { const x = c * bw + (r % 2) * bw / 2, y = r * bh; const k = rnd(0.95, 1.03); ctx.fillStyle = `rgb(${Math.floor(236 * k)},${Math.floor(234 * k)},${Math.floor(228 * k)})`; ctx.fillRect(x + 2, y + 2, bw - 4, bh - 4); }
    noise(ctx, w, h, 9000, 0.08, false);
  }),
  oak: () => canvasTex(512, 512, (ctx, w, h) => {
    const pw = 64;
    for (let i = 0; i < w / pw; i++) for (let j = 0; j < 3; j++) {
      const k = rnd(0.85, 1.1); ctx.fillStyle = `rgb(${Math.floor(150 * k)},${Math.floor(104 * k)},${Math.floor(66 * k)})`;
      const off = (i * 157) % h; ctx.fillRect(i * pw, (j * h / 2 + off) % h - h / 2, pw - 2, h / 2 - 2); ctx.fillRect(i * pw, (j * h / 2 + off) % h, pw - 2, h / 2 - 2);
    }
    for (let i = 0; i < 400; i++) { ctx.strokeStyle = `rgba(60,35,15,${rnd(0.05, 0.15)})`; const x = rnd(0, w); ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x + rnd(-4, 4), h); ctx.stroke(); }
  }),
  concrete: (shade = 120) => canvasTex(512, 512, (ctx, w, h) => {
    ctx.fillStyle = `rgb(${shade},${shade},${shade - 4})`; ctx.fillRect(0, 0, w, h);
    noise(ctx, w, h, 25000, 0.06); noise(ctx, w, h, 25000, 0.08, false);
    for (let i = 0; i < 30; i++) { ctx.fillStyle = `rgba(0,0,0,${rnd(0.02, 0.05)})`; ctx.beginPath(); ctx.arc(rnd(0, w), rnd(0, h), rnd(20, 90), 0, 7); ctx.fill(); }
  }),
  rubber: () => canvasTex(256, 256, (ctx, w, h) => { ctx.fillStyle = '#1a1a1c'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 4000, 0.1); ctx.strokeStyle = 'rgba(0,0,0,.6)'; ctx.strokeRect(0, 0, w, h); }),
  cobble: () => canvasTex(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#4b4b4d'; ctx.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 16) for (let x = (y / 16 % 2) * 8; x < w; x += 16) { const k = rnd(0.7, 1.15); ctx.fillStyle = `rgb(${Math.floor(120 * k)},${Math.floor(120 * k)},${Math.floor(122 * k)})`; ctx.beginPath(); ctx.roundRect(x + 1, y + 1, 14, 14, 4); ctx.fill(); }
  }),
  plaster: () => canvasTex(256, 256, (ctx, w, h) => { ctx.fillStyle = '#d9cfb8'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 6000, 0.05, false); }),
  turf: () => canvasTex(256, 1024, (ctx, w, h) => {
    ctx.fillStyle = '#141416'; ctx.fillRect(0, 0, w, h); noise(ctx, w, h, 20000, 0.06);
    ctx.fillStyle = '#e8e8e2'; ctx.fillRect(6, 0, 7, h); ctx.fillRect(w - 13, 0, 7, h);
    for (let y = 40; y < h; y += 85) { ctx.fillRect(13, y, 26, 5); ctx.fillRect(w - 39, y, 26, 5); }
    ctx.save(); ctx.translate(w / 2, h * 0.72); ctx.rotate(-Math.PI / 2); ctx.font = '600 34px Helvetica, Arial'; ctx.textAlign = 'center'; ctx.fillText('H Y R O B X', 0, 12); ctx.restore();
  }, [1, 1]),
};
function signTex(lines, { w = 1024, h = 512, bg = '#0d0d0f', color = '#f4efe6', font = 'Helvetica, Arial', glow = 0, align = 'center', weights = [], sizes = [], spacing = [] } = {}) {
  return canvasTex(w, h, (ctx) => {
    if (bg) { ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h); }
    const total = lines.reduce((a, _, i) => a + (sizes[i] || 60) * 1.25, 0);
    let y = (h - total) / 2;
    lines.forEach((t, i) => {
      const s = sizes[i] || 60; y += s;
      ctx.font = `${weights[i] || 400} ${s}px ${font}`; ctx.textAlign = align;
      if ('letterSpacing' in ctx) ctx.letterSpacing = (spacing[i] || 0) + 'px';
      ctx.shadowColor = color; ctx.shadowBlur = glow;
      ctx.fillStyle = color; ctx.fillText(t, align === 'left' ? 40 : w / 2, y);
      y += s * 0.25;
    });
  });
}

// ---------- materials ----------
const M = {
  wallWhite: new THREE.MeshStandardMaterial({ color: 0xe6e2da, roughness: 0.9 }),
  wallDark: new THREE.MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.85 }),
  wallAnth: new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.9 }),
  wallGrey: new THREE.MeshStandardMaterial({ color: 0x6b6a67, roughness: 0.9 }),
  black: new THREE.MeshStandardMaterial({ color: 0x151517, roughness: 0.45, metalness: 0.2 }),
  matte: new THREE.MeshStandardMaterial({ color: 0x1b1b1d, roughness: 0.8 }),
  steel: new THREE.MeshStandardMaterial({ color: 0xc9c9c9, roughness: 0.28, metalness: 1 }),
  darkSteel: new THREE.MeshStandardMaterial({ color: 0x3a3b3f, roughness: 0.35, metalness: 0.9 }),
  copper: new THREE.MeshStandardMaterial({ color: 0xb06a3b, roughness: 0.35, metalness: 0.8 }),
  orange: new THREE.MeshStandardMaterial({ color: 0xd2541f, roughness: 0.35, metalness: 0.3 }),
  leather: new THREE.MeshStandardMaterial({ color: 0x9a5a2c, roughness: 0.6 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8d6a45, roughness: 0.7 }),
  glass: new THREE.MeshPhysicalMaterial({ color: 0xbfd6e6, roughness: 0.05, metalness: 0, transmission: 0.0, transparent: true, opacity: 0.18 }),
  mirror: new THREE.MeshStandardMaterial({ color: 0x8a8f96, roughness: 0.05, metalness: 1 }),
  plant: new THREE.MeshStandardMaterial({ color: 0x2f5d2a, roughness: 0.8 }),
  pad: new THREE.MeshStandardMaterial({ color: 0x232325, roughness: 0.75 }),
  plate: new THREE.MeshStandardMaterial({ color: 0x111112, roughness: 0.6 }),
  grey: new THREE.MeshStandardMaterial({ color: 0x55565b, roughness: 0.8 }),
  vault: new THREE.MeshStandardMaterial({ color: 0x232326, roughness: 0.95, side: THREE.DoubleSide }),
  tile: new THREE.MeshStandardMaterial({ color: 0x8f8d88, roughness: 0.5 }),
  facadeStone: new THREE.MeshStandardMaterial({ color: 0x262628, roughness: 0.7 }),
  asphalt: new THREE.MeshStandardMaterial({ color: 0x2b2c2f, roughness: 0.95 }),
  ledWarm: new THREE.MeshBasicMaterial({ color: 0xffb070 }),
  ledWhite: new THREE.MeshBasicMaterial({ color: 0xfff3dd }),
};
const K = { dark: new THREE.MeshStandardMaterial({ color: 0x1d1d20, roughness: 0.85 }), anth: new THREE.MeshStandardMaterial({ color: 0x2a2a2e, roughness: 0.9 }), grey: new THREE.MeshStandardMaterial({ color: 0x6b6a67, roughness: 0.9 }) };
function texMat(tex, rep, opts = {}) { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(...rep); return new THREE.MeshStandardMaterial({ map: t, roughness: 0.85, ...opts }); }
const STEP = new THREE.MeshStandardMaterial({ color: 0x8e8a83, roughness: 0.9 });
const base = { brick: TEX.brick(), oak: TEX.oak(), conc: TEX.concrete(118), concDark: TEX.concrete(70), rubber: TEX.rubber(), cobble: TEX.cobble(), plaster: TEX.plaster(), turf: TEX.turf() };

// ---------- geometry helpers ----------
const world = new THREE.Group(); scene.add(world);
const L = { scA: new THREE.Group(), scM: new THREE.Group(), scB: new THREE.Group(), strOpt: new THREE.Group(), kgWallOpt: new THREE.Group(), kgBeam: new THREE.Group(), kgEquip: new THREE.Group(), kgToday: new THREE.Group(), kgCeil: new THREE.Group(), kg: new THREE.Group(), eg: new THREE.Group(), egCeil: new THREE.Group(), upper: new THREE.Group(), out: new THREE.Group() };
Object.values(L).forEach((g) => world.add(g));
const COLL = { 0: [], 1: [] };
const OPTCOLL = []; // collision boxes per level

function box(g, x0, x1, y0, y1, z0, z1, mat) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x1 - x0), Math.abs(y1 - y0), Math.abs(z1 - z0)), mat);
  m.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); g.add(m); return m;
}
function wall(g, lvl, x0, x1, z0, z1, y0, y1, mat, collide = true) {
  box(g, x0, x1, y0, y1, z0, z1, mat);
  if (collide) COLL[lvl].push([x0, x1, z0, z1]);
}
function plane(g, w, h, mat, pos, rotY = 0, rotX = 0) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat); m.position.set(...pos); m.rotation.set(rotX, rotY, 0); g.add(m); return m;
}
function sign(g, lines, w, h, pos, rotY, opts = {}) {
  const tex = signTex(lines, opts);
  const mat = opts.emissive ? new THREE.MeshBasicMaterial({ map: tex, transparent: !opts.bg, toneMapped: false })
    : new THREE.MeshStandardMaterial({ map: tex, roughness: 0.8, transparent: !opts.bg });
  return plane(g, w, h, mat, pos, rotY);
}
function cyl(g, r, h, pos, mat, axis = 'y', seg = 20) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg), mat); m.position.set(...pos);
  if (axis === 'x') m.rotation.z = Math.PI / 2; if (axis === 'z') m.rotation.x = Math.PI / 2; g.add(m); return m;
}
function light(g, x, y, z, color = 0xffc28a, intensity = 6, dist = 7) { const l = new THREE.PointLight(color, intensity, dist, 1.6); l.position.set(x, y, z); g.add(l); return l; }
function ledStrip(g, x0, x1, y, z0, z1, mat = M.ledWarm) { box(g, x0, x1, y, y + 0.025, z0, z1, mat); }
function plantPot(g, x, y, z, s = 1) {
  cyl(g, 0.22 * s, 0.5 * s, [x, y + 0.25 * s, z], M.black);
  const geo = new THREE.SphereGeometry(0.16 * s, 10, 8);
  for (let i = 0; i < 14; i++) { const m = new THREE.Mesh(geo, M.plant); m.position.set(x + rnd(-0.22, 0.22) * s, y + (0.6 + rnd(0, 1.0)) * s, z + rnd(-0.22, 0.22) * s); m.scale.setScalar(rnd(0.7, 1.3)); g.add(m); }
}
function floorTex(g, x0, x1, z0, z1, y, baseTex, scale, opts) { box(g, x0, x1, y - 0.02, y, z0, z1, texMat(baseTex, [(x1 - x0) / scale, (z1 - z0) / scale], opts)); }

/* =====================================================================
   BASEMENT (KG) — HYROBX + changing rooms
   ===================================================================== */
function buildKG() {
  let g = L.kg;
  // floors
  for (const [a, b, c, d] of [[-2.47, 7.0, 0, 5.5], [7.0, 22.2, 0, 5.9], [9.6, 22.2, 5.8, 12.71]]) floorTex(g, a, b, c, d, 0, base.concDark, 3, { roughness: 0.6 });
  floorTex(L.kgEquip, 14.95, 22.18, 0.35, 5.29, 0.012, base.rubber, 1, {});
  floorTex(L.kgEquip, 16.54, 22.18, 5.8, 12.71, 0.012, base.rubber, 1, {});
  floorTex(g, 0, 7.0, 0, 4.7, 0.006, base.conc, 1.2, { color: 0xb8b4ac, roughness: 0.4 });
  floorTex(g, 9.84, 14.4, 3.88, 9.53, 0.006, base.conc, 1.2, { color: 0xb8b4ac, roughness: 0.4 });
  // turf lane (hybrid)
  const turf = texMat(base.turf, [1, 1]); // (turf lane removed: no room once 9 cardio machines are in)

  const W = [
    [-2.7, 14.95, -0.9, 0, K.anth], [14.32, 23.0, -0.55, 0.35, K.dark],
    [22.18, 23.0, 0.35, 2.06, K.dark], [22.56, 23.0, 2.06, 4.94, K.dark], [22.18, 23.0, 4.94, 6.65, K.dark], [22.56, 23.0, 6.65, 8.94, K.dark], [22.18, 23.0, 8.94, 13.3, K.dark],
    [15.95, 23.0, 12.71, 13.3, K.dark], [15.95, 16.54, 5.8, 12.71, K.dark],
    [13.25, 17.0, 5.23, 5.8, K.dark], [21.3, 22.18, 5.29, 5.8, K.dark],
    [14.32, 14.95, 0, 1.24, K.dark], [14.4, 14.95, 3.48, 5.23, K.dark],
    [10.2, 14.4, 3.48, 3.88, K.anth], [10.2, 10.78, 3.88, 5.18, K.grey], [12.07, 12.22, 3.88, 5.18, K.grey], [12.9, 13.0, 3.88, 5.18, K.grey],
    [9.84, 12.13, 5.18, 5.8, K.grey], [13.07, 13.25, 5.18, 5.8, K.grey],
    [9.6, 9.84, 5.3, 5.9, K.grey], [9.6, 9.84, 6.9, 9.88, K.grey], [11.66, 11.84, 6.94, 9.53, K.grey], [13.84, 14.13, 7.06, 9.88, K.grey], [13.13, 15.95, 7.06, 7.24, K.grey], [9.6, 15.95, 9.53, 9.88, K.grey],
    [7.0, 9.84, 5.3, 5.9, K.anth],
    [7.0, 7.71, 0, 1.2, K.anth],
    [-2.1, 1.5, 4.7, 5.5, K.grey], [1.5, 2.6, 5.1, 5.5, K.grey], [2.6, 7.0, 4.7, 5.5, K.grey],
    [-0.4, 0, 0, 3.85, K.grey], [-2.47, -0.4, 3.6, 3.85, K.grey], [-2.47, -2.06, 3.85, 5.5, K.grey],
    [0, 2.65, 1.2, 1.35, K.grey], [1.35, 1.5, 1.35, 3.6, K.grey], [0, 1.35, 3.6, 3.75, K.grey],
    [3.25, 3.35, 1.35, 2.2, K.grey], [3.25, 3.35, 3.0, 3.8, K.grey],
    [9.6, 15.95, 9.88, 12.1, M.grey], [14.13, 15.78, 7.41, 9.53, M.grey], // building corridor + lift (closed)
    [-2.47, -0.4, -0.2, 3.6, M.grey], // SF1 stair (building)
  ];
  for (const [x0, x1, z0, z1, mat] of W) wall(g, 0, x0, x1, z0, z1, 0, H0, mat);
  // optional wall pieces either side of the existing 1.76 m opening (removable = 'open wall' option)
  const WOPT = [[17.0, 18.37, 5.23, 5.8], [20.13, 21.3, 5.29, 5.8]];
  for (const [x0, x1, z0, z1] of WOPT) { box(L.kgWallOpt, x0, x1, 0, H0, z0, z1, K.dark); COLL[0].push(OPTCOLL[OPTCOLL.length] = [x0, x1, z0, z1]); }
  box(L.kgBeam, 16.8, 21.5, H0 - 0.32, H0, 5.28, 5.75, M.darkSteel); // new steel beam over widened opening
  L.kgBeam.visible = false;
  // under-stair storage wall (not walkable)
  wall(g, 0, 2.6, 2.75, 0, 1.2, 0, H0, K.grey);

  // Prussian cap vault ceiling (Kappendecke) with steel beams, painted black
  const rooms = [[-2.47, 7.0, 0, 5.3], [7.0, 14.95, 0, 5.3], [14.95, 22.18, 0.35, 5.29], [16.54, 22.18, 5.8, 12.71], [9.6, 16.0, 3.48, 9.88]];
  for (const [x0, x1, z0, z1] of rooms) vaults(L.kgCeil, x0, x1, z0, z1);

  // light wells / windows (strength + hybrid) — high windows like the HYROBX render
  for (const [z0, z1] of [[2.06, 4.94], [6.65, 8.94]]) {
    box(g, 22.52, 22.56, H0 - 0.7, H0 - 0.08, z0 + 0.05, z1 - 0.05, new THREE.MeshBasicMaterial({ color: 0x9fb4c8 }));
    for (let k = 1; k < 3; k++) box(g, 22.5, 22.53, H0 - 0.7, H0 - 0.08, z0 + (z1 - z0) * k / 3 - 0.02, z0 + (z1 - z0) * k / 3 + 0.02, M.black);
    box(g, 22.18, 22.56, H0 - 0.72, H0 - 0.7, z0, z1, M.black);
  }
  // ventilation ducts (as in site photos)
  cyl(g, 0.16, 12.5, [9.5, H0 - 0.05, 3.15], M.steel, 'x', 16);
  cyl(g, 0.2, 6.6, [17.2, H0 - 0.08, 9.2], M.steel, 'z', 16);
  box(g, 17.72, 20.01, 0, H0, 12.18, 12.71, M.darkSteel);

  // ---- STAIR from ground floor (rising west)
  const nS = 16, run = (6.4 - 2.76) / nS, rise = EG / nS;
  for (let i = 0; i < nS; i++) {
    const xR = 6.4 - i * run;
    box(g, xR - run, xR, rise * i, rise * (i + 1), 0.02, 1.17, STEP);
    box(g, xR - run, xR - run + 0.02, rise * (i + 1) - 0.01, rise * (i + 1), 0.05, 1.14, M.ledWarm);
  }
  // stair enclosure: white wall + handrail (as in the walk-through video)
  box(g, 2.76, 6.4, 0, H0, 1.19, 1.3, M.wallWhite);
  box(g, 2.76, 6.4, 0.9, 0.94, 1.15, 1.19, M.darkSteel);

  // ---- everything below = PROJECT (hidden in 'Hoje' mode) ----
  g = L.kgEquip;
  // ---- STRENGTH ROOM (Lagerraum 2) ----
  // logo wall under window — as in the circled render
  box(g, 22.12, 22.17, 0.55, 1.95, 1.9, 5.1, M.black); // dark logo panel
  sign(g, ['HYROBX', 'STRENGTH FOR A BETTER TOMORROW'], 2.9, 0.95, [22.11, 1.25, 3.5], -Math.PI / 2, { bg: null, sizes: [150, 44], weights: [500, 400], spacing: [28, 6], emissive: true, glow: 18 });
  ledStrip(g, 22.1, 22.17, H0 - 0.76, 2.1, 4.9);
  screen(g, 14.97, 1.35, 4.35, Math.PI / 2, 1.5); // live screen strength room
  sign(g, ['GOOD PEOPLE', 'BETTER', 'PERFORMANCE'], 2.2, 1.0, [18.4, 1.55, 0.37], 0, { bg: null, sizes: [90, 90, 90], weights: [700, 700, 700], emissive: true, color: '#e8e1d4' });
  for (const x of [15.5, 18.4]) { rack(g, x, 0.5); cableTower(g, x + 2.45, 0.75); }
  dbRack(g, 15.3, 17.9, 4.95, Math.PI, 0);
  bench(g, 17.0, 3.4, 0); bench(g, 19.6, 3.4, 0);
  storageRack(g, 20.2, 22.1, 4.72); // KB + slam balls + wall balls
  for (let i = 0; i < 4; i++) box(g, 21.45 + (i % 2) * 0.35, 21.45 + (i % 2) * 0.35 + 0.33, Math.floor(i / 2) * 0.6, Math.floor(i / 2) * 0.6 + 0.6, 2.75, 3.45, M.matte); // 4 soft jump boxes (stacked)
  [0.32, 0.36, 0.4, 0.44].forEach((r, i) => cyl(g, r * 0.55, 0.62, [21.85, 0.18 + 0 * i, 1.2 + i * 0.42], M.matte, 'z', 16)); // 4 heavy sandbags 20–50 kg
  for (const zz of [3.75, 3.85, 3.95, 4.05]) cyl(g, 0.016, 2.2, [15.15, 1.1, zz], M.steel, 'y', 8); // 2 extra barbells upright (holder)
  box(g, 15.0, 15.3, 0, 0.12, 3.65, 4.15, M.black);
  
  light(g, 17, H0 - 0.25, 2.6, 0xffcf9a, 5, 7); light(g, 20.6, H0 - 0.25, 2.6, 0xffcf9a, 5, 7);
  ledStrip(g, 15.0, 22.1, H0 - 0.02, 0.4, 0.45);

  // ---- HYBRID ROOM (plant room) ----
  sign(g, ['RUN · LIFT · PUSH', 'PULL · RECOVER · REPEAT'], 2.6, 0.8, [16.56, 1.6, 9.0], Math.PI / 2, { bg: null, sizes: [80, 80], weights: [600, 600], emissive: true, color: '#232326' });
  sign(g, ['MORE THAN A GYM', 'A COMMUNITY'], 1.9, 0.6, [21.1, 1.55, 12.68], Math.PI, { bg: null, sizes: [80, 80], weights: [700, 700], emissive: true, color: '#232326' });
  // 3 × treadmill (facing the facade wall), 3 × RowErg, 3 × SkiErg — real footprints
  const zoneMat = new THREE.MeshBasicMaterial({ color: 0xf2c94c, transparent: true, opacity: 0.22 });
  const cls0 = 0x7fb3ff;
  L.kgEquip.add(L.scA, L.scM, L.scB);
  // shared by all scenarios: 2 RowErg, 2 SkiErg, 2 Assault bikes
  rowerZ(g, 17.1, 6.0); rowerZ(g, 17.1, 8.8);
  skierg(g, 18.7, 11.6); skierg(g, 19.7, 11.6);
  bikeZ(g, 20.9, 11.4); bikeZ(g, 21.75, 11.4);
  person(g, 17.1, 7.4, -0.45, cls0); person(g, 20.9, 11.2, -0.2, cls0);
  // A: 4 curved treadmills
  for (const z0 of [5.95, 7.17, 8.39, 9.61]) { curveTM(L.scA, 20.25, z0); box(L.scA, 18.25, 20.25, 0.031, 0.036, z0, z0 + 0.84, zoneMat); }
  for (const z of [6.37, 8.81]) person(L.scA, 21.2, z, 0.3, cls0);
  // Middle: 2 curved treadmills + 2 BikeErg
  for (const z0 of [5.95, 7.17]) { curveTM(L.scM, 20.25, z0); box(L.scM, 18.25, 20.25, 0.031, 0.036, z0, z0 + 0.84, zoneMat); }
  bikeErg(L.scM, 21.2, 8.75); bikeErg(L.scM, 21.2, 9.85);
  person(L.scM, 21.2, 6.37, 0.3, cls0); person(L.scM, 21.0, 9.85, 0.1, cls0);
  // B: 2 StrengthErg + 2 BikeErg
  rower(L.scB, 19.65, 6.35); rower(L.scB, 19.65, 7.55); box(L.scB, 20.0, 20.4, 0.28, 0.42, 6.2, 6.5, M.copper); box(L.scB, 20.0, 20.4, 0.28, 0.42, 7.4, 7.7, M.copper);
  bikeErg(L.scB, 21.2, 8.75); bikeErg(L.scB, 21.2, 9.85);
  person(L.scB, 20.9, 6.35, -0.45, cls0); person(L.scB, 21.0, 9.85, 0.1, cls0);
  L.scM.visible = false; L.scB.visible = false;
  // dark STRENGTH room: black wall panels + black ceiling
  const blk = new THREE.MeshStandardMaterial({ color: 0x121214, roughness: 0.85 });
  const PAN = [[14.95, 22.18, 0.35, 0.37, 0, H0], [14.95, 14.97, 0.35, 1.24, 0, H0], [14.95, 14.97, 3.48, 5.23, 0, H0],
    [22.16, 22.18, 0.35, 2.06, 0, H0], [22.16, 22.18, 2.06, 4.94, 0, H0 - 0.72], [22.16, 22.18, 4.94, 5.23, 0, H0],
    [14.95, 17.0, 5.21, 5.23, 0, H0], [21.3, 22.18, 5.21, 5.23, 0, H0]];
  for (const [x0, x1, z0, z1, y0, y1] of PAN) box(g, x0, x1, y0, y1, z0, z1, blk);
  for (const [x0, x1] of [[17.0, 18.37], [20.13, 21.3]]) box(L.strOpt, x0, x1, 0, H0, 5.21, 5.23, blk);
  L.kgEquip.add(L.strOpt);
  box(g, 14.95, 22.18, H0 + 0.04, H0 + 0.05, 0.35, 5.23, blk);
  ledStrip(g, 15.0, 22.1, H0 - 0.02, 5.15, 5.2);
  const cls = 0x7fb3ff;
  // 12-person class = 3 zones × 4: conditioning (4) · strength (4) · turf corridor (4)
  for (const [x, z] of [[16.2, 3.4], [20.6, 3.6], [17.3, 1.5], [20.0, 1.5]]) person(g, x, z, 0, cls);
  for (const x of [8.6, 10.4, 12.2, 13.6]) person(g, x, x === 8.6 ? 0.85 : 2.6, 0, cls);
  screen(g, 22.16, 1.75, 11.35, -Math.PI / 2, 1.4); // live screen conditioning room
  for (const [x, z] of [[16.7, 6.0], [22.0, 12.5], [15.1, 0.5], [22.0, 0.5], [7.3, 0.2]]) box(g, x - 0.06, x + 0.06, H0 - 0.15, H0 - 0.05, z - 0.06, z + 0.06, M.black); // cameras
  light(g, 19.3, H0 - 0.25, 7.6, 0xffcf9a, 5, 7); light(g, 19.3, H0 - 0.25, 11.2, 0xffcf9a, 5, 7);

  // ---- corridor / lockers / changing ----
  // TURF LANE in the corridor (6.5 × 1.5 m) — leads straight into the strength room
  const lane = texMat(base.turf, [1, 1]); lane.map.center.set(0.5, 0.5); lane.map.rotation = Math.PI / 2;
  box(g, 7.8, 14.3, 0.012, 0.03, 0.1, 1.6, lane);
  sled(g, 8.6, 0.85);
  screen(g, 14.3, 1.35, 0.62, -Math.PI / 2, 1.0); // screen at end of lane
  // lockers moved to the corridor bay next to the changing rooms
  for (let i = 0; i < 6; i++) box(g, 7.2 + i * 0.42, 7.6 + i * 0.42, 0, 1.9, 4.8, 5.28, i % 2 ? M.black : M.matte);
  sign(g, ['HYROBX', 'TURF · LOCKERS · WATER'], 2.0, 0.6, [11.0, 1.95, 0.02], 0, { bg: null, sizes: [90, 40], weights: [500, 400], spacing: [16, 4], emissive: true, color: '#232326' });
  box(g, 7.3, 9.6, 0, 0.45, 4.2, 4.55, M.wood);
  light(g, 10.5, H0 - 0.2, 2.0, 0xffd2a0, 4, 6); light(g, 4.0, H0 - 0.2, 2.6, 0xffe6c8, 3.5, 6);
  // changing furniture
  for (let i = 0; i < 4; i++) box(g, 3.7 + i * 0.45, 4.1 + i * 0.45, 0, 1.9, 4.2, 4.68, M.matte);
  box(g, 4.0, 6.6, 0, 0.45, 3.2, 3.55, M.wood);
  box(g, 10.0, 11.5, 0, 0.45, 6.2, 6.55, M.wood); for (let i = 0; i < 3; i++) box(g, 9.86, 10.3, 0, 1.9, 7.4 + i * 0.5, 7.85 + i * 0.5, M.matte);
  box(g, 12.25, 12.88, 0, 2.1, 3.9, 3.92, M.glass);
  sign(g, ['DAMEN · WOMEN'], 1.3, 0.25, [5.5, 2.1, 4.69], Math.PI, { bg: null, sizes: [70], emissive: true, color: '#232326' });
  sign(g, ['HERREN · MEN'], 1.3, 0.25, [11.0, 2.1, 5.81], 0, { bg: null, sizes: [70], emissive: true, color: '#232326' });

  // ---- TODAY: fluorescent tubes + neutral light
  const t = L.kgToday;
  for (const [x, z] of [[17.5, 2.6], [20.5, 2.6], [19.3, 8.0], [19.3, 11.0], [4.0, 2.4], [10.5, 1.8], [11.8, 7.6]]) { box(t, x - 0.75, x + 0.75, H0 - 0.06, H0 - 0.02, z - 0.04, z + 0.04, M.ledWhite); light(t, x, H0 - 0.3, z, 0xf2f6ff, 5, 7); }
  L.kgToday.visible = false;
}

function vaults(g, x0, x1, z0, z1) {
  const span = 1.3, rise = 0.14;
  const n = Math.max(1, Math.round((x1 - x0) / span)); const s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + i * s, seg = 10, pos = [], idx = [];
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, x = a + t * s, y = H0 + 0.06 + rise * (1 - (2 * t - 1) ** 2);
      pos.push(x, y, z0, x, y, z1);
      if (k < seg) { const b = k * 2; idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setIndex(idx); geo.computeVertexNormals();
    g.add(new THREE.Mesh(geo, M.vault));
    box(g, a - 0.05, a + 0.05, H0, H0 + 0.08, z0, z1, M.darkSteel); // steel beam
  }
}
function screen(g, x, y, z, rotY, w) {
  const h = w * 0.5625, tex = canvasTex(800, 450, (ctx, W, H) => {
    ctx.fillStyle = '#0b0b0d'; ctx.fillRect(0, 0, W, H);
    const tiles = [['CAM 1 · STRENGTH', '#3a3530'], ['CAM 2 · CONDITIONING', '#2f3438'], ['CAM 3 · TURF', '#2d362f'], ['ROUND 2/4 · 06:41', '#5a2318']];
    tiles.forEach(([t, c], i) => { const x0 = (i % 2) * W / 2 + 6, y0 = Math.floor(i / 2) * H / 2 + 6; ctx.fillStyle = c; ctx.fillRect(x0, y0, W / 2 - 12, H / 2 - 12); ctx.fillStyle = '#fff'; ctx.font = (i === 3 ? '600 44px' : '600 22px') + ' Helvetica, Arial'; ctx.fillText(t, x0 + 14, y0 + (i === 3 ? 110 : 34)); if (i < 3) for (let k = 0; k < 3; k++) { ctx.fillStyle = 'rgba(230,225,215,.55)'; ctx.beginPath(); ctx.arc(x0 + 80 + k * 110, y0 + 120, 16, 0, 7); ctx.fill(); ctx.fillRect(x0 + 68 + k * 110, y0 + 138, 24, 50); } });
  });
  const m = plane(g, w, h, new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }), [x, y, z], rotY);
  const frame = plane(g, w + 0.06, h + 0.06, M.black, [x, y, z], rotY); frame.position.add(new THREE.Vector3(Math.sin(rotY) * -0.01, 0, Math.cos(rotY) * -0.01));
  return m;
}
function rack(g, x, z) {
  box(g, x - 0.1, x + 2.5, 0.012, 0.05, z - 0.1, z + 2.1, M.wood); // platform
  const h = Math.min(2.3, H0 - 0.08);
  for (const [px, pz] of [[0.45, 0.1], [1.95, 0.1], [0.45, 1.0], [1.95, 1.0]]) box(g, x + px - 0.04, x + px + 0.04, 0, h, z + pz - 0.04, z + pz + 0.04, M.black);
  box(g, x + 0.41, x + 1.99, h - 0.07, h, z + 0.06, z + 0.14, M.black); box(g, x + 0.41, x + 1.99, h - 0.07, h, z + 0.96, z + 1.04, M.black);
  cyl(g, 0.016, 2.2, [x + 1.2, 1.25, z + 1.05], M.steel, 'x', 10);
  for (const s of [-1, 1]) for (let k = 0; k < 3; k++) cyl(g, 0.225 - k * 0.03, 0.05, [x + 1.2 + s * (0.85 + k * 0.055), 1.25, z + 1.05], M.plate, 'x', 24);
  for (let k = 0; k < 4; k++) cyl(g, 0.225, 0.05, [x + 0.1, 0.23 + k * 0.0, z + 0.4 + k * 0.06], M.plate, 'z', 24);
}
function dbRack(g, x0, x1, z, rotY, y = 0) {
  const grp = new THREE.Group(); g.add(grp);
  box(grp, 0, x1 - x0, 0, 0.75, -0.3, 0.3, M.black);
  const n = Math.floor((x1 - x0) / 0.26);
  for (let r = 0; r < 2; r++) for (let i = 0; i < n; i++) {
    const s = 0.06 + i * 0.006;
    for (const d of [-0.12, 0.12]) { const m = new THREE.Mesh(new THREE.CylinderGeometry(s, s, 0.09, 12), M.plate); m.rotation.x = Math.PI / 2; m.position.set(0.15 + i * 0.26, 0.82 - r * 0.38, (r ? -0.1 : 0.12) + d); grp.add(m); }
  }
  grp.position.set(rotY ? x1 : x0, y, z); grp.rotation.y = rotY;
}
function kbRack(g, x, z) { box(g, x - 0.3, x + 0.3, 0, 0.8, z - 0.6, z + 0.6, M.black); for (let i = 0; i < 6; i++) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), M.plate); k.position.set(x, 0.92 - Math.floor(i / 3) * 0.4, z - 0.4 + (i % 3) * 0.4); g.add(k); } }
function bench(g, x, z) { box(g, x - 0.6, x + 0.6, 0.38, 0.45, z - 0.15, z + 0.15, M.pad); box(g, x - 0.5, x - 0.42, 0, 0.38, z - 0.2, z + 0.2, M.black); box(g, x + 0.42, x + 0.5, 0, 0.38, z - 0.2, z + 0.2, M.black); }
function treadmill(g, x, z) {
  const w = 0.88, len = 2.0;
  box(g, x, x + len, 0, 0.22, z, z + w, M.black);
  box(g, x + 0.1, x + len - 0.15, 0.22, 0.235, z + 0.12, z + w - 0.12, M.pad);
  for (const zz of [z + 0.04, z + w - 0.08]) box(g, x + len - 0.12, x + len - 0.04, 0.22, 1.45, zz, zz + 0.04, M.darkSteel);
  box(g, x + len - 0.2, x + len - 0.02, 1.35, 1.5, z + 0.04, z + w - 0.04, M.black);
  box(g, x + len - 0.19, x + len - 0.17, 1.38, 1.47, z + 0.25, z + w - 0.25, M.ledWhite);
}
function curveTM(g, x, z) {
  const len = 1.85, w = 0.84, n = 14;
  box(g, x, x + len, 0, 0.18, z, z + 0.08, M.black); box(g, x, x + len, 0, 0.18, z + w - 0.08, z + w, M.black);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n, y = 0.22 + 0.16 * (2 * t - 1) ** 2; box(g, x + t * len - len / n / 2, x + t * len + len / n / 2, y - 0.03, y, z + 0.1, z + w - 0.1, M.pad); }
  for (const zz of [z + 0.02, z + w - 0.06]) box(g, x + len - 0.08, x + len - 0.02, 0.18, 1.3, zz, zz + 0.04, M.darkSteel);
  box(g, x + len - 0.12, x + len, 1.25, 1.33, z + 0.02, z + w - 0.02, M.darkSteel);
  box(g, x + len - 0.1, x + len - 0.02, 1.33, 1.5, z + 0.3, z + w - 0.3, M.black);
}
function bikeErg(g, x, z) {
  cyl(g, 0.3, 0.14, [x + 0.35, 0.45, z], M.black, 'z');
  box(g, x - 0.6, x + 0.5, 0, 0.06, z - 0.25, z + 0.25, M.black);
  box(g, x - 0.4, x - 0.32, 0, 0.95, z - 0.03, z + 0.03, M.black); box(g, x - 0.55, x - 0.25, 0.95, 1.0, z - 0.1, z + 0.1, M.pad);
  box(g, x + 0.3, x + 0.38, 0.4, 1.15, z - 0.03, z + 0.03, M.darkSteel); box(g, x + 0.3, x + 0.5, 1.12, 1.17, z - 0.25, z + 0.25, M.black);
}
function rowerZ(g, x, z) { const grp = new THREE.Group(); rower(grp, 0, 0); grp.rotation.y = -Math.PI / 2; grp.position.set(x, 0, z); g.add(grp); }
function bikeZ(g, x, z) { const grp = new THREE.Group(); bike(grp, 0, 0); grp.rotation.y = -Math.PI / 2; grp.position.set(x, 0, z); g.add(grp); }
function cableTower(g, x, z) {
  const h = Math.min(2.3, H0 - 0.08);
  box(g, x, x + 0.08, 0, h, z - 0.3, z - 0.22, M.black); box(g, x, x + 0.08, 0, h, z + 0.22, z + 0.3, M.black);
  box(g, x, x + 0.08, h - 0.08, h, z - 0.3, z + 0.3, M.black);
  box(g, x + 0.01, x + 0.07, 0.1, 0.9, z - 0.15, z + 0.15, M.darkSteel); // weight stack
  cyl(g, 0.05, 0.04, [x + 0.04, h - 0.15, z], M.steel, 'x');
}
function storageRack(g, x0, x1, z) {
  for (const y of [0.05, 0.5, 0.95]) box(g, x0, x1, y, y + 0.04, z, z + 0.5, M.black);
  for (const x of [x0, x1 - 0.04]) box(g, x, x + 0.04, 0, 1.3, z, z + 0.5, M.black);
  const kb = new THREE.SphereGeometry(0.12, 14, 10);
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(kb, M.plate); m.position.set(x0 + 0.15 + i * 0.22, 1.11, z + 0.25); g.add(m); }
  for (let i = 0; i < 8; i++) { const m = new THREE.Mesh(kb, M.plate); m.position.set(x0 + 0.15 + i * 0.22, 0.66, z + 0.25); g.add(m); }
  const ball = new THREE.SphereGeometry(0.17, 16, 12);
  for (let i = 0; i < 5; i++) { const m = new THREE.Mesh(ball, i < 4 ? M.matte : M.orange); m.position.set(x0 + 0.2 + i * 0.36, 0.26, z + 0.25); g.add(m); }
}
function rower(g, x, z) { box(g, x, x + 2.4, 0.15, 0.2, z - 0.05, z + 0.05, M.black); box(g, x + 1.5, x + 1.8, 0.2, 0.28, z - 0.12, z + 0.12, M.black); cyl(g, 0.28, 0.12, [x + 0.35, 0.45, z], M.black, 'z'); box(g, x + 0.05, x + 0.6, 0, 0.15, z - 0.25, z + 0.25, M.black); }
function skierg(g, x, z) { box(g, x - 0.35, x + 0.35, 0, 0.04, z - 0.4, z + 0.4, M.black); box(g, x - 0.06, x + 0.06, 0, Math.min(2.15, H0 - 0.1), z - 0.08, z + 0.08, M.black); cyl(g, 0.13, 0.1, [x, Math.min(1.9, H0 - 0.4), z], M.darkSteel, 'x'); }
function bike(g, x, z) { cyl(g, 0.34, 0.12, [x + 0.35, 0.5, z], M.darkSteel, 'z'); box(g, x - 0.5, x + 0.2, 0.75, 0.82, z - 0.12, z + 0.12, M.black); box(g, x - 0.55, x + 0.45, 0, 0.08, z - 0.25, z + 0.25, M.black); box(g, x - 0.3, x - 0.22, 0, 0.8, z - 0.03, z + 0.03, M.black); box(g, x + 0.1, x + 0.18, 0.4, 1.15, z - 0.25, z + 0.25, M.black); }
function sled(g, x, z) { box(g, x - 0.35, x + 0.35, 0.03, 0.12, z - 0.35, z + 0.35, M.black); box(g, x - 0.05, x + 0.05, 0.12, 1.0, z - 0.3, z - 0.22, M.steel); box(g, x - 0.05, x + 0.05, 0.12, 1.0, z + 0.22, z + 0.3, M.steel); cyl(g, 0.225, 0.05, [x, 0.17, z], M.plate, 'y', 24); cyl(g, 0.225, 0.05, [x, 0.22, z], M.plate, 'y', 24); }
function person(g, x, z, y, color) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.6, transparent: true, opacity: 0.55 });
  const b = new THREE.Mesh(new THREE.CapsuleGeometry(0.19, 1.05, 6, 12), m); b.position.set(x, y + 0.72, z); g.add(b);
  const h = new THREE.Mesh(new THREE.SphereGeometry(0.12, 14, 10), m); h.position.set(x, y + 1.68, z); g.add(h);
}

/* =====================================================================
   GROUND FLOOR (EG) — Blue and The Bear: café + Reformer
   ===================================================================== */
function buildEG() {
  const g = L.eg, y0 = EG, y1 = EG + H1;
  // slab with stair hole (also the basement ceiling top)
  box(g, -2.47, 2.76, y0 - 0.15, y0 - 0.02, 0, 10.06, M.matte); box(g, 6.4, 22.12, y0 - 0.15, y0 - 0.02, 0, 10.06, M.matte); box(g, 2.76, 6.4, y0 - 0.15, y0 - 0.02, 1.25, 10.06, M.matte);
  box(g, 9.6, 22.2, y0 - 0.15, y0 - 0.02, 10.06, 12.71, M.grey);
  // floors: oak in café/lounge/PT, polished concrete in reformer room
  floorTex(g, -2.47, 2.76, 0, 5.12, y0, base.oak, 2.2, {}); floorTex(g, 2.76, 7.0, 1.25, 5.12, y0, base.oak, 2.2, {});
  floorTex(g, 7.0, 18.7, 0, 6.6, y0, base.conc, 3, { color: 0x6f6a64, roughness: 0.45 });
  floorTex(g, 18.7, 22.12, 0, 6.6, y0, base.oak, 2.2, {});
  floorTex(g, 9.0, 22.12, 6.6, 10.06, y0, base.oak, 2.2, {});

  const W = [
    // top wall = exposed brick (as in the empty unit photo + reformer render)
    [-2.9, 22.9, -0.8, 0, null, 'brick'],
    [22.12, 22.9, 0, 2.24, M.facadeStone], [22.12, 22.9, 5.29, 6.6, M.facadeStone], [22.12, 22.9, 9.5, 10.45, M.facadeStone],
    [20.7, 22.12, 5.6, 6.5, M.wallDark],
    [14.24, 14.82, 4.65, 6.53, M.wallDark], [14.82, 17.35, 5.53, 6.18, M.wallDark], [16.0, 16.5, 6.1, 6.5, M.wallDark],
    [6.99, 7.58, 0, 0.77, M.wallDark], [6.99, 7.58, 4.88, 6.0, M.wallDark],
    [-0.41, 0.29, 0, 0.25, M.wallDark], [-0.41, 0.29, 1.2, 5.12, M.wallDark],
    [-2.9, -2.47, 0, 2.05, M.wallDark], [-2.6, -0.41, 1.7, 2.05, M.wallDark],
    [0.29, 1.35, 5.12, 6.0, M.wallDark], [2.5, 4.4, 5.12, 6.0, M.wallDark], [5.95, 6.99, 5.12, 6.0, M.wallDark],
    [7.58, 9.6, 5.9, 6.9, M.wallDark], [9.0, 9.6, 6.9, 10.4, M.wallDark],
    [9.0, 22.9, 10.06, 10.45, M.wallDark],
    [13.82, 16.47, 7.53, 10.06, M.wallDark], // lift block
    [9.6, 12.6, 6.6, 6.75, M.wallDark], [13.5, 13.82, 6.6, 6.75, M.wallDark], // new back-of-house partition
  ];
  const brickMat = texMat(base.brick, [25 / 2.2, H1 / 2.2], { roughness: 0.95 });
  for (const [x0, x1, z0, z1, mat, special] of W) wall(g, 1, x0, x1, z0, z1, y0, y1, special === 'brick' ? brickMat : mat);
  // shop window sill + glass (BH 0,30) and lintels
  box(g, 22.12, 22.9, y0, y0 + 0.3, 2.24, 5.29, M.facadeStone); COLL[1].push([22.12, 22.9, 2.24, 5.29]);
  box(g, 22.12, 22.9, y0 + 3.15, y1, 2.24, 5.29, M.facadeStone);
  box(g, 22.5, 22.54, y0 + 0.3, y0 + 3.15, 2.24, 5.29, M.glass);
  box(g, 22.48, 22.56, y0 + 0.3, y0 + 3.15, 3.74, 3.79, M.black);
  // entrance: recessed glass doors (open) + lintel
  box(g, 22.12, 22.9, y0 + 2.6, y1, 6.6, 9.5, M.facadeStone);
  box(g, 21.2, 21.24, y0, y0 + 2.6, 6.6, 6.9, M.glass); box(g, 21.2, 21.24, y0, y0 + 2.6, 9.2, 9.5, M.glass);
  const door = (z, s) => { const d = box(g, 0, 0.04, y0, y0 + 2.5, 0, 0.62, M.glass); d.position.set(21.05 - 0.3, y0 + 1.25, z + s * 0.3); d.rotation.y = s * 1.2; };
  door(7.0, 1); door(9.1, -1);
  // courtyard doors (Raum 4)
  box(g, 0.29, 6.99, y0 + 2.7, y1, 5.12, 6.0, M.wallDark);
  box(g, 1.35, 2.5, y0, y0 + 2.7, 5.5, 5.55, M.glass); box(g, 4.4, 5.95, y0, y0 + 2.7, 5.5, 5.55, M.glass);
  COLL[1].push([1.35, 2.5, 5.4, 5.6], [4.4, 5.95, 5.4, 5.6]);
  plane(g, 9, 4, new THREE.MeshBasicMaterial({ color: 0x1a2028 }), [3.5, y0 + 2, 7.0], Math.PI); // courtyard (night)
  // stair hole railing (EG)
  box(g, 2.76, 6.4, y0, y0 + 1.0, 1.25, 1.29, new THREE.MeshStandardMaterial({ color: 0x18181a, transparent: true, opacity: 0.6, metalness: 0.7, roughness: 0.4 }));
  box(g, 6.4, 6.99, y0, y0 + 1.0, 0, 1.29, new THREE.MeshStandardMaterial({ color: 0x18181a, transparent: true, opacity: 0.6, metalness: 0.7, roughness: 0.4 }));
  COLL[1].push([2.76, 6.99, 1.2, 1.32], [6.4, 6.99, 0, 1.3]);
  ledStrip(g, 2.76, 6.4, y0 + 0.98, 1.26, 1.28);
  // HYROBX sign over the stair (pier end wall)
  sign(g, ['HYROBX', 'PERFORMANCE CENTER  ↓'], 0.75, 0.42, [6.97, y0 + 2.2, 0.385], -Math.PI / 2, { bg: '#0d0d0f', sizes: [120, 46], weights: [500, 400], spacing: [22, 6], emissive: true });
  sign(g, ['TRAIN · FUEL · CONNECT'], 2.2, 0.3, [4.6, y0 + 1.9, 0.01], 0, { bg: null, sizes: [70], spacing: [8], emissive: true, color: '#e8e1d4' });

  // ---------- REFORMER STUDIO: 3 rows × 4 = 12 reformers ----------
  for (const zc of [1.1, 2.6, 4.1]) for (let i = 0; i < 4; i++) reformer(g, 7.9 + i * 2.75, zc, y0);
  // warm LED wash along brick wall (as in render)
  ledStrip(g, 7.6, 18.6, y1 - 0.12, 0.02, 0.12);
  ledStrip(g, 7.6, 18.6, y0 + 0.05, 0.02, 0.06);
  for (let i = 0; i < 4; i++) { const l = new THREE.SpotLight(0xff9a50, 14, 6, 0.9, 0.8, 1.5); l.position.set(8.8 + i * 2.8, y1 - 0.2, 0.25); l.target.position.set(8.8 + i * 2.8, y0 + 1.0, 0.0); g.add(l, l.target); }
  // mirror wall on L-piece side
  box(g, 14.82, 17.35, y0 + 0.25, y0 + 2.4, 5.5, 5.53, M.mirror);
  dbRack(g, 9.8, 12.5, 6.3, Math.PI, y0);
  sign(g, ['BLUE', '&', 'BEAR'], 0.9, 1.1, [9.2, y0 + 2.2, 5.89], Math.PI, { bg: null, sizes: [110, 90, 110], weights: [400, 300, 400], spacing: [20, 0, 20], emissive: true, color: '#ffb36b', glow: 26 });
  light(g, 10.5, y1 - 0.4, 2.6, 0xffd1a0, 5, 8); light(g, 15.5, y1 - 0.4, 2.6, 0xffd1a0, 5, 8);
  for (let i = 0; i < 5; i++) { box(g, 8.0 + i * 2.2, 9.2 + i * 2.2, y1 - 0.06, y1 - 0.04, 3.4, 3.43, M.ledWhite); }

  // ---------- WINDOW LOUNGE (café seating behind the shop window) ----------
  box(g, 21.55, 22.1, y0 + 1.0, y0 + 1.06, 2.35, 5.2, M.wood); // window bar
  for (let i = 0; i < 4; i++) stool(g, 21.2, 2.7 + i * 0.75, y0);
  wall(g, 1, 18.6, 18.75, 0, 3.7, y0, y0 + H1, M.wallDark); // new partition lounge | reformer
  box(g, 18.77, 19.32, y0, y0 + 0.45, 0.15, 3.6, M.leather); box(g, 18.77, 18.9, y0 + 0.45, y0 + 1.1, 0.15, 3.6, M.leather);
  for (let i = 0; i < 3; i++) roundTable(g, 20.0, 0.75 + i * 1.15, y0);
  sign(g, ['Blue and The Bear', 'BOUTIQUE REFORMER STUDIO'], 2.6, 0.8, [18.75, y0 + 2.0, 1.9], Math.PI / 2, { bg: '#121214', sizes: [120, 42], weights: [300, 600], spacing: [0, 5], emissive: true, color: '#fff4e2', glow: 24 });
  plantPot(g, 21.6, y0, 0.5, 1.2);
  for (let i = 0; i < 3; i++) pendant(g, 20.0, 0.75 + i * 1.15, y1);

  // ---------- CAFÉ COUNTER (Raum 1) ----------
  counter(g, 18.0, 8.7, y0);
  sign(g, ['COFFEE', '', 'ESPRESSO 3.00', 'AMERICANO 3.50', 'LATTE 4.50', 'CAPPUCCINO 4.50', 'FLAT WHITE 4.50', 'MOCHA 5.00', 'ICED COFFEE 4.50'], 0.75, 1.0, [19.25, y0 + 2.15, 10.04], Math.PI, { bg: '#121214', w: 512, h: 700, sizes: [46, 20, 30, 30, 30, 30, 30, 30, 30], spacing: [8], color: '#e6d6bd' });
  sign(g, ['SHAKES', '', 'CHOCOLATE 5.50', 'VANILLA 5.50', 'STRAWBERRY 5.50', 'COOKIES & CREAM 5.75', 'SALTED CARAMEL 5.75'], 0.75, 1.0, [18.3, y0 + 2.15, 10.04], Math.PI, { bg: '#121214', w: 512, h: 700, sizes: [46, 20, 30, 30, 30, 30, 30], spacing: [8], color: '#e6d6bd' });
  // merch shelves with LED
  for (let k = 0; k < 3; k++) { box(g, 17.0, 17.35, y0 + 0.9 + k * 0.5, y0 + 0.94 + k * 0.5, 6.9, 8.4, M.black); ledStrip(g, 17.33, 17.35, y0 + 0.885 + k * 0.5, 6.9, 8.4); for (let i = 0; i < 4; i++) box(g, 17.05, 17.25, y0 + 0.94 + k * 0.5, y0 + 1.12 + k * 0.5, 7.0 + i * 0.36, 7.2 + i * 0.36, i % 2 ? M.ledWhite : M.copper); }
    for (let i = 0; i < 3; i++) pendant(g, 18.4 + i * 0.6, 8.7, y1);
  plantPot(g, 21.6, y0, 9.75, 1.2);
  light(g, 19.5, y1 - 0.5, 8.3, 0xffcf9a, 5, 7);

  // ---------- PT / PHYSIO (Raum 4) ----------
  box(g, 1.0, 2.9, y0 + 0.62, y0 + 0.7, 3.3, 4.0, M.leather); box(g, 1.1, 1.2, y0, y0 + 0.62, 3.4, 3.9, M.black); box(g, 2.7, 2.8, y0, y0 + 0.62, 3.4, 3.9, M.black);
  box(g, 0.3, 0.6, y0, y0 + 2.2, 2.2, 4.8, M.black); // cable column / wall unit
  box(g, 3.6, 6.8, y0, y0 + 0.012, 2.0, 4.9, M.pad);
  sign(g, ['PT · PHYSIO'], 1.6, 0.3, [0.3, y0 + 2.6, 3.5], Math.PI / 2, { bg: null, sizes: [80], spacing: [10], emissive: true, color: '#fff4e2' });
  plantPot(g, 6.5, y0, 4.6, 1.1);
  light(g, 3.5, y1 - 0.4, 3.0, 0xffe0bd, 4.5, 7);
  // accessible WC (existing)
  box(g, -2.0, -1.5, y0, y0 + 0.45, 0.2, 0.75, M.wallWhite);

  // ceiling (dark) — hidden in model view
  const ceil = new THREE.MeshStandardMaterial({ color: 0x141416, roughness: 0.95 });
  box(L.egCeil, -2.47, 22.12, y1, y1 + 0.3, 0, 10.06, ceil);
}
function reformer(g, x, zc, y0) {
  const len = 2.4, w = 0.66, z0 = zc - w / 2, z1 = zc + w / 2;
  box(g, x, x + len, y0 + 0.08, y0 + 0.3, z0, z0 + 0.08, M.black); box(g, x, x + len, y0 + 0.08, y0 + 0.3, z1 - 0.08, z1, M.black);
  for (const xx of [x + 0.05, x + len - 0.1]) box(g, xx, xx + 0.05, y0, y0 + 0.08, z0, z1, M.black);
  box(g, x + 0.7, x + 1.5, y0 + 0.3, y0 + 0.4, z0 + 0.06, z1 - 0.06, M.pad); // carriage
  box(g, x + 0.72, x + 0.85, y0 + 0.4, y0 + 0.55, z0 + 0.1, z0 + 0.2, M.pad); box(g, x + 0.72, x + 0.85, y0 + 0.4, y0 + 0.55, z1 - 0.2, z1 - 0.1, M.pad);
  box(g, x + 1.5, x + 2.3, y0 + 0.28, y0 + 0.3, z0 + 0.1, z1 - 0.1, M.darkSteel); // springs bed
  for (const zz of [z0 + 0.04, z1 - 0.04]) box(g, x + 2.25, x + 2.29, y0 + 0.3, y0 + 0.75, zz - 0.02, zz + 0.02, M.black);
  box(g, x + 2.25, x + 2.29, y0 + 0.73, y0 + 0.77, z0 + 0.02, z1 - 0.02, M.black); // footbar
  box(g, x + 0.02, x + 0.06, y0 + 0.3, y0 + 0.65, zc - 0.02, zc + 0.02, M.black);
  box(g, x + 1.0, x + 1.6, y0 + 0.3, y0 + 0.304, z1 - 0.005, z1, M.copper);
}
function stool(g, x, z, y0) { cyl(g, 0.19, 0.06, [x, y0 + 0.75, z], M.leather); cyl(g, 0.025, 0.72, [x, y0 + 0.36, z], M.black); cyl(g, 0.2, 0.02, [x, y0 + 0.01, z], M.black); }
function roundTable(g, x, z, y0) { cyl(g, 0.32, 0.03, [x, y0 + 0.74, z], M.wallWhite); cyl(g, 0.03, 0.72, [x, y0 + 0.37, z], M.black); cyl(g, 0.22, 0.02, [x, y0 + 0.01, z], M.black); cyl(g, 0.03, 0.06, [x, y0 + 0.79, z], M.ledWarm); stool(g, x + 0.55, z, y0); }
function pendant(g, x, z, y1) { cyl(g, 0.004, 1.3, [x, y1 - 0.65, z], M.black, 'y', 4); cyl(g, 0.06, 0.24, [x, y1 - 1.42, z], M.copper); cyl(g, 0.05, 0.01, [x, y1 - 1.545, z], M.ledWarm); }
function counter(g, x, z, y0) {
  const len = 2.2, d = 0.7, r = d / 2;
  box(g, x + r, x + len - r, y0, y0 + 1.02, z - r, z + r, M.steel);
  cyl(g, r, 1.02, [x + r, y0 + 0.51, z], M.steel, 'y', 32); cyl(g, r, 1.02, [x + len - r, y0 + 0.51, z], M.steel, 'y', 32);
  box(g, x, x + len, y0 + 1.02, y0 + 1.05, z - r, z + r, M.darkSteel);
  sign(g, ['BLUE', 'AND THE', 'BEAR'], 0.75, 0.62, [x + 1.55, y0 + 0.55, z - r - 0.005], Math.PI, { bg: null, sizes: [120, 70, 120], weights: [400, 400, 400], spacing: [24, 12, 24], color: '#202022' });
  box(g, x + 0.9, x + 1.45, y0 + 1.05, y0 + 1.45, z + 0.05, z + 0.32, M.orange); // espresso machine
  box(g, x + 1.55, x + 1.7, y0 + 1.05, y0 + 1.5, z + 0.12, z + 0.27, M.black);
  box(g, x + 0.3, x + 0.65, y0 + 1.05, y0 + 1.3, z - 0.1, z + 0.1, M.black); // POS
  box(g, x - 0.2, x + len + 0.2, y0 + 0.9, y0 + 0.95, z + 0.95, z + 1.3, M.black); ledStrip(g, x - 0.2, x + len + 0.2, y0 + 0.88, z + 0.95, z + 1.3);
  person(g, x + 1.2, z + 0.7, y0, 0xd7d0c6);
  COLL[1].push([x - 0.05, x + len + 0.05, z - r - 0.05, z + r + 0.05]);
}

/* =====================================================================
   STREET + BUILDING ABOVE
   ===================================================================== */
function buildOutside() {
  const g = L.out, y0 = EG;
  box(g, 22.9, 27.5, y0 - 0.3, y0, -12, 22, texMat(base.cobble, [3, 22], { roughness: 0.9 }));
  box(g, 27.5, 46, y0 - 0.35, y0 - 0.12, -12, 22, M.asphalt);
  for (const zz of [5.5, 7.0]) box(g, 30, 46, y0 - 0.12, y0 - 0.1, zz, zz + 0.08, M.darkSteel); // (tram rails, simplified)
  box(g, 27.4, 27.6, y0 - 0.35, y0, -12, 22, M.grey); // kerb
  // light-well grates
  for (const [z0, z1] of [[2.06, 4.94], [6.65, 8.94]]) box(g, 22.9, 24.0, y0 - 0.005, y0 + 0.005, z0, z1, M.darkSteel);
  // black stone shopfront frame + signs
  for (const [z0, z1] of [[-0.6, 2.24], [5.29, 6.6], [9.5, 10.45]]) box(g, 22.9, 23.05, y0, y0 + 4.2, z0, z1, M.facadeStone);
  box(g, 22.9, 23.05, y0 + 3.15, y0 + 4.2, 2.24, 5.29, M.facadeStone); box(g, 22.9, 23.05, y0, y0 + 0.3, 2.24, 5.29, M.facadeStone); box(g, 22.9, 23.05, y0 + 2.6, y0 + 4.2, 6.6, 9.5, M.facadeStone);
  sign(g, ['Blue and The Bear', 'BOUTIQUE REFORMER STUDIO'], 3.4, 1.0, [23.07, y0 + 3.65, 3.75], Math.PI / 2, { bg: null, sizes: [130, 40], weights: [300, 600], spacing: [0, 6], emissive: true, color: '#fff4e2', glow: 30 });
  sign(g, ['BLUE AND THE BEAR'], 2.3, 0.3, [23.07, y0 + 2.9, 8.05], Math.PI / 2, { bg: null, sizes: [80], spacing: [14], emissive: true, color: '#fff4e2', glow: 18 });
  sign(g, ['REFORMER  ·  STRENGTH  ·  COFFEE  ·  SHAKES'], 2.8, 0.18, [22.57, y0 + 0.55, 3.77], Math.PI / 2, { bg: null, w: 1600, h: 100, sizes: [52], spacing: [8], emissive: true, color: '#e8e1d4' });
  // shopfront openings in stone (cut visually: dark recesses)
  // building above: Altbau facade, 4 upper floors
  const top = y0 + 4.2, fh = 3.6;
  box(L.upper, 22.12, 22.9, top, top + fh * 4 + 1.0, -0.8, 13.5, texMat(base.plaster, [4, 4], {}));
  for (let f = 0; f < 4; f++) for (let k = 0; k < 6; k++) {
    const zc = -0.1 + k * 2.3, yb = top + f * fh + 0.9;
    box(L.upper, 22.88, 22.95, yb, yb + 2.0, zc, zc + 1.2, new THREE.MeshStandardMaterial({ color: (f + k) % 3 ? 0x1f262e : 0xd9a85f, emissive: (f + k) % 3 ? 0x000000 : 0x6b4a1e, roughness: 0.3 }));
    box(L.upper, 22.9, 23.02, yb - 0.08, yb, zc - 0.1, zc + 1.3, M.wallWhite);
  }
  box(L.upper, 22.95, 23.15, top - 0.05, top + 0.15, -0.8, 13.5, M.wallWhite); // cornice
  // street lights + opposite side glow
  for (const z of [12]) { cyl(g, 0.06, 5.5, [27.0, y0 + 2.75, z], M.black, 'y', 8); const l = new THREE.PointLight(0xffd9a0, 18, 16, 1.6); l.position.set(26.6, y0 + 5.4, z); g.add(l); cyl(g, 0.18, 0.2, [26.6, y0 + 5.45, z], M.ledWarm); }
  box(L.upper, 46, 47, y0 - 0.3, y0 + 18, -14, 24, new THREE.MeshStandardMaterial({ color: 0x2a2620, emissive: 0x1a140c, roughness: 1 }));
  // outside collision (stay on sidewalk / street)
  COLL[1].push([22.12, 22.9, -12, 0], [22.12, 22.9, 10.45, 22], [45, 46, -12, 22], [22.9, 46, -12.5, -12], [22.9, 46, 22, 22.5]);
}

buildKG(); buildEG(); buildOutside();

/* =====================================================================
   CONTROLS: walk (first person) + model (orbit)
   ===================================================================== */
const orbit = new OrbitControls(camera, renderer.domElement); orbit.enableDamping = true; orbit.enabled = false;
const player = { x: 31, z: 4.0, y: EG, yaw: Math.PI / 2 - 0.25, pitch: 0, onStair: false };
let mode = 'walk';
const keys = {};
window.addEventListener('keydown', (e) => { keys[e.key.toLowerCase()] = true; });
window.addEventListener('keyup', (e) => { keys[e.key.toLowerCase()] = false; });

// drag to look
let drag = null;
renderer.domElement.addEventListener('pointerdown', (e) => { if (mode !== 'walk') return; drag = { x: e.clientX, y: e.clientY, yaw: player.yaw, pitch: player.pitch }; renderer.domElement.setPointerCapture(e.pointerId); });
renderer.domElement.addEventListener('pointermove', (e) => { if (!drag) return; player.yaw = drag.yaw - (e.clientX - drag.x) * 0.004; player.pitch = Math.max(-1.2, Math.min(1.2, drag.pitch - (e.clientY - drag.y) * 0.004)); });
renderer.domElement.addEventListener('pointerup', () => { drag = null; });
renderer.domElement.addEventListener('wheel', (e) => { if (mode === 'walk') { tryMove(-Math.sign(e.deltaY) * 0.5, 0); } }, { passive: true });

// on-screen pad (mobile)
const pad = {};
document.querySelectorAll('[data-move]').forEach((b) => {
  const k = b.dataset.move;
  const on = (e) => { e.preventDefault(); pad[k] = true; }, off = () => { pad[k] = false; };
  b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointerleave', off); b.addEventListener('pointercancel', off);
});

const R = 0.22;
function blocked(x, z, lvl) {
  for (const [x0, x1, z0, z1] of COLL[lvl]) if (x > x0 - R && x < x1 + R && z > z0 - R && z < z1 + R) return true;
  return false;
}
const inStairZone = (x, z) => x > 2.76 && x < 6.4 && z > 0 && z < 1.19;
function tryMove(fwd, side) {
  const dx = Math.sin(player.yaw) * -fwd + Math.cos(player.yaw) * side;
  const dz = Math.cos(player.yaw) * -fwd - Math.sin(player.yaw) * side;
  // axis-separated for wall sliding
  for (const [mx, mz] of [[dx, 0], [0, dz]]) {
    let nx = player.x + mx, nz = player.z + mz;
    const lvl = player.y > 1.4 ? 1 : 0;
    if (player.onStair) {
      nz = Math.max(0.3, Math.min(0.9, nz));
      if (nx >= 6.4) { player.onStair = false; player.y = 0; }
      else if (nx <= 2.76) { player.onStair = false; player.y = EG; }
      else player.y = EG * (6.4 - nx) / 3.64;
      player.x = nx; player.z = nz; continue;
    }
    if (inStairZone(nx, nz)) {
      if ((lvl === 0 && player.x >= 6.3) || (lvl === 1 && player.x <= 2.86)) { player.onStair = true; player.x = nx; player.z = Math.max(0.3, Math.min(0.9, nz)); player.y = EG * (6.4 - nx) / 3.64; }
      continue;
    }
    if (lvl === 1 && nx > 2.76 && nx < 6.99 && nz < 1.32) continue; // stair hole on ground floor
    if (!blocked(nx, nz, lvl)) { player.x = nx; player.z = nz; }
  }
}

// ---------- stations (guided tour) ----------
const STATIONS = [
  { id: 'rua', t: '1 · Street — façade', p: [30.5, EG, 4.2], look: [22.5, EG + 2.4, 6.0], concept: ['1cd0ea04'], real: ['fdd2bfb3', '04300945'], note: 'Shop window (2.98 m) on the right, recessed entrance on the left — same as the real façade. Neon sign as in the render.' },
  { id: 'cafe', t: '2 · Entrance · Café', p: [21.4, EG, 7.4], look: [18.6, EG + 1.4, 9.4], concept: ['d8fad3a2', 'fee896b8'], real: ['02f5c6f9', '4e1ea8a6'], note: 'Stainless counter (2.2 m) in room 1 (5.12 × 4.09 m), menu boards, merch shelves. The existing kitchen behind it works as back-of-house.' },
  { id: 'lounge', t: '3 · Window lounge', p: [21.6, EG, 5.0], look: [19.0, EG + 1.2, 1.2], concept: ['5f696730', '89b3af27'], real: ['04300945'], note: 'Leather bench, round tables and a window bar behind the Friedrichstraße shop window.' },
  { id: 'reformer', t: '4 · Reformer studio (12)', p: [18.4, EG, 3.4], look: [8.0, EG + 1.0, 2.2], concept: ['3841ad4a'], real: ['37dc4fee'], note: 'Rooms 2 + 3 form one open space of ~14.5 m. 3 rows × 4 = 12 reformers along the exposed brick wall with warm LED, as in the render and the site photo.' },
  { id: 'pt', t: '5 · PT / Physio', p: [6.3, EG, 4.4], look: [1.0, EG + 1.0, 3.0], concept: [], real: ['v39', 'ff959844', 'db0b13fc'], note: 'Room 4 (6.79 × 4.99 m): treatment table + cable column, doors to the courtyard. The stair down to HYROBX runs along the brick wall.' },
  { id: 'escada', t: '6 · Stairs → HYROBX', p: [1.9, EG, 0.65], look: [6.4, 1.3, 0.65], concept: ['522976c3'], real: ['v35'], note: 'Existing stair 4.20 × 1.19 m (16 steps, 2.87 m): concrete steps between white walls, black door at the top next to the brick (video). Narrower than in the render: one person at a time.' },
  { id: 'forca', t: '7 · HYROBX — Strength', p: [15.4, 0, 3.9], look: [22.2, 1.3, 3.2], concept: ['0ce33225'], real: ['84baac68', 'v9'], note: 'Storage room 2 (7.25 × 4.99 m), black walls and ceiling for a dark strength look. Logo on the façade wall under the high window — like the circled render. 2 racks with built-in cable towers (BLK BOX-style) + platforms, 4 barbells, dumbbells, benches, storage rack (kettlebells, slam balls), 4 jump boxes, 4 heavy sandbags 20–50 kg, live screen. Blue figures = 4 people of a 12-person class (3 zones × 4). Option: open the wall to the hybrid room (checkbox in the panel).' },
  { id: 'hybrid', t: '8 · HYROBX — Hybrid (3+3+3)', p: [17.4, 0, 12.2], look: [21.0, 0.9, 6.3], concept: ['694dd872'], real: ['bd540d17', 'v2'], note: 'Plant room (6.91 × 5.64 m ≈ 39 m²): 10 machines in 3 scenarios (buttons in the panel): A = 4 curved treadmills + 2 RowErg + 2 SkiErg + 2 Assault bike · Middle = 2 treadmills + 2 BikeErg + the same 6 · B = 2 StrengthErg + 2 BikeErg + the same 6 (no treadmills). Yellow = free zone behind each treadmill. In a 12-person class only 4 people are here at a time (~10 m² each) — comfortable, with spare machines. Live screen on the façade wall shows all cameras.' },
  { id: 'vest', t: '9 · Turf corridor · Lockers', p: [7.4, 0, 2.6], look: [14.3, 1.0, 1.0], concept: [], real: ['v13', 'v23', '2f1ad41f', '153961f7'], note: 'The dead corridor space becomes a 6.5 × 1.5 m turf lane (sled push/pull, lunges, carries) that leads straight into the strength room, with a screen at the end. 1.9 m walkway stays free as escape route. Lockers moved to the bay by the changing rooms. Women’s changing in the existing toilets, men’s in the staff changing room (already has a shower).' },
];
function goStation(s) {
  setMode('walk');
  player.x = s.p[0]; player.y = s.p[1]; player.z = s.p[2]; player.onStair = inStairZone(player.x, player.z);
  const dx = s.look[0] - s.p[0], dz = s.look[2] - s.p[2], dy = s.look[1] - (s.p[1] + EYE);
  player.yaw = Math.atan2(-dx, -dz);
  player.pitch = Math.atan2(dy, Math.hypot(dx, dz));
  showStation(s);
}
const $ = (id) => document.getElementById(id);
function showStation(s) {
  document.querySelectorAll('.st').forEach((b) => b.classList.toggle('on', b.dataset.id === s.id));
  $('st-title').textContent = s.t; $('st-note').textContent = s.note;
  const imgs = [...s.concept.map((i) => [i, 'Concept (your render)']), ...s.real.map((i) => [i, 'Site photo today'])];
  $('st-imgs').innerHTML = imgs.map(([i, c]) => `<figure><img src="${IMGS[i]}" alt=""><figcaption>${c}</figcaption></figure>`).join('') || '<div class="muted">No reference image for this spot.</div>';
}
const list = $('stations');
STATIONS.forEach((s) => { const b = document.createElement('button'); b.className = 'st'; b.dataset.id = s.id; b.textContent = s.t; b.onclick = () => goStation(s); list.appendChild(b); });

function setMode(m) {
  mode = m; orbit.enabled = m === 'model';
  L.egCeil.visible = m === 'walk'; L.upper.visible = m === 'walk'; L.kgCeil.visible = m === 'walk';
  L.eg.visible = m === 'walk' || !$('cut').checked;
  $('m-walk').classList.toggle('on', m === 'walk'); $('m-model').classList.toggle('on', m === 'model');
  document.body.classList.toggle('model', m === 'model');
  hemi.intensity = m === 'model' ? 1.6 : 0.45;
  if (m === 'model') { camera.position.set(2, 17, 20); orbit.target.set(11, 0.5, 5.5); orbit.update(); }
}
$('m-walk').onclick = () => goStation(STATIONS[0]);
$('m-model').onclick = () => setMode('model');
$('cut').onchange = () => { L.eg.visible = mode === 'walk' || !$('cut').checked; };
$('toggle').onclick = () => document.body.classList.toggle('collapsed');
const wb = base.whiteBrick = TEX.whiteBrick();
let today = false;
function setToday(v) {
  today = v;
  L.kgEquip.visible = !v; L.kgToday.visible = v;
  const cols = v ? [0xf0eee8, 0xf0eee8, 0xe6e3dc] : [0xd6cfc3, 0xcbc4b8, 0xe0dcd4];
  [K.dark, K.anth, K.grey].forEach((m, i) => { m.color.setHex(cols[i]); m.map = wb; m.needsUpdate = true; });
  M.vault.color.setHex(v ? 0xd8d4cb : 0xebe7df);
  $('s-today').classList.toggle('on', v); $('s-proj').classList.toggle('on', !v);
}
function setWall(open) {
  L.kgWallOpt.visible = !open; L.kgBeam.visible = open; L.strOpt.visible = !open;
  for (const c of OPTCOLL) { const i = COLL[0].indexOf(c); if (open && i >= 0) COLL[0].splice(i, 1); if (!open && i < 0) COLL[0].push(c); }
}
$('wall').onchange = (e) => setWall(e.target.checked);
window.__wall = setWall;
function setScenario(k) { L.scA.visible = k === 'A'; L.scM.visible = k === 'M'; L.scB.visible = k === 'B'; document.querySelectorAll('[data-sc]').forEach((b) => b.classList.toggle('on', b.dataset.sc === k)); }
document.querySelectorAll('[data-sc]').forEach((b) => { b.onclick = () => setScenario(b.dataset.sc); });
window.__scenario = setScenario;
setToday(false);
$('s-today').onclick = () => setToday(true); $('s-proj').onclick = () => setToday(false);
window.__today = setToday;

// ---------- loop ----------
const clock = new THREE.Clock();
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (mode === 'walk') {
    const sp = (keys.shift ? 3.2 : 1.7) * dt;
    const f = (keys.w || keys.arrowup || pad.f ? 1 : 0) - (keys.s || keys.arrowdown || pad.b ? 1 : 0);
    const r = (keys.d || pad.r ? 1 : 0) - (keys.a || pad.l ? 1 : 0);
    const turn = (keys.arrowright || pad.tr ? 1 : 0) - (keys.arrowleft || pad.tl ? 1 : 0);
    player.yaw -= turn * 1.6 * dt;
    if (f || r) tryMove(f * sp, r * sp);
    camera.position.set(player.x, player.y + EYE, player.z);
    const dir = new THREE.Vector3(-Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), -Math.cos(player.yaw) * Math.cos(player.pitch));
    camera.lookAt(camera.position.clone().add(dir));
    const lvl = player.onStair ? 'Stairs' : player.y > 1.4 ? (player.x > 22.9 ? 'Street' : 'Ground floor · Blue and The Bear') : 'Basement · HYROBX';
    $('where').textContent = lvl;
  } else { orbit.update(); $('where').textContent = 'Model'; }
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(frame);
window.addEventListener('resize', () => { camera.aspect = app.clientWidth / app.clientHeight; camera.updateProjectionMatrix(); renderer.setSize(app.clientWidth, app.clientHeight); });
goStation(STATIONS[0]);
window.__go = (i) => goStation(STATIONS[i]); window.__mode = setMode;
