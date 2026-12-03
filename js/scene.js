/* =====================================================================
   Habchi Express – 3D scroll scene (Three.js, placeholder geometry).
   Everything is a pure function of scroll progress p (0..1):
   update(p) poses every object, so reverse scrolling is exact.
   Each object is its own named THREE.Group (named after its asset slot)
   so a GLB can replace it later – see loadSlot().
   ===================================================================== */
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

/* ---------- tiny math helpers ---------- */
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (p, a, b) => clamp01((p - a) / (b - a));
const smooth = (t) => t * t * (3 - 2 * t);
const inOut = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const outCubic = (t) => 1 - Math.pow(1 - t, 3);
const outBack = (t) => { const c = 1.5; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); };
const outBounce = (t) => {
  const n = 7.5625, d = 2.75;
  if (t < 1 / d) return n * t * t;
  if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
  if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
  return n * (t -= 2.625 / d) * t + 0.984375;
};

/* ---------- palette ---------- */
const C = {
  white: 0xf7f8fb, wall: 0xffffff, wood: 0xdcc09a, woodDark: 0xb98f60, cardboard: 0xc9975b, tape: 0xe6c99a,
  grass: 0x93c97f, soil: 0xcdb892, road: 0x8e949d, roadLine: 0xffffff, roof: 0xb15a43, glass: 0x9ec3ee,
  glassDark: 0x35507c, blue: 0x1e5bd8, steel: 0xb9c2cf, dark: 0x2a3140, stone: 0x3d4655, leaf: 0x6fb36a, leaf2: 0x58a05b,
  trunk: 0x8a6a4a, sofa: 0xa9b8d0, fabric: 0xdfe6f2,
};
const mat = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });
const M = {
  wall: mat(C.wall), white: mat(C.white), wood: mat(C.wood), woodDark: mat(C.woodDark), card: mat(C.cardboard),
  tape: mat(C.tape), grass: mat(C.grass), soil: mat(C.soil), road: mat(C.road, { roughness: 0.95 }),
  line: mat(C.roadLine), roof: mat(C.roof), glass: mat(C.glass, { roughness: 0.25, metalness: 0.1 }),
  glassDark: mat(C.glassDark, { roughness: 0.3 }), blue: mat(C.blue, { roughness: 0.55 }),
  steel: mat(C.steel, { roughness: 0.5, metalness: 0.2 }), dark: mat(C.dark), stone: mat(C.stone, { roughness: 0.6 }),
  leaf: mat(C.leaf, { flatShading: true }), leaf2: mat(C.leaf2, { flatShading: true }), trunk: mat(C.trunk),
  sofa: mat(C.sofa), fabric: mat(C.fabric), alu: mat(0xdde3ea, { roughness: 0.45, metalness: 0.15 }),
};
const WRAP = new THREE.MeshStandardMaterial({ color: 0xeaf3ff, transparent: true, opacity: 0.38, roughness: 0.15, depthWrite: false });

/* ---------- mesh helpers ---------- */
function box(w, h, d, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function cyl(rt, rb, h, material, x = 0, y = 0, z = 0, parent, seg = 16) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function group(name, parent) { const g = new THREE.Group(); g.name = name; if (parent) parent.add(g); return g; }

/* =====================================================================
   Model loader – ONE function. Tries the GLB in its slot, falls back to
   the placeholder shape when the file is missing or broken.
   ===================================================================== */
const gltfLoader = new GLTFLoader();
function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
}
export async function loadSlot(slot, url, makePlaceholder) {
  const placeholder = makePlaceholder();
  placeholder.name = slot;
  placeholder.userData.slot = slot;
  placeholder.userData.source = 'placeholder';
  if (!url) return placeholder;
  try {
    const gltf = await withTimeout(gltfLoader.loadAsync(url), 8000);
    const model = gltf.scene;
    model.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // auto-fit scale + ground alignment to the placeholder's footprint
    const pb = new THREE.Box3().setFromObject(placeholder);
    const mb = new THREE.Box3().setFromObject(model);
    const ps = pb.getSize(new THREE.Vector3()), ms = mb.getSize(new THREE.Vector3());
    const s = Math.max(ps.x, ps.y, ps.z) / Math.max(ms.x, ms.y, ms.z, 1e-6);
    model.scale.multiplyScalar(s);
    const mb2 = new THREE.Box3().setFromObject(model);
    const pc = pb.getCenter(new THREE.Vector3()), mc = mb2.getCenter(new THREE.Vector3());
    model.position.x += pc.x - mc.x; model.position.z += pc.z - mc.z; model.position.y += pb.min.y - mb2.min.y;
    const g = new THREE.Group();
    g.name = slot; g.userData.slot = slot; g.userData.source = 'glb';
    g.userData.placeholder = placeholder; // kept as fallback
    g.add(model);
    return g;
  } catch (e) {
    return placeholder;
  }
}

/* =====================================================================
   Placeholder factories (one group per slot)
   ===================================================================== */
function makeBox() {
  const g = group('moving-box-model');
  box(0.5, 0.4, 0.4, M.card, 0, 0.2, 0, g);
  box(0.12, 0.012, 0.402, M.tape, 0, 0.402, 0, g);
  return g;
}
function makeSofa() {
  const g = group('sofa-model');
  box(1.5, 0.28, 0.7, M.sofa, 0, 0.2, 0, g);                 // seat
  box(1.5, 0.45, 0.2, M.sofa, 0, 0.5, -0.25, g);             // back
  box(0.18, 0.4, 0.7, M.sofa, -0.66, 0.4, 0, g);             // arms
  box(0.18, 0.4, 0.7, M.sofa, 0.66, 0.4, 0, g);
  box(1.12, 0.08, 0.5, M.fabric, 0, 0.38, 0.05, g);          // cushion
  [-0.62, 0.62].forEach((x) => [-0.28, 0.28].forEach((z) => box(0.06, 0.08, 0.06, M.woodDark, x, 0.03, z, g)));
  return g;
}
function makeChair() {
  const g = group('chair');
  box(0.45, 0.05, 0.45, M.wood, 0, 0.45, 0, g);
  box(0.45, 0.5, 0.05, M.wood, 0, 0.72, -0.2, g);
  [-0.19, 0.19].forEach((x) => [-0.19, 0.19].forEach((z) => box(0.04, 0.45, 0.04, M.woodDark, x, 0.22, z, g)));
  return g;
}
function makeLamp() {
  const g = group('lamp');
  cyl(0.14, 0.16, 0.04, M.dark, 0, 0.02, 0, g);
  cyl(0.02, 0.02, 1.0, M.steel, 0, 0.5, 0, g);
  const shade = cyl(0.12, 0.2, 0.28, mat(0xfff3d6, { emissive: 0xffe8b0, emissiveIntensity: 0.25 }), 0, 1.1, 0, g, 20);
  shade.castShadow = false;
  return g;
}
function makeMattress() {
  const g = group('mattress');
  box(1.1, 0.2, 1.7, mat(0xeef2f8), 0, 0.1, 0, g);
  box(1.11, 0.04, 1.71, M.blue, 0, 0.1, 0, g);
  return g;
}
function makePlant() {
  const g = group('plant');
  cyl(0.16, 0.12, 0.24, M.white, 0, 0.12, 0, g);
  const l = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 0), M.leaf2); l.position.y = 0.5; l.castShadow = true; g.add(l);
  return g;
}

/* Van (faces +x, left side = -z faces the house). */
function textTexture(text, w = 1024, h = 256, color = '#1E5BD8') {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '800 118px Manrope, Inter, system-ui, Arial, sans-serif';
  ctx.fillText(text, w / 2, h / 2 + 6);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
/* rounded box: rounded in the XY plane, extruded along Z (small bevel) */
function rbox(w, h, d, r, material, x = 0, y = 0, z = 0, parent) {
  const sh = roundedRect(w - 0.04, h - 0.04, Math.min(r, (w - 0.04) / 2, (h - 0.04) / 2));
  const geo = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, d - 0.04), bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02, bevelSegments: 2, curveSegments: 6 });
  geo.translate(0, 0, -(d - 0.04) / 2);
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true;
  if (parent) parent.add(m);
  return m;
}
function rod(x1, y1, z1, x2, y2, z2, r, material, parent) {
  const a = new THREE.Vector3(x1, y1, z1), b = new THREE.Vector3(x2, y2, z2), len = a.distanceTo(b);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 8), material);
  m.position.copy(a).add(b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
  m.castShadow = true; if (parent) parent.add(m); return m;
}
const M2 = {
  rubber: mat(0x1c2029, { roughness: 0.95 }), glassV: mat(0x27406b, { roughness: 0.12, metalness: 0.3 }),
  chrome: mat(0xe9edf3, { roughness: 0.4, metalness: 0.2 }), vanWhite: mat(0xfafbfd, { roughness: 0.42, metalness: 0.05 }),
  seam: mat(0xc3cad6, { roughness: 0.8 }), lampW: mat(0xfff6d8, { emissive: 0xffeeb0, emissiveIntensity: 0.5 }),
  lampR: mat(0xd94a3a, { emissive: 0x8a1a10, emissiveIntensity: 0.4 }), lampO: mat(0xf0a020, { emissive: 0x9a5a00, emissiveIntensity: 0.3 }),
  blueGloss: mat(0x1e5bd8, { roughness: 0.35, metalness: 0.15 }),
};
function logoTexture(w = 1024, h = 256) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d'); ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = '#1E5BD8';
  const r = 34, s = 188, x = 14, y = (h - s) / 2;      // brand mark: rounded square with H
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + s, y, x + s, y + s, r); ctx.arcTo(x + s, y + s, x, y + s, r); ctx.arcTo(x, y + s, x, y, r); ctx.arcTo(x, y, x + s, y, r); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.font = '800 150px Manrope, Inter, Arial, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('H', x + s / 2, h / 2 + 8);
  ctx.fillStyle = '#1E5BD8'; ctx.textAlign = 'left'; ctx.font = '800 104px Manrope, Inter, Arial, sans-serif'; ctx.fillText('Habchi', x + s + 26, h / 2 - 34);
  ctx.font = '700 104px Manrope, Inter, Arial, sans-serif'; ctx.fillStyle = '#0E2A5C'; ctx.fillText('Express', x + s + 26, h / 2 + 62);
  const t = new THREE.CanvasTexture(ctx.canvas); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
function makeVan() {
  const g = group('van-model');
  // body: side profile with softened corners, extruded with a bevel
  const P = new THREE.Shape();
  P.moveTo(-1.84, 0.4); P.lineTo(1.46, 0.4); P.quadraticCurveTo(1.58, 0.42, 1.58, 0.56); P.lineTo(1.58, 0.84); P.quadraticCurveTo(1.57, 0.96, 1.46, 1.0);
  P.lineTo(1.3, 1.03); P.lineTo(0.9, 1.72); P.quadraticCurveTo(0.84, 1.88, 0.68, 1.9); P.lineTo(-1.74, 1.9); P.quadraticCurveTo(-1.86, 1.89, -1.87, 1.76); P.lineTo(-1.87, 0.5); P.quadraticCurveTo(-1.87, 0.4, -1.84, 0.4);
  const bg = new THREE.ExtrudeGeometry(P, { depth: 1.46, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 8 });
  bg.translate(0, 0, -0.73);
  const body = new THREE.Mesh(bg, M2.vanWhite); body.castShadow = true; body.receiveShadow = true; g.add(body);
  // underbody + bumpers
  box(3.3, 0.16, 1.4, M.dark, -0.1, 0.42, 0, g);
  rbox(0.16, 0.2, 1.58, 0.06, M2.chrome, 1.62, 0.52, 0, g);
  rbox(0.14, 0.2, 1.58, 0.05, M.dark, -1.9, 0.55, 0, g);
  box(0.02, 0.05, 0.9, M.dark, 1.585, 0.9, 0, g);                          // front grille
  box(0.02, 0.18, 0.9, M.dark, 1.592, 0.74, 0, g);
  // brand mark on the nose
  const noseMark = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.09), new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true }));
  noseMark.rotation.y = Math.PI / 2; noseMark.position.set(1.596, 0.9, 0); g.add(noseMark);
  // glazing: raked windscreen + side windows with frames
  const ws = rbox(0.04, 0.8, 1.3, 0.04, M2.glassV, 1.09, 1.38, 0, g); ws.rotation.z = 0.52;
  [-1, 1].forEach((sd) => {
    const sw = new THREE.Shape(); sw.moveTo(0.56, 1.1); sw.lineTo(1.2, 1.1); sw.lineTo(0.95, 1.66); sw.lineTo(0.62, 1.66); sw.closePath();
    const wg = new THREE.Mesh(new THREE.ExtrudeGeometry(sw, { depth: 0.03, bevelEnabled: false }), M2.glassV);
    wg.position.z = sd > 0 ? 0.785 : -0.815; g.add(wg);
    // cab door seams + handle
    box(0.012, 0.62, 0.012, M2.seam, 0.5, 0.82, sd * 0.79, g); box(0.012, 0.62, 0.012, M2.seam, 1.24, 0.82, sd * 0.79, g);
    box(0.012, 0.012, 0.012, M2.seam, 0.88, 1.12, sd * 0.79, g);
    box(0.14, 0.03, 0.04, M2.chrome, 0.62, 1.0, sd * 0.8, g);
    // wing mirror
    rod(1.1, 1.3, sd * 0.74, 1.14, 1.34, sd * 0.9, 0.012, M.dark, g);
    rbox(0.07, 0.2, 0.05, 0.025, M.dark, 1.14, 1.32, sd * 0.93, g);
    // wheel arch trims + fuel/side marker
    [[-1.1], [1.0]].forEach(([x]) => { const arch = cyl(0.41, 0.41, 0.03, M.dark, x, 0.32, sd * 0.78, g, 24); arch.rotation.x = Math.PI / 2; });
    // lower blue band (both sides)
    rbox(2.75, 0.13, 0.03, 0.03, M2.blueGloss, -0.35, 0.66, sd * 0.785, g);
    box(0.4, 0.13, 0.03, M2.blueGloss, 1.28, 0.66, sd * 0.785, g);
  });
  // lettering/logo: big on the road side (+z), smaller beside the loading opening on the house side (-z)
  const labelR = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 0.5), new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true }));
  labelR.position.set(-0.55, 1.25, 0.8); g.add(labelR);
  const labelL = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.275), new THREE.MeshBasicMaterial({ map: logoTexture(), transparent: true }));
  labelL.position.set(-0.28, 1.22, -0.8); labelL.rotation.y = Math.PI; g.add(labelL);
  // loading opening (house side) with a frame and a lit interior
  const door = box(0.85, 0.95, 0.03, M.dark, -1.3, 1.12, -0.79, g); door.name = 'van-door';
  box(0.9, 0.04, 0.05, M2.chrome, -1.3, 0.62, -0.8, g); box(0.9, 0.03, 0.05, M2.seam, -1.3, 1.62, -0.8, g);
  box(0.04, 1.0, 0.05, M2.seam, -1.76, 1.12, -0.8, g); box(0.04, 1.0, 0.05, M2.seam, -0.84, 1.12, -0.8, g);
  // lights
  [-1, 1].forEach((sd) => {
    rbox(0.05, 0.13, 0.26, 0.04, M2.lampW, 1.6, 0.9, sd * 0.56, g);
    rbox(0.05, 0.05, 0.14, 0.02, M2.lampO, 1.6, 0.78, sd * 0.7, g);
    rbox(0.05, 0.3, 0.1, 0.03, M2.lampR, -1.9, 0.98, sd * 0.68, g);
    rbox(0.05, 0.14, 0.12, 0.03, M2.lampR, -1.92, 0.62, sd * 0.62, g);
  });
  box(0.02, 0.1, 0.34, M2.chrome, -1.93, 0.5, 0, g);                       // rear step / plate area
  box(0.012, 1.3, 0.012, M2.seam, -1.885, 1.2, 0, g);                        // rear door split
  // roof: rails + the stowed aluminium ladder (the lift's ladder is on the van roof too)
  [-0.34, 0.34].forEach((sd) => { box(2.5, 0.04, 0.04, M2.chrome, -0.6, 1.99, sd, g); [-1.6, -0.3, 0.9].forEach((x) => box(0.05, 0.1, 0.05, M2.chrome, x, 1.95, sd, g)); });
  for (let i = 0; i < 9; i++) box(0.03, 0.03, 0.74, M2.chrome, -1.65 + i * 0.3, 2.02, 0, g);
  box(0.28, 0.07, 0.5, M2.blueGloss, 0.2, 1.93, 0, g);                       // roof beacon base
  // wheels
  g.userData.wheels = [];
  [[-1.1, 0.78], [-1.1, -0.78], [1.0, 0.78], [1.0, -0.78]].forEach(([x, z]) => {
    const w = group('wheel', g); w.position.set(x, 0.32, z);
    const tire = cyl(0.32, 0.32, 0.22, M2.rubber, 0, 0, 0, w, 28); tire.rotation.x = Math.PI / 2;
    const rim = cyl(0.2, 0.2, 0.235, M2.chrome, 0, 0, 0, w, 18); rim.rotation.x = Math.PI / 2;
    const cap = cyl(0.07, 0.07, 0.25, M.dark, 0, 0, 0, w, 10); cap.rotation.x = Math.PI / 2;
    for (let i = 0; i < 5; i++) { const sp = box(0.04, 0.34, 0.24, M2.chrome, 0, 0, 0, w); sp.rotation.z = (i * Math.PI) / 5; }
    g.userData.wheels.push(w);
  });
  return g;
}

/* Furniture lift on a trailer. Named nodes (mast, upper, outrigger*, platform) are what the
   timeline animates; a GLB can provide nodes with the same names. */
function makeLift() {
  // Modelled on the real Habchi Express lift: wheeled dark chassis with cable winch drums, long silver ladder
  // with a bright blue centre track, extending upper section and a flat silver grid carriage platform.
  const g = group('furniture-lift-model');
  const azure = mat(0x1c74d9, { roughness: 0.4, metalness: 0.2 });
  const silver = mat(0xdfe5ec, { roughness: 0.45, metalness: 0.15 });
  const steelDark = mat(0x3a4150, { roughness: 0.6, metalness: 0.4 });
  const trailer = group('trailer', g);
  // chassis frame + deck
  box(1.9, 0.1, 0.62, steelDark, 0, 0.3, 0, trailer);
  box(1.7, 0.05, 0.84, silver, -0.05, 0.38, 0, trailer);
  [-1, 1].forEach((sd) => {
    box(1.8, 0.08, 0.06, steelDark, 0, 0.32, sd * 0.4, trailer);
    // twin wheels per side with dark mudguard
    [-0.28, 0.0].forEach((wx) => {
      const w = group('wheel', trailer); w.position.set(wx - 0.1, 0.22, sd * 0.5);
      const t = cyl(0.22, 0.22, 0.12, M2.rubber, 0, 0, 0, w, 22); t.rotation.x = Math.PI / 2;
      const h = cyl(0.11, 0.11, 0.13, M2.chrome, 0, 0, 0, w, 12); h.rotation.x = Math.PI / 2;
    });
    rbox(0.8, 0.05, 0.2, 0.025, steelDark, -0.24, 0.47, sd * 0.5, trailer);
    rbox(0.04, 0.1, 0.12, 0.02, M2.lampR, -0.96, 0.4, sd * 0.3, trailer);
  });
  // winch: two cable drums + motor box at the foot of the ladder
  [-0.2, 0.2].forEach((dx) => {
    const d = cyl(0.13, 0.13, 0.26, silver, dx, 0.66, -0.12, trailer, 18); d.rotation.z = Math.PI / 2;
    [-0.14, 0.14].forEach((fx) => { const f = cyl(0.16, 0.16, 0.02, steelDark, dx + fx * 0.1 * 0 + (dx < 0 ? -0.14 : 0.14) * (fx < 0 ? -1 : 1), 0.66, -0.12, trailer, 18); f.rotation.z = Math.PI / 2; });
  });
  box(0.7, 0.14, 0.2, steelDark, 0, 0.58, 0.2, trailer);
  box(0.3, 0.18, 0.14, azure, 0.55, 0.6, 0.2, trailer);                      // control box
  // A-frame drawbar + hitch
  rod(0.85, 0.3, -0.28, 1.55, 0.3, 0, 0.035, steelDark, trailer); rod(0.85, 0.3, 0.28, 1.55, 0.3, 0, 0.035, steelDark, trailer);
  box(0.12, 0.06, 0.1, steelDark, 1.6, 0.3, 0, trailer);
  // outriggers: sideways arm + leg + foot pad (leg lifts when stowed)
  g.userData.outriggers = [];
  [[-0.75, -1], [-0.75, 1], [0.75, -1], [0.75, 1]].forEach(([x, s], i) => {
    const o = group('outrigger' + i, trailer); o.position.set(x, 0.3, s * 0.45);
    box(0.07, 0.07, 0.5, silver, 0, 0.0, s * 0.25, o);                       // arm out to the side
    box(0.07, 0.38, 0.07, silver, 0, -0.19, s * 0.5, o); box(0.26, 0.035, 0.26, steelDark, 0, -0.39, s * 0.5, o);
    g.userData.outriggers.push(o);
  });
  // mast: origin at its base, points +Y
  const pivot = group('mast', g); pivot.position.set(0, 0.45, 0);
  const lower = group('lower', pivot);
  [-0.4, 0.4].forEach((x) => { box(0.08, 2.4, 0.1, silver, x, 1.2, 0, lower); box(0.02, 2.4, 0.11, steelDark, x * 0.99, 1.2, 0, lower); });
  for (let i = 0; i < 8; i++) {
    box(0.8, 0.04, 0.06, silver, 0, 0.15 + i * 0.3, 0, lower);
    if (i < 7) rod(-0.38, 0.18 + i * 0.3, 0, 0.38, 0.42 + i * 0.3, 0, 0.011, silver, lower);
  }
  box(0.3, 2.4, 0.07, azure, 0, 1.2, 0.09, lower);                           // centre track (blue)
  const upper = group('upper', pivot); upper.position.z = 0.12;
  box(0.3, 2.4, 0.09, azure, 0, 1.2, 0, upper); box(0.34, 2.4, 0.02, silver, 0, 1.2, 0.05, upper);
  [-0.15, 0.15].forEach((x) => box(0.03, 2.4, 0.11, azure, x, 1.2, 0, upper));
  for (let i = 0; i < 8; i++) box(0.62, 0.035, 0.05, silver, 0, 0.15 + i * 0.3, -0.04, upper);
  box(0.7, 0.07, 0.12, steelDark, 0, 2.42, 0, upper);
  const pul = cyl(0.07, 0.07, 0.1, M2.chrome, 0, 2.38, 0.08, upper, 14); pul.rotation.z = Math.PI / 2;
  // carriage platform: origin = deck top centre – flat silver grid with a low frame
  const platform = group('platform', g);
  box(1.0, 0.04, 0.85, silver, 0, -0.02, 0, platform);
  for (let i = -3; i <= 3; i++) box(0.012, 0.05, 0.85, steelDark, i * 0.14, -0.02, 0, platform);
  for (let j = -2; j <= 2; j++) box(1.0, 0.05, 0.012, steelDark, 0, -0.02, j * 0.17, platform);
  [[-0.5, 0], [0.5, 0]].forEach(([x]) => box(0.03, 0.12, 0.85, silver, x, 0.04, 0, platform));
  box(1.03, 0.12, 0.03, silver, 0, 0.04, -0.42, platform);
  box(0.76, 0.06, 0.5, steelDark, 0, -0.08, 0.5, platform); box(0.86, 0.1, 0.06, azure, 0, -0.04, 0.72, platform);
  g.userData.parts = { trailer, mast: pivot, upper, platform };
  return g;
}

/* House (also used for house B). origin = centre of footprint at ground. */
const HW = 5, HD = 3.4, H1 = 2.5, SLAB = 0.15, UH = 1.9, SILL = 0.5, WIN = 1.5;
const FLOOR_Y = H1 + SLAB;        // floor top
const WALL_TOP = FLOOR_Y + UH;
function makeHouse() {
  const g = group('house-model');
  // ground storey
  box(HW, H1, HD, M.wall, 0, H1 / 2, 0, g);
  box(HW + 0.1, 0.12, HD + 0.1, M.white, 0, 0.06, 0, g);
  [-1.5, 1.5].forEach((x) => { box(0.9, 0.9, 0.04, M.glass, x, 1.45, HD / 2 + 0.01, g); box(1.0, 0.05, 0.1, M.white, x, 0.95, HD / 2 + 0.05, g); });
  box(0.8, 1.6, 0.05, M.woodDark, 0, 0.8 + 0.12, HD / 2 + 0.01, g);
  box(0.9, 0.06, 0.4, M.white, 0, 1.72, HD / 2 + 0.2, g);
  [-HW / 2 - 0.01, HW / 2 + 0.01].forEach((x) => box(0.04, 0.9, 0.9, M.glass, x, 1.45, 0, g));
  // slab
  box(HW + 0.2, SLAB, HD + 0.2, M.white, 0, H1 + SLAB / 2, 0, g);
  // upper floor (open top; front wall has the lift window)
  const up = group('upper-floor', g);
  box(HW, 0.02, HD, M.wood, 0, FLOOR_Y + 0.01, 0, up).receiveShadow = true;
  box(HW, UH, 0.15, M.wall, 0, FLOOR_Y + UH / 2, -HD / 2 + 0.075, up);                  // back
  box(0.15, UH, HD, M.wall, -HW / 2 + 0.075, FLOOR_Y + UH / 2, 0, up);                   // left
  box(0.15, UH, HD, M.wall, HW / 2 - 0.075, FLOOR_Y + UH / 2, 0, up);                    // right
  const fz = HD / 2 - 0.075, sideW = (HW - WIN) / 2;
  box(sideW, UH, 0.15, M.wall, -(WIN / 2 + sideW / 2), FLOOR_Y + UH / 2, fz, up);        // front-left
  box(sideW, UH, 0.15, M.wall, (WIN / 2 + sideW / 2), FLOOR_Y + UH / 2, fz, up);         // front-right
  box(WIN, SILL, 0.15, M.wall, 0, FLOOR_Y + SILL / 2, fz, up);                           // sill
  box(WIN + 0.2, 0.06, 0.28, M.white, 0, FLOOR_Y + SILL + 0.03, fz + 0.05, up);          // sill ledge
  box(WIN, 0.2, 0.15, M.wall, 0, FLOOR_Y + UH - 0.1, fz, up);                            // lintel
  // roof (own group so it can lift off)
  const roof = group('roof', g);
  const rs = new THREE.Shape(); const ro = 0.35, rh = 1.55;
  rs.moveTo(-HD / 2 - ro, 0); rs.lineTo(HD / 2 + ro, 0); rs.lineTo(0, rh); rs.closePath();
  const rg = new THREE.ExtrudeGeometry(rs, { depth: HW + 0.7, bevelEnabled: false });
  rg.translate(0, 0, -(HW + 0.7) / 2); rg.rotateY(Math.PI / 2);
  const rm = new THREE.Mesh(rg, [M.wall, M.roof]); rm.castShadow = true; rm.receiveShadow = true; roof.add(rm);
  box(0.3, 0.9, 0.3, M.white, 1.5, rh * 0.7, -0.4, roof);                                // chimney
  roof.position.y = WALL_TOP;
  roof.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map(cloneFade) : cloneFade(o.material); });
  g.userData.parts = { roof, upper: up };
  return g;
}
function cloneFade(m) { const c = m.clone(); c.transparent = true; c.opacity = 1; return c; }

/* Kitchen: named steps so a GLB set can supply nodes with the same names. */
const KITCHEN_STEPS = ['base_cabinets', 'countertop', 'wall_cabinets', 'sink', 'hob', 'appliances'];
function makeKitchen() {
  const g = group('kitchen-module-set');
  const front = mat(0xf4f6fa, { roughness: 0.6 });
  const handle = M.steel;
  const zb = -HD / 2 + 0.15 + 0.3;                       // base cabinet centre z (against back wall)
  const y0 = FLOOR_Y;
  const step = (n) => group(n, g);
  const base = step('base_cabinets');
  [-1.75, -0.65, 0.45].forEach((x, i) => {
    const c = group('base' + i, base);
    box(1.08, 0.75, 0.6, front, x, y0 + 0.375, zb, c);
    box(1.0, 0.02, 0.01, M.dark, x, y0 + 0.6, zb + 0.305, c);
    cyl(0.012, 0.012, 0.5, handle, x, y0 + 0.5, zb + 0.34, c, 8).rotation.z = Math.PI / 2;
  });
  box(1.08, 0.08, 0.02, M.dark, -0.6, y0 + 0.04, zb + 0.31, base);   // plinth shadow line
  const top = step('countertop');
  box(3.3, 0.06, 0.66, M.stone, -0.65, y0 + 0.78, zb + 0.02, top);
  box(3.3, 0.35, 0.02, mat(0xe9eef6), -0.65, y0 + 0.98, -HD / 2 + 0.17, top);          // splash back
  const wall = step('wall_cabinets');
  [-1.75, -0.65].forEach((x, i) => {
    const c = group('wall' + i, wall);
    box(1.08, 0.62, 0.36, front, x, y0 + 1.5, -HD / 2 + 0.15 + 0.18, c);
    cyl(0.012, 0.012, 0.3, handle, x, y0 + 1.25, -HD / 2 + 0.15 + 0.38, c, 8).rotation.z = Math.PI / 2;
  });
  const sink = step('sink');
  box(0.62, 0.02, 0.4, M.steel, -0.65, y0 + 0.81, zb + 0.04, sink);
  box(0.5, 0.025, 0.3, M.dark, -0.65, y0 + 0.812, zb + 0.04, sink);
  cyl(0.02, 0.02, 0.3, M.steel, -0.65, y0 + 0.97, zb - 0.24, sink, 8);
  const spout = box(0.03, 0.03, 0.2, M.steel, -0.65, y0 + 1.11, zb - 0.15, sink);
  const hob = step('hob');
  box(0.62, 0.015, 0.5, M.dark, 0.45, y0 + 0.81, zb + 0.02, hob);
  [[-0.13, -0.1], [0.13, -0.1], [-0.13, 0.11], [0.13, 0.11]].forEach(([dx, dz]) =>
    cyl(0.08, 0.08, 0.004, mat(0x59627a), 0.45 + dx, y0 + 0.82, zb + 0.02 + dz, hob, 20));
  const app = step('appliances');
  box(0.8, 1.7, 0.66, mat(0xe3e8f0, { metalness: 0.2, roughness: 0.4 }), 1.62, y0 + 0.85, zb + 0.03, app);  // fridge
  box(0.02, 0.5, 0.02, handle, 1.2, y0 + 1.2, zb + 0.38, app);
  box(0.72, 0.4, 0.02, M.dark, 0.45, y0 + 0.38, zb + 0.32, app);                                           // oven door
  box(0.5, 0.02, 0.02, handle, 0.45, y0 + 0.55, zb + 0.34, app);
  box(0.7, 0.18, 0.5, M.steel, 0.45, y0 + 1.55, -HD / 2 + 0.15 + 0.25, app);                                // hood
  box(0.28, 0.26, 0.28, M.steel, 0.45, y0 + 1.77, -HD / 2 + 0.15 + 0.16, app);
  return g;
}

/* Trees: shared geometry, sway in the idle loop. */
function makeTree(scale = 1, tone = 0) {
  const g = group('tree');
  cyl(0.1, 0.14, 0.7, M.trunk, 0, 0.35, 0, g, 8);
  const mm = tone ? M.leaf2 : M.leaf;
  const a = new THREE.Mesh(TREE_GEO.a, mm); a.position.y = 1.0; a.castShadow = true; g.add(a);
  const b = new THREE.Mesh(TREE_GEO.b, mm); b.position.y = 1.55; b.castShadow = true; g.add(b);
  g.scale.setScalar(scale);
  return g;
}
const TREE_GEO = { a: new THREE.ConeGeometry(0.6, 1.1, 7), b: new THREE.ConeGeometry(0.42, 0.9, 7) };

/* Road ribbon along a curve. */
function ribbon(curve, width, y, material, { n = 240, dash = 0, offset = 0 } = {}) {
  const pos = [], nor = [], idx = [];
  const at = (t) => {
    const p = curve.getPointAt(t), tg = curve.getTangentAt(t);
    const l = Math.hypot(tg.x, tg.z) || 1, nx = -tg.z / l, nz = tg.x / l;
    const cx = p.x + nx * offset, cz = p.z + nz * offset;
    return [[cx + nx * width / 2, cz + nz * width / 2], [cx - nx * width / 2, cz - nz * width / 2]];
  };
  let prev = at(0), v = 0;
  for (let i = 1; i <= n; i++) {
    const cur = at(i / n);
    if (!dash || Math.floor((i - 1) / dash) % 2 === 0) {
      [prev[0], prev[1], cur[0], cur[1]].forEach((q) => { pos.push(q[0], y, q[1]); nor.push(0, 1, 0); });
      idx.push(v, v + 2, v + 1, v + 1, v + 2, v + 3); v += 4;
    }
    prev = cur;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  geo.setIndex(idx);
  const m = new THREE.Mesh(geo, material); m.receiveShadow = true;
  return m;
}

function roundedRect(w, d, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -d / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + d - r); s.quadraticCurveTo(x + w, y + d, x + w - r, y + d);
  s.lineTo(x + r, y + d); s.quadraticCurveTo(x, y + d, x, y + d - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

function softShadowTexture() {
  const cv = document.createElement('canvas'); cv.width = cv.height = 128;
  const ctx = cv.getContext('2d'), gr = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  gr.addColorStop(0, 'rgba(20,40,90,0.35)'); gr.addColorStop(1, 'rgba(20,40,90,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 128, 128);
  const t = new THREE.CanvasTexture(cv); return t;
}
function sweepTexture() {
  const cv = document.createElement('canvas'); cv.width = 256; cv.height = 8;
  const ctx = cv.getContext('2d'), gr = ctx.createLinearGradient(0, 0, 256, 0);
  gr.addColorStop(0, 'rgba(80,140,255,0)'); gr.addColorStop(0.5, 'rgba(120,175,255,1)'); gr.addColorStop(1, 'rgba(80,140,255,0)');
  ctx.fillStyle = gr; ctx.fillRect(0, 0, 256, 8);
  return new THREE.CanvasTexture(cv);
}

/* =====================================================================
   World layout
   ===================================================================== */
const XA = -4, XB = 12, HZ = -1;           // house centres (x) and z
const ROAD_Z = 4.1, VAN_PARK_OFF = 1.3;   // van centre sits 1.3 right of the window axis
const TILE = { x0: -19, x1: 23, z0: -6.5, z1: 9 };

/* camera key frames: p, target, offset (camera = target + offset*k) */
const KF = [
  { p: 0.00, t: [-4.2, 1.9, -0.5], o: [3.0, 6.5, 22.0] },
  { p: 0.15, t: [-4.0, 2.2, -0.5], o: [2.0, 7.5, 19.0] },
  { p: 0.30, t: [-4.0, 2.9, -0.6], o: [0.2, 12.0, 10.0] },
  { p: 0.37, t: [-2.8, 2.0, 2.0], o: [4.0, 6.0, 17.0] },
  { p: 0.48, t: [-3.4, 2.4, 2.2], o: [-4.5, 9.0, 11.5] },
  { p: 0.55, t: [-2.5, 1.8, 2.5], o: [3.0, 7.0, 16.0] },
  { p: 0.70, t: [12.0, 3.0, 0.0], o: [0.5, 11.0, 13.0] },
  { p: 0.80, t: [12.0, 3.5, -1.6], o: [0.4, 4.6, 7.4] },
  { p: 0.90, t: [12.0, 3.4, -1.2], o: [0.4, 6.0, 9.6] },
  { p: 1.00, t: [8.0, 1.8, 0.5], o: [4.0, 11.5, 30.0] },
];

export async function createScene({ canvas, models = {}, mobile = false }) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: !mobile, alpha: true, powerPreference: 'high-performance', preserveDrawingBuffer: false });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, 0.5, 200);

  /* lights – soft daylight */
  scene.add(new THREE.HemisphereLight(0xffffff, 0xe3ebf7, 1.55));
  const sun = new THREE.DirectionalLight(0xfff6e6, 2.1);
  sun.position.set(-6, 20, 14); sun.castShadow = true;
  const sm = mobile ? 1024 : 2048; sun.shadow.mapSize.set(sm, sm);
  Object.assign(sun.shadow.camera, { left: -26, right: 30, top: 16, bottom: -14, near: 1, far: 60 });
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03; sun.shadow.radius = 4;
  sun.target.position.set(4, 0, 0);
  scene.add(sun, sun.target);
  const blueLight = new THREE.PointLight(0x4f86ff, 0, 7, 1.5);
  blueLight.position.set(XB, 4.6, HZ - 1); scene.add(blueLight);

  /* terrain tile + soft contact shadow below */
  const tw = TILE.x1 - TILE.x0, td = TILE.z1 - TILE.z0, tcx = (TILE.x0 + TILE.x1) / 2, tcz = (TILE.z0 + TILE.z1) / 2;
  const terrain = group('terrain', scene);
  const soil = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(tw, td, 1.2), { depth: 0.5, bevelEnabled: false }), M.soil);
  soil.rotation.x = -Math.PI / 2; soil.position.set(tcx, -0.62, tcz); soil.receiveShadow = true; terrain.add(soil);
  const grass = new THREE.Mesh(new THREE.ExtrudeGeometry(roundedRect(tw - 0.1, td - 0.1, 1.15), { depth: 0.12, bevelEnabled: false }), M.grass);
  grass.rotation.x = -Math.PI / 2; grass.position.set(tcx, -0.12, tcz); grass.receiveShadow = true; terrain.add(grass);
  const blob = new THREE.Mesh(new THREE.PlaneGeometry(tw * 1.25, td * 1.9), new THREE.MeshBasicMaterial({ map: softShadowTexture(), transparent: true, depthWrite: false }));
  blob.rotation.x = -Math.PI / 2; blob.position.set(tcx, -1.15, tcz + 0.5); scene.add(blob);

  /* road */
  const curve = new THREE.CatmullRomCurve3([
    [-19, 8.2], [-14.5, 6.6], [-10, 4.6], [-6.5, ROAD_Z], [-2, ROAD_Z], [1.5, ROAD_Z + 0.2], [4.8, 5.4], [8, 5.2],
    [10.5, ROAD_Z + 0.2], [14, ROAD_Z], [18, ROAD_Z], [23, ROAD_Z],
  ].map(([x, z]) => new THREE.Vector3(x, 0, z)), false, 'centripetal');
  curve.arcLengthDivisions = 600;
  const road = group('road', scene);
  road.add(ribbon(curve, 2.1, 0.015, M.road));
  road.add(ribbon(curve, 0.08, 0.025, M.line, { dash: 4 }));
  road.add(ribbon(curve, 0.06, 0.022, M.line, { offset: 0.92 }));
  road.add(ribbon(curve, 0.06, 0.022, M.line, { offset: -0.92 }));
  const uAtX = (x) => { let best = 0, bd = 1e9; for (let i = 0; i <= 600; i++) { const u = i / 600, d = Math.abs(curve.getPointAt(u).x - x); if (d < bd) { bd = d; best = u; } } return best; };
  const U_START = 0.0, U_A = uAtX(XA + VAN_PARK_OFF), U_B = uAtX(XB + VAN_PARK_OFF);

  /* trees */
  const trees = group('trees', scene); const swayers = [];
  [[-11, -2.5, 1.1], [-9.2, -4.8, 0.9], [-8.2, 1.0, 0.8], [-0.6, -4.5, 1.0], [0.5, -1.8, 0.85], [2.8, -4.0, 1.2], [5.6, -2.3, 0.9],
    [7.0, -5.2, 1.1], [16.6, -3.6, 1.05], [17.8, 0.2, 0.9], [15.8, -5.2, 0.9], [20.2, -3.4, 1.15], [-14, -3.2, 1.0], [8.2, 2.2, 0.75], [3.4, 0.4, 0.7]].forEach(([x, z, s], i) => {
    const t = makeTree(s, i % 2); t.position.set(x, 0, z); t.userData.phase = i * 1.7; trees.add(t); swayers.push(t);
  });

  /* ---------- load all slots (GLB first, placeholder as fallback) ---------- */
  const [houseT, vanT, liftT, boxT, sofaT, kitchenT] = await Promise.all([
    loadSlot('house-model', models['house-model'], makeHouse),
    loadSlot('van-model', models['van-model'], makeVan),
    loadSlot('furniture-lift-model', models['furniture-lift-model'], makeLift),
    loadSlot('moving-box-model', models['moving-box-model'], makeBox),
    loadSlot('sofa-model', models['sofa-model'], makeSofa),
    loadSlot('kitchen-module-set', models['kitchen-module-set'], makeKitchen),
  ]);
  const slotSources = Object.fromEntries([houseT, vanT, liftT, boxT, sofaT, kitchenT].map((o) => [o.name, o.userData.source]));

  /* houses – the same slot, two instances */
  const houseA = houseT.clone(true); houseA.position.set(XA, 0, HZ); houseA.name = 'house-a'; scene.add(houseA);
  const houseB = houseT.clone(true); houseB.position.set(XB, 0, HZ); houseB.name = 'house-b'; scene.add(houseB);
  // clone() shares materials – give house B and A their own roof materials so each can fade
  const roofOf = (h) => h.getObjectByName('roof');
  [houseA, houseB].forEach((h) => { const r = roofOf(h); if (r) r.traverse((o) => { if (o.isMesh) o.material = Array.isArray(o.material) ? o.material.map((m) => m.clone()) : o.material.clone(); }); });
  const roofA = roofOf(houseA), roofB = roofOf(houseB);
  const roofRest = WALL_TOP;

  /* van + lift */
  const van = vanT; scene.add(van);
  const lift = liftT; scene.add(lift);
  const L = lift.userData.parts || {
    trailer: lift.getObjectByName('trailer'), mast: lift.getObjectByName('mast'),
    upper: lift.getObjectByName('upper'), platform: lift.getObjectByName('platform'),
  };
  const outriggers = lift.userData.outriggers || [0, 1, 2, 3].map((i) => lift.getObjectByName('outrigger' + i)).filter(Boolean);
  // platform not provided by a GLB → add a simple one
  if (!L.platform) { const pf = makeLift().userData.parts.platform; pf.name = 'platform'; lift.add(pf); L.platform = pf; }

  /* geometry of the deployed lift */
  const T_DECK = new THREE.Vector3(XA, 3.25, 1.15);       // deck top centre at the window
  const trailerSide = new THREE.Vector3(XA, 0, 2.7);       // trailer centre while working
  const PIV = new THREE.Vector3(0, 0.45, 0);
  const deckOffZ = -0.5;
  const dy = T_DECK.y - PIV.y, dz = T_DECK.z - deckOffZ - trailerSide.z;       // from pivot to rail point
  const phi = Math.atan2(-dz, dy);                                             // tilt toward -z
  const S_TOP = Math.hypot(dy, dz), S_BOT = 0.55;
  const qDeployed = new THREE.Quaternion().setFromEuler(new THREE.Euler(-phi, 0, 0));
  const qStowed = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, 1.5));
  const UPPER_EXT = Math.max(0, S_TOP + 0.35 - 2.4);
  const tmpDir = new THREE.Vector3();

  /* furniture: items on house A's upper floor (positions relative to house A) */
  const ROOM_Y = FLOOR_Y + 0.02;
  const ITEMS = [];
  const addItem = (obj, rest, rot = [0, 0, 0], wrap = null, flat = [0, 0, 0]) => {
    obj.position.set(XA + rest[0], rest[1], HZ + rest[2]); obj.rotation.set(...rot);
    scene.add(obj);
    let wr = null;
    if (wrap) { wr = new THREE.Mesh(new THREE.BoxGeometry(...wrap.size), WRAP); wr.position.set(...wrap.pos); obj.add(wr); }
    ITEMS.push({ obj, rest: obj.position.clone(), restRot: new THREE.Euler(...rot), flat: new THREE.Euler(...flat), wrap: wr });
  };
  // boxes: 6 (shared model), top of the stack goes first
  const bx = 1.55, bz = -0.75, bh = 0.4;
  const boxSpots = [[bx + 0.05, ROOM_Y + bh * 2, bz + 0.05], [bx - 0.5, ROOM_Y + bh, bz], [bx + 0.5, ROOM_Y + bh, bz + 0.05],
    [bx - 0.5, ROOM_Y, bz], [bx + 0.5, ROOM_Y, bz + 0.05], [bx, ROOM_Y, bz + 0.5]];
  boxSpots.forEach((s, i) => addItem(boxT.clone(true), s, [0, (i % 3) * 0.12 - 0.1, 0]));
  addItem(makeChair(), [-0.2, ROOM_Y, -0.9], [0, 0.4, 0]);
  addItem(makeChair(), [0.45, ROOM_Y, 0.15], [0, -0.5, 0]);
  addItem(makeLamp(), [-1.95, ROOM_Y, 0.2]);
  addItem(makeMattress(), [-1.85, ROOM_Y + 0.85, -1.05], [0.0, 0, 1.4], null, [0, 0, 0]);
  addItem(sofaT.clone(true), [-1.0, ROOM_Y, 0.0], [0, 0.0, 0], { size: [1.8, 0.95, 1.0], pos: [0, 0.45, 0] });
  ITEMS.forEach((it) => { it.obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; } }); });
  // item scale on platform (miniature fudge for the big pieces)
  const itemScale = (i) => (i === 10 ? 0.85 : i === 9 ? 0.75 : 1);

  /* house B kitchen + furnishing */
  const kitchen = kitchenT.clone(true); kitchen.position.set(XB, 0, HZ); scene.add(kitchen);
  const kSteps = KITCHEN_STEPS.map((n) => kitchen.getObjectByName(n)).filter(Boolean);
  const kitchenSingle = kSteps.length < 3;   // GLB without named parts → animate as one piece
  const kPieces = kitchenSingle ? [{ node: kitchen, a: 0.72, b: 0.85 }] : [
    { node: kSteps[0], a: 0.72, b: 0.765 }, { node: kSteps[1], a: 0.765, b: 0.79 }, { node: kSteps[2], a: 0.79, b: 0.82 },
    { node: kSteps[3], a: 0.82, b: 0.835 }, { node: kSteps[4], a: 0.835, b: 0.85 }, { node: kSteps[5], a: 0.85, b: 0.87 },
  ].filter((k) => k.node);
  kPieces.forEach((k) => { k.node.userData.rest = k.node.position.clone(); k.node.userData.restScale = k.node.scale.clone(); });

  const decor = [];   // furnishing of house B
  const addDecor = (obj, pos, rotY, a, b, name) => { obj.position.set(XB + pos[0], pos[1], HZ + pos[2]); obj.rotation.y = rotY; obj.name = name; scene.add(obj); decor.push({ obj, rest: obj.position.clone(), a, b }); };
  const rug = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.02, 1.4), mat(0xcfe0fb)); rug.receiveShadow = true;
  addDecor(rug, [-0.9, ROOM_Y + 0.01, 0.55], 0, 0.9, 0.925, 'rug');
  const sofaB = sofaT.clone(true); addDecor(sofaB, [-1.95, ROOM_Y, 0.9], Math.PI / 2, 0.915, 0.945, 'sofa-b');
  const tableB = new THREE.Group(); box(0.9, 0.05, 0.55, M.wood, 0, 0.42, 0, tableB); [[-0.38, -0.2], [0.38, -0.2], [-0.38, 0.2], [0.38, 0.2]].forEach(([x, z]) => box(0.05, 0.4, 0.05, M.woodDark, x, 0.2, z, tableB));
  addDecor(tableB, [0.0, ROOM_Y, 0.6], 0, 0.93, 0.955, 'table-b');
  const chairB1 = makeChair(), chairB2 = makeChair();
  addDecor(chairB1, [-0.1, ROOM_Y, 1.1], Math.PI, 0.94, 0.96, 'chair-b1'); addDecor(chairB2, [0.55, ROOM_Y, 1.1], Math.PI + 0.2, 0.945, 0.965, 'chair-b2');
  addDecor(makeLamp(), [-2.0, ROOM_Y, -0.9], 0, 0.95, 0.97, 'lamp-b');
  addDecor(makePlant(), [2.0, ROOM_Y, 0.9], 0, 0.955, 0.975, 'plant-b');
  decor.forEach((d) => d.obj.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } }));

  /* blue light sweep over the finished kitchen */
  const sweepMat = new THREE.MeshBasicMaterial({ map: sweepTexture(), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, color: 0x9fc4ff });
  const sweep = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.3), sweepMat);
  sweep.position.set(XB, FLOOR_Y + 1.15, -HD / 2 + 0.15 + 0.75); sweep.rotation.y = 0; scene.add(sweep);
  const counterMat = M.stone;

  /* ---------- camera ---------- */
  const camTarget = new THREE.Vector3(), camOff = new THREE.Vector3();
  const vA = new THREE.Vector3(), vB = new THREE.Vector3();
  function sampleKF(p) {
    let i = 0; while (i < KF.length - 2 && p > KF[i + 1].p) i++;
    const a = KF[i], b = KF[i + 1], t = smooth(seg(p, a.p, b.p));
    camTarget.set(lerp(a.t[0], b.t[0], t), lerp(a.t[1], b.t[1], t), lerp(a.t[2], b.t[2], t));
    camOff.set(lerp(a.o[0], b.o[0], t), lerp(a.o[1], b.o[1], t), lerp(a.o[2], b.o[2], t));
  }

  let aspect = 1.78, W = 1, H = 1;
  const vanPos = new THREE.Vector3(), vanTan = new THREE.Vector3();
  
  function update(p) {
    /* ---- van along the curve ---- */
    let u;
    if (p < 0.385) u = lerp(U_START, U_A, outCubic(seg(p, 0.34, 0.385)));
    else if (p < 0.555) u = U_A;
    else if (p < 0.7) u = lerp(U_A, U_B, inOut(seg(p, 0.555, 0.69)));
    else u = lerp(U_B, 0.985, inOut(seg(p, 0.715, 0.79)));
    curve.getPointAt(u, vanPos); curve.getTangentAt(u, vanTan);
    const yaw = Math.atan2(-vanTan.z, vanTan.x);
    van.position.copy(vanPos); van.rotation.y = yaw; van.updateMatrixWorld(true);
    van.visible = u < 0.97; lift.visible = u < 0.97;
    // wheel spin from absolute distance (so reverse is exact)
    const dist = u * curve.getLength();
    (van.userData.wheels || []).forEach((w) => { w.rotation.z = -dist / 0.32; });

    /* ---- trailer pose: hitched behind van <-> beside van ---- */
    const sideLocal = new THREE.Vector3(trailerSide.x - (XA + VAN_PARK_OFF), 0, trailerSide.z - ROAD_Z);
    const hitched = new THREE.Vector3(-3.2, 0, 0);
    const k1 = smooth(seg(p, 0.385, 0.40));            // unhitch: sideways, then forward
    const k2 = smooth(seg(p, 0.525, 0.55));            // re-hitch (reverse of the above)
    const un = k1 * (1 - k2);
    const lx = lerp(hitched.x, sideLocal.x, smooth(seg(un, 0.45, 1)));
    const lz = lerp(hitched.z, sideLocal.z, smooth(seg(un, 0, 0.55)));
    const c = Math.cos(yaw), s = Math.sin(yaw);
    lift.position.set(vanPos.x + lx * c + lz * s, 0, vanPos.z - lx * s + lz * c);
    lift.rotation.y = yaw;

    /* ---- lift rig ---- */
    const raise = smooth(seg(p, 0.40, 0.415)) * (1 - smooth(seg(p, 0.5125, 0.525)));   // mast up / down
    const ext = smooth(seg(p, 0.415, 0.43)) * (1 - smooth(seg(p, 0.5, 0.5125)));       // rail extension
    if (L.mast) { L.mast.quaternion.slerpQuaternions(qStowed, qDeployed, raise); L.mast.position.copy(PIV); }
    if (L.upper) L.upper.position.y = ext * UPPER_EXT;
    outriggers.forEach((o) => { o.position.y = lerp(0.3 + 0.28, 0.3, raise); o.scale.z = lerp(0.2, 1, raise); });
    // transfer cycles
    const T0 = 0.43, T1 = 0.525, n = ITEMS.length, w = (T1 - T0) / n;
    const tt = clamp01((p - T0) / (T1 - T0));
    const cyc = Math.min(n - 1, Math.floor(tt * n)), uu = tt * n - cyc;
    let h; // 0 bottom .. 1 top
    if (tt <= 0) h = 1; else if (tt >= 1) h = 1;
    else if (uu < 0.2) h = 1; else if (uu < 0.65) h = 1 - smooth((uu - 0.2) / 0.45); else if (uu < 0.8) h = 0; else h = smooth((uu - 0.8) / 0.2);
    const sPlat = lerp(S_BOT, lerp(S_BOT, S_TOP, h), raise);
    tmpDir.set(0, 1, 0); if (L.mast) tmpDir.applyQuaternion(L.mast.quaternion);
    L.platform.position.set(PIV.x + tmpDir.x * sPlat, PIV.y + tmpDir.y * sPlat, PIV.z + tmpDir.z * sPlat + deckOffZ * raise);
    // platform is a child of the lift group → deck world pos:
    lift.updateMatrixWorld(true);
    const deckWorld = new THREE.Vector3(); L.platform.getWorldPosition(deckWorld);

    /* ---- house A roof + "packing" drop-in ---- */
    const roofT = smooth(seg(p, 0.17, 0.27));
    if (roofA) { roofA.position.set(0, roofRest + roofT * 7, -roofT * 2.5); roofA.rotation.x = -roofT * 0.35; setFade(roofA, 1 - smooth(seg(p, 0.2, 0.27))); }

    const itemsPhase = p;
    ITEMS.forEach((it, i) => {
      const o = it.obj;
      const dropA = 0.205 + i * 0.008, dropB = dropA + 0.05;
      const dt = seg(itemsPhase, dropA, dropB);
      const startP = T0 + i * w;
      const localU = (p - startP) / w;
      if (p < dropA) { o.visible = false; return; }
      o.visible = true;
      if (localU <= 0) {          // resting in the room (with drop-in bounce)
        const drop = (1 - outBounce(dt)) * 1.4;
        o.position.set(it.rest.x, it.rest.y + drop, it.rest.z); o.rotation.copy(it.restRot); o.scale.setScalar(lerp(0.4, 1, smooth(seg(dt, 0, 0.3))));
        if (it.wrap) it.wrap.visible = true;
        return;
      }
      if (localU >= 1) { o.visible = false; return; }
      const sc = itemScale(i);
      const deckPos = deckWorld.clone();
      const e1 = smooth(seg(localU, 0, 0.2));
      if (localU < 0.2) {          // room → platform at the window
        o.position.lerpVectors(it.rest, deckPos, e1); o.position.y += Math.sin(Math.PI * e1) * 0.7;
        o.rotation.set(lerp(it.restRot.x, it.flat.x, e1), lerp(it.restRot.y, 0, e1), lerp(it.restRot.z, it.flat.z, e1));
        o.scale.setScalar(lerp(1, sc, e1));
      } else if (localU < 0.65) {  // ride down
        o.position.copy(deckPos); o.rotation.set(it.flat.x, 0, it.flat.z); o.scale.setScalar(sc);
      } else {                     // hop into the van
        const e2 = smooth(seg(localU, 0.65, 0.8));
        const door = new THREE.Vector3(-1.35, 1.1, -0.45); van.localToWorld(door);
        o.position.lerpVectors(deckPos, door, e2); o.position.y += Math.sin(Math.PI * e2) * 0.5;
        o.rotation.set(it.flat.x, 0, it.flat.z); o.scale.setScalar(lerp(sc, 0.15, smooth(seg(e2, 0.55, 1))));
        if (localU > 0.8) o.visible = false;
      }
    });

    /* ---- house B: roof lifts, kitchen builds, blue sweep, furnishing ---- */
    const roofBT = smooth(seg(p, 0.655, 0.72));
    if (roofB) { roofB.position.set(0, roofRest + roofBT * 7, -roofBT * 2.5); roofB.rotation.x = -roofBT * 0.35; setFade(roofB, 1 - smooth(seg(p, 0.675, 0.72))); }
    kPieces.forEach((k) => {
      const t = seg(p, k.a, k.b), nd = k.node;
      if (t <= 0) { nd.visible = false; return; }
      nd.visible = true;
      const e = outBack(clamp01(t));
      nd.position.set(nd.userData.rest.x, nd.userData.rest.y + (1 - e) * 1.8, nd.userData.rest.z);
      nd.scale.copy(nd.userData.restScale).multiplyScalar(lerp(0.7, 1, e));
    });
    const sw = seg(p, 0.875, 0.915);
    sweep.position.x = XB + lerp(-3.0, 3.0, smooth(sw));
    sweepMat.opacity = Math.sin(Math.PI * sw) * 0.85;
    blueLight.position.x = sweep.position.x; blueLight.intensity = Math.sin(Math.PI * sw) * 9;
    counterMat.emissive.setHex(0x2f63d8); counterMat.emissiveIntensity = Math.sin(Math.PI * sw) * 0.25;
    decor.forEach((d) => {
      const t = seg(p, d.a, d.b);
      if (t <= 0) { d.obj.visible = false; return; }
      d.obj.visible = true;
      const e = outBack(t); d.obj.position.set(d.rest.x, d.rest.y + (1 - e) * 1.2, d.rest.z); d.obj.scale.setScalar(lerp(0.5, 1, e));
    });

    /* ---- camera ---- */
    sampleKF(p);
    const follow = smooth(seg(p, 0.55, 0.585)) * (1 - smooth(seg(p, 0.675, 0.7)));
    if (follow > 0) {
      vB.set(vanPos.x + 1.2, 1.8, vanPos.z - 1.2);
      camTarget.lerp(vB, follow * 0.92);
      camOff.lerp(vA.set(-1.0, 4.2, 9.5), follow * 0.7);
    }
    let k = aspect >= 1.5 ? 1 : Math.pow(1.5 / aspect, 0.72);
    if (aspect < 1.5) k *= lerp(1, 0.66, smooth(seg(p, 0.7, 0.76)) * (1 - smooth(seg(p, 0.93, 0.98))));   // portrait: move in on the kitchen
    camera.position.copy(camTarget).addScaledVector(camOff, k);
    camera.lookAt(camTarget);
    // desktop: hero text on the left → push the scene right at the start; mobile: lift scene above caption
    const shiftX = mobile ? 0 : lerp(-0.16, -0.05, smooth(seg(p, 0, 0.2)));
    const shiftY = mobile ? lerp(0.0, 0.1, smooth(seg(p, 0.0, 0.15))) : 0.03;
    camera.setViewOffset(W, H, shiftX * W, shiftY * H, W, H);
    camera.updateProjectionMatrix();
  }
  function setFade(group3, o) {
    group3.traverse((m) => { if (m.isMesh) (Array.isArray(m.material) ? m.material : [m.material]).forEach((mm) => { mm.opacity = o; mm.transparent = o < 0.999; }); });
    group3.visible = o > 0.01;
  }

  /* ---------- sizing, loop ---------- */
  function resize(w, h, dpr) {
    W = Math.max(1, w); H = Math.max(1, h); aspect = W / H;
    renderer.setPixelRatio(dpr || Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2));
    renderer.setSize(W, H, false);
    camera.aspect = aspect; camera.fov = aspect < 0.8 ? 38 : 32; camera.updateProjectionMatrix();
  }
  let progress = 0, running = false, raf = 0;
  const clock = new THREE.Clock();
  function frame() {
    if (!running) return;
    const t = clock.getElapsedTime();
    swayers.forEach((tr) => { tr.rotation.z = Math.sin(t * 1.3 + tr.userData.phase) * 0.035; tr.rotation.x = Math.cos(t * 1.1 + tr.userData.phase) * 0.02; });
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  function setProgress(p) { progress = clamp01(p); update(progress); if (!running) renderer.render(scene, camera); }
  function start() { if (running) return; running = true; clock.start(); raf = requestAnimationFrame(frame); }
  function stop() { running = false; cancelAnimationFrame(raf); }
  function snapshot(p, w, h) {   // render one still state to a data URL (reduced-motion mode)
    const oldW = W, oldH = H; resize(w, h, 1); update(p);
    renderer.setClearColor(0xf1f5fb, 1); renderer.render(scene, camera);
    const url = canvas.toDataURL('image/jpeg', 0.88); renderer.setClearColor(0x000000, 0); resize(oldW, oldH); update(progress); return url;
  }
  function dispose() { stop(); renderer.dispose(); renderer.forceContextLoss(); }

  resize(canvas.clientWidth || 800, canvas.clientHeight || 600);
  update(0);
  renderer.render(scene, camera);
  return { setProgress, resize, start, stop, snapshot, dispose, slotSources, renderer };
}
