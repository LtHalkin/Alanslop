import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeMeshes } from './merge.js';

// Procedural, rigged fighters built from sculpted lathe profiles.
// Facing +Z, feet at y=0. The character's right side is -X.

const JOINTS = ['sp', 'nk', 'uL', 'lL', 'uR', 'lR', 'tL', 'sL', 'tR', 'sR'];

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
function hashStr(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ---------- geometry helpers (cached) ----------
const geoCache = new Map();
function cached(key, make) {
  if (!geoCache.has(key)) { const g = make(); g._shared = true; geoCache.set(key, g); }
  return geoCache.get(key);
}
// Smooth lathe from [radius, y] control points (bottom → top). Ends are closed.
function lathe(key, pts, segs = 16, samples = 22) {
  return cached('L' + key, () => {
    const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));
    const p = curve.getPoints(samples).map((v) => new THREE.Vector2(Math.max(0, v.x), v.y));
    p[0].x = 0;
    p[p.length - 1].x = 0;
    const g = new THREE.LatheGeometry(p, segs);
    g.computeVertexNormals();
    return g;
  });
}
// Open lathe (a sleeve/tube), not closed at the ends.
function sleeve(key, pts, segs = 16) {
  return cached('S' + key, () => {
    const curve = new THREE.SplineCurve(pts.map(([r, y]) => new THREE.Vector2(r, y)));
    const g = new THREE.LatheGeometry(curve.getPoints(14), segs);
    g.computeVertexNormals();
    return g;
  });
}
const sphere = (r, ws = 16, hs = 12) => cached(`s${r}_${ws}_${hs}`, () => new THREE.SphereGeometry(r, ws, hs));
const box = (x, y, z) => cached(`b${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z));
const rbox = (x, y, z, r) => cached(`rb${x}_${y}_${z}_${r}`, () => new RoundedBoxGeometry(x, y, z, 3, r));
const capsule = (r, len) => cached(`c${r}_${len}`, () => new THREE.CapsuleGeometry(r, len, 4, 10));
const capLo = (r, len) => cached(`cl${r}_${len}`, () => new THREE.CapsuleGeometry(r, len, 2, 6));

// Head built from front/back/width profiles (y → half-extent), with sculpted bumps.
const HEAD_Y = [0.124, 0.112, 0.09, 0.06, 0.038, 0.012, -0.015, -0.04, -0.062, -0.085, -0.103, -0.116, -0.124];
const HEAD_W = [0.0, 0.05, 0.078, 0.092, 0.096, 0.097, 0.095, 0.088, 0.078, 0.064, 0.045, 0.024, 0.0];
const HEAD_F = [0.0, 0.055, 0.085, 0.1, 0.106, 0.1, 0.1, 0.099, 0.097, 0.094, 0.088, 0.066, 0.0];
const HEAD_K = [0.0, 0.07, 0.098, 0.11, 0.112, 0.112, 0.106, 0.094, 0.075, 0.05, 0.028, 0.012, 0.0];
function crInterp(xs, ys, x) {
  // xs descending
  let i = 0;
  while (i < xs.length - 2 && x < xs[i + 1]) i++;
  const t = (xs[i] - x) / (xs[i] - xs[i + 1]);
  const p0 = ys[Math.max(0, i - 1)], p1 = ys[i], p2 = ys[i + 1], p3 = ys[Math.min(ys.length - 1, i + 2)];
  const t2 = t * t, t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}
const gauss = (d2, s) => Math.exp(-d2 / (2 * s * s));
function headGeometry() {
  return cached('head', () => {
    const g = new THREE.SphereGeometry(1, 40, 30);
    const P = g.attributes.position;
    const top = HEAD_Y[0], bot = HEAD_Y[HEAD_Y.length - 1];
    for (let i = 0; i < P.count; i++) {
      const nx = P.getX(i), ny = P.getY(i), nz = P.getZ(i);
      const th = Math.acos(Math.max(-1, Math.min(1, ny)));
      const y = top - (th / Math.PI) * (top - bot);
      const h = Math.hypot(nx, nz);
      const cx = h > 1e-6 ? nx / h : 0, cz = h > 1e-6 ? nz / h : 0;
      const W = Math.max(0, crInterp(HEAD_Y, HEAD_W, y));
      const D = Math.max(0, crInterp(HEAD_Y, cz > 0 ? HEAD_F : HEAD_K, y));
      // flatter face plane: squircle on the front half
      const fx = cz > 0 ? Math.sign(cx) * Math.pow(Math.abs(cx), 0.85) : cx;
      let x = fx * W, z = cz * D;
      if (cz > 0) {
        const ax = Math.abs(x);
        z -= 0.005 * gauss((ax - 0.036) ** 2 + ((y - 0.012) * 1.4) ** 2, 0.016); // eye sockets
        z += 0.004 * gauss((y - 0.04) ** 2, 0.007) * gauss(ax * ax, 0.05); // brow ridge
        z += 0.006 * gauss((ax - 0.062) ** 2 + (y + 0.018) ** 2, 0.016); // cheekbones
        z += 0.004 * gauss(ax * ax + (y + 0.096) ** 2, 0.016); // chin point
        z -= 0.003 * gauss((ax - 0.05) ** 2 + (y + 0.07) ** 2, 0.014); // under-lip hollow
        x += Math.sign(x) * 0.004 * gauss((ax - 0.07) ** 2, 0.02) * gauss((y + 0.08) ** 2, 0.02) * cz; // jaw angle
      }
      x -= Math.sign(x) * 0.004 * gauss((y - 0.045) ** 2, 0.018) * gauss((cz - 0.45) ** 2, 0.25); // temples
      P.setXYZ(i, x, y, z);
    }
    g.computeVertexNormals();
    return g;
  });
}
const cyl = (r0, r1, h, s = 14, open = false) => cached(`y${r0}_${r1}_${h}_${s}_${open}`, () => new THREE.CylinderGeometry(r0, r1, h, s, 1, open));
const torus = (r, t, a = Math.PI * 2, rs = 8, ts = 20) => cached(`t${r}_${t}_${a}_${rs}_${ts}`, () => new THREE.TorusGeometry(r, t, rs, ts, a));

// ---------- body profiles ----------
const PROFILE = {
  torso: [[0.0, -0.07], [0.125, -0.055], [0.13, 0.02], [0.128, 0.1], [0.142, 0.22], [0.158, 0.33], [0.162, 0.4], [0.15, 0.47], [0.115, 0.525], [0.06, 0.56], [0.0, 0.565]],
  pelvis: [[0.0, -0.13], [0.1, -0.12], [0.142, -0.06], [0.148, 0.0], [0.135, 0.06], [0.0, 0.08]],
  upperArm: [[0.0, -0.3], [0.036, -0.29], [0.041, -0.25], [0.049, -0.17], [0.053, -0.09], [0.058, -0.02], [0.05, 0.03], [0.0, 0.055]],
  foreArm: [[0.0, -0.255], [0.03, -0.25], [0.033, -0.21], [0.042, -0.11], [0.046, -0.05], [0.041, 0.0], [0.0, 0.03]],
  neck: [[0.0, -0.03], [0.062, -0.02], [0.054, 0.04], [0.05, 0.1], [0.0, 0.12]],
  thighSlim: [[0.0, -0.46], [0.056, -0.45], [0.062, -0.4], [0.075, -0.28], [0.087, -0.12], [0.09, -0.02], [0.07, 0.04], [0.0, 0.06]],
  shinSlim: [[0.0, -0.45], [0.046, -0.44], [0.047, -0.36], [0.06, -0.2], [0.064, -0.1], [0.058, -0.01], [0.0, 0.03]],
  thighBaggy: [[0.0, -0.46], [0.078, -0.45], [0.085, -0.4], [0.094, -0.28], [0.102, -0.12], [0.104, -0.02], [0.08, 0.04], [0.0, 0.06]],
  shinBaggy: [[0.0, -0.45], [0.092, -0.44], [0.096, -0.4], [0.082, -0.32], [0.08, -0.2], [0.082, -0.08], [0.078, 0.0], [0.0, 0.03]],
};
const SLEEVE = {
  short: [[0.074, -0.15], [0.072, -0.1], [0.07, -0.03], [0.064, 0.02], [0.03, 0.06]],
  upperLong: [[0.058, -0.3], [0.06, -0.24], [0.066, -0.14], [0.068, -0.05], [0.066, 0.02], [0.03, 0.06]],
  foreLong: [[0.05, -0.235], [0.054, -0.2], [0.056, -0.1], [0.055, -0.02], [0.05, 0.03]],
};

const matCache = new Map();
function mat(color, rough = 0.8, metal = 0, extra = {}) {
  const key = `${color}|${rough}|${metal}|${JSON.stringify(extra)}`;
  if (!matCache.has(key)) {
    const m = new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...extra });
    m._shared = true;
    matCache.set(key, m);
  }
  return matCache.get(key);
}
function shade(hex, k, warm = 0) {
  const c = new THREE.Color(hex);
  c.r = Math.min(1, c.r * k + warm);
  c.g = Math.min(1, c.g * k);
  c.b = Math.min(1, c.b * k);
  return '#' + c.getHexString();
}

function mesh(geo, material, x = 0, y = 0, z = 0, parent) {
  const m = new THREE.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  if (parent) parent.add(m);
  return m;
}

export class Fighter3D {
  constructor(def) {
    this.def = def;
    const rand = rng(hashStr(def.id));
    const B = def.build || 1;
    const root = (this.root = new THREE.Group());
    const body = (this.body = new THREE.Group());
    body.scale.setScalar(def.height || 1);
    root.add(body);

    const skin = mat(def.skin, 0.55);
    const skinDark = mat(shade(def.skin, 0.72, 0.03), 0.6);
    const lipM = mat(shade(def.skin, 0.68, 0.06), 0.45);
    const topType = def.top.type;
    const longSleeve = ['jacket', 'hoodie', 'tracksuit', 'bomber'].includes(topType);
    const shirtless = topType === 'shirtless';
    const leather = topType === 'jacket';
    const top = shirtless ? skin : mat(def.top.color, leather ? 0.38 : 0.88, leather ? 0.15 : 0);
    const topRib = shirtless ? skin : mat(shade(def.top.color, 0.82), 0.95);
    const top2 = def.top.color2 ? mat(def.top.color2, 0.85) : topRib;
    const pants = mat(def.pants.color, 0.92);
    const pantsDark = mat(shade(def.pants.color, 0.75), 0.95);
    const shoeM = mat(def.shoes, 0.5);
    const soleM = mat('#f1f1ee', 0.65);
    const hairM = def.hair?.color ? mat(def.hair.color, 0.85) : null;
    const dark = mat('#0b0b0b', 0.5);
    const white = mat('#f3f1ec', 0.4);
    const gold = mat('#e2bd55', 0.22, 1);
    const metal = mat('#b8b8b8', 0.3, 0.9);
    this.materials = { skin, top, pants };
    const baggy = def.pants.style === 'baggy';

    // ===== hips & legs =====
    const hips = (this.hips = new THREE.Group());
    hips.position.y = 0.94;
    body.add(hips);
    const pelvis = mesh(lathe('pelvis', PROFILE.pelvis), pants, 0, 0.0, 0, hips);
    pelvis.scale.set(1.1 * B, 1, 0.82 * Math.max(0.92, B));
    // waistband + belt
    const wb = mesh(cyl(0.15, 0.152, 0.05, 20, true), pantsDark, 0, 0.055, 0, hips);
    wb.scale.set(1.1 * B, 1, 0.82 * Math.max(0.92, B));
    wb.material = pantsDark;
    for (const sx of [-1, 1]) {
      const bp = mesh(rbox(0.075, 0.08, 0.012, 0.006), pantsDark, 0.065 * sx * B, -0.035, -0.112 * Math.max(0.92, B), hips);
      bp.rotation.x = 0.25;
      bp.rotation.y = 0.25 * sx;
    }
    const fly = mesh(box(0.006, 0.08, 0.006), pantsDark, 0.012, -0.02, 0.118 * Math.max(0.92, B), hips);
    fly.rotation.x = -0.15;
    if (!['hoodie', 'bomber', 'tracksuit'].includes(topType)) {
      for (const a of [-0.55, 0.55, 2.3, -2.3]) mesh(box(0.012, 0.045, 0.006), pantsDark, Math.sin(a) * 0.155 * 1.1 * B, 0.055, Math.cos(a) * 0.155 * 0.82 * Math.max(0.92, B), hips).rotation.y = a;
      const belt = mesh(cyl(0.153, 0.153, 0.035, 20, true), mat('#141414', 0.4, 0.2, { side: THREE.DoubleSide }), 0, 0.055, 0, hips);
      belt.scale.copy(wb.scale);
      mesh(rbox(0.045, 0.035, 0.012, 0.004), metal, 0, 0.055, 0.128 * Math.max(0.92, B) * 0.98, hips);
    }

    const J = (this.j = {});
    const thighGeo = lathe(baggy ? 'thighB' : 'thighS', baggy ? PROFILE.thighBaggy : PROFILE.thighSlim);
    const shinGeo = lathe(baggy ? 'shinB' : 'shinS', baggy ? PROFILE.shinBaggy : PROFILE.shinSlim);
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const thigh = new THREE.Group();
      thigh.position.set(0.094 * sx * B, -0.03, 0);
      hips.add(thigh);
      const th = mesh(thighGeo, pants, 0, 0, 0, thigh);
      th.scale.set(Math.max(0.92, B), 1, Math.max(0.92, B));
      // knee filler
      mesh(sphere(baggy ? 0.083 : 0.058), pants, 0, -0.44, 0.0, thigh);
      if (baggy) {
        // cargo pocket
        const pk = mesh(rbox(0.03, 0.12, 0.1, 0.01), pantsDark, 0.088 * sx * B, -0.24, 0.0, thigh);
        pk.rotation.z = 0.04 * sx;
      } else {
        // seam
        mesh(box(0.004, 0.4, 0.004), pantsDark, 0.084 * sx * B, -0.22, 0, thigh);
      }
      for (let i = 0; i < 2; i++) {
        const kc = mesh(torus(baggy ? 0.08 : 0.062, 0.004, Math.PI * 0.8, 4, 10), pantsDark, 0, -0.39 + i * 0.028, 0, thigh);
        kc.rotation.set(-Math.PI / 2, 0, Math.PI * 0.1 + i * 0.25);
      }
      const shin = new THREE.Group();
      shin.position.y = -0.44;
      thigh.add(shin);
      mesh(shinGeo, pants, 0, 0, 0, shin);
      if (baggy) {
        // fabric stacking over the sneaker
        for (let i = 0; i < 3; i++) {
          const st = mesh(torus(0.082 - i * 0.002, 0.009, Math.PI * 2, 5, 14), pants, 0, -0.41 + i * 0.03, 0, shin);
          st.rotation.set(Math.PI / 2 + (i - 1) * 0.12, 0, 0);
        }
      } else {
        const cuff = mesh(cyl(0.048, 0.05, 0.03, 12, true), pantsDark, 0, -0.425, 0, shin);
        cuff.material = mat(shade(def.pants.color, 0.75), 0.95, 0, { side: THREE.DoubleSide });
      }
      if (def.pants.stripe) {
        const st = mat(def.pants.stripe, 0.8);
        mesh(box(0.012, 0.44, 0.022), st, (baggy ? 0.1 : 0.085) * sx, -0.22, 0, thigh);
        mesh(box(0.012, 0.42, 0.022), st, (baggy ? 0.085 : 0.062) * sx, -0.22, 0, shin);
      }
      // sneaker
      const shoe = new THREE.Group();
      shoe.position.set(0, -0.445, 0.04);
      shin.add(shoe);
      mesh(rbox(0.112, 0.04, 0.285, 0.016), soleM, 0, -0.035, 0.005, shoe);
      mesh(rbox(0.1, 0.075, 0.23, 0.032), shoeM, 0, 0.012, -0.012, shoe);
      const toe = mesh(sphere(0.052, 14, 10), shoeM, 0, -0.006, 0.09, shoe);
      toe.scale.set(1.0, 0.62, 1.15);
      mesh(cyl(0.05, 0.055, 0.05, 14), shoeM, 0, 0.04, -0.05, shoe);
      mesh(torus(0.046, 0.009, Math.PI * 2, 6, 16), soleM, 0, 0.064, -0.05, shoe).rotation.x = Math.PI / 2;
      for (let i = 0; i < 4; i++) mesh(box(0.05, 0.006, 0.008), white, 0, 0.05 - i * 0.004, 0.0 + i * 0.026, shoe).rotation.x = -0.35;
      const shoeAcc = mat(shade(def.shoes, 0.6), 0.5);
      mesh(box(0.004, 0.02, 0.1), shoeAcc, 0.051 * sx, 0.0, -0.02, shoe); // side panel
      const tongue = mesh(rbox(0.05, 0.06, 0.016, 0.006), shoeAcc, 0, 0.065, -0.01, shoe);
      tongue.rotation.x = -0.35;
      mesh(rbox(0.03, 0.05, 0.014, 0.005), shoeAcc, 0, 0.055, -0.128, shoe); // heel tab
      mesh(rbox(0.1, 0.05, 0.05, 0.012), shoeAcc, 0, 0.0, -0.11, shoe); // heel counter
      for (let i = 0; i < 7; i++) mesh(box(0.1, 0.006, 0.01), mat('#9a9a96', 0.9), 0, -0.056, -0.11 + i * 0.036, shoe); // tread
      for (const ex of [-1, 1]) for (let i = 0; i < 4; i++) mesh(cyl(0.004, 0.004, 0.004, 6), metal, ex * 0.03, 0.052 - i * 0.004, 0.0 + i * 0.026, shoe).rotation.x = Math.PI / 2 - 0.35;
      const stitch = mesh(torus(0.05, 0.0015, Math.PI, 3, 12), shoeAcc, 0, -0.01, 0.09, shoe);
      stitch.rotation.x = -Math.PI / 2;
      stitch.scale.set(1.02, 1.17, 1);
      J['t' + side] = thigh;
      J['s' + side] = shin;
    }

    // ===== spine & torso =====
    const sp = new THREE.Group();
    sp.position.y = 0.05;
    hips.add(sp);
    J.sp = sp;
    const tsx = 1.2 * B, tsz = 0.7 * Math.max(0.92, B);
    const inflate = leather || topType === 'bomber' || topType === 'hoodie' ? 1.06 : topType === 'tee' ? 1.025 : 1;
    const torso = mesh(lathe('torso', PROFILE.torso, 20, 26), top, 0, 0, 0, sp);
    torso.scale.set(tsx * inflate, 1, tsz * inflate);
    const front = (y) => {
      // approximate front surface z at height y
      const pts = PROFILE.torso;
      let r = 0.13;
      for (let i = 0; i < pts.length - 1; i++) if (y >= pts[i][1] && y <= pts[i + 1][1]) {
        const t = (y - pts[i][1]) / (pts[i + 1][1] - pts[i][1]);
        r = pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t;
      }
      return r * tsz * inflate;
    };

    if (shirtless) {
      mesh(cyl(0.135, 0.135, 0.045, 20, true), white, 0, 0.0, 0, sp).scale.set(tsx, 1, tsz);
      // chest & ab definition
      for (const sx of [-1, 1]) {
        const pec = mesh(sphere(0.08, 14, 10), skin, 0.068 * sx * B, 0.37, front(0.37) - 0.05, sp);
        pec.scale.set(1.35, 0.62, 0.5);
        for (let r = 0; r < 3; r++) {
          const ab = mesh(sphere(0.028, 10, 8), skin, 0.031 * sx, 0.24 - r * 0.062, front(0.24 - r * 0.062) - 0.019, sp);
          ab.scale.set(1.1, 0.9, 0.42);
        }
      }
      mesh(box(0.004, 0.2, 0.004), skinDark, 0, 0.18, front(0.18) + 0.001, sp);
      mesh(sphere(0.006, 6, 4), skinDark, 0, 0.11, front(0.11) - 0.002, sp);
      if (def.tattoos) {
        const ink = mat('#24160f', 0.9);
        const t1 = mesh(torus(0.045, 0.004, Math.PI * 1.4, 4, 16), ink, -0.07 * B, 0.36, front(0.36) + 0.002, sp);
        t1.rotation.z = 0.8;
        mesh(box(0.11, 0.008, 0.004), ink, 0.0, 0.47, front(0.47) + 0.004, sp);
        const t2 = mesh(box(0.035, 0.07, 0.003), ink, 0.08 * B, 0.2, front(0.2) + 0.002, sp);
        t2.rotation.z = 0.4;
        mesh(box(0.006, 0.16, 0.003), ink, -0.1 * B, 0.15, front(0.15) + 0.002, sp).rotation.z = -0.2;
      }
    } else {
      // hem
      const hem = mesh(cyl(0.132, 0.134, 0.03, 20, true), topRib, 0, -0.035, 0, sp);
      hem.scale.set(tsx * inflate * 1.01, 1, tsz * inflate * 1.01);
      hem.material = topType === 'bomber' ? top2 : topRib;
    }
    if (topType === 'tee') {
      mesh(torus(0.065, 0.012, Math.PI * 2, 6, 18), topRib, 0, 0.545, 0.01, sp).rotation.x = Math.PI / 2 - 0.25;
      if (def.top.print) {
        const pm = mat(def.top.print, 0.9);
        mesh(box(0.15, 0.05, 0.006), pm, 0, 0.385, front(0.385) + 0.004, sp);
        mesh(box(0.09, 0.012, 0.006), pm, 0, 0.345, front(0.345) + 0.004, sp);
      }
    }
    if (leather) {
      const zf = front(0.25);
      // open front showing the shirt underneath
      mesh(box(0.1 * B, 0.48, 0.01), top2, 0, 0.25, zf - 0.002, sp);
      for (const sx of [-1, 1]) {
        mesh(box(0.008, 0.48, 0.012), metal, 0.052 * sx * B, 0.25, zf + 0.002, sp);
        const lapel = mesh(rbox(0.06, 0.2, 0.015, 0.005), top, 0.075 * sx * B, 0.42, front(0.42) + 0.006, sp);
        lapel.rotation.set(-0.15, 0, 0.32 * sx);
        mesh(box(0.06, 0.006, 0.008), metal, 0.1 * sx * B, 0.12, front(0.12) + 0.006, sp).rotation.z = 0.3 * sx;
      }
      const collar = mesh(torus(0.085, 0.024, Math.PI * 1.25, 6, 18), top, 0, 0.53, -0.012, sp);
      collar.rotation.set(Math.PI / 2 - 0.3, 0, Math.PI + Math.PI * 0.375);
    }
    if (topType === 'hoodie') {
      const pk = mesh(rbox(0.2 * B, 0.11, 0.02, 0.008), topRib, 0, 0.11, front(0.11) + 0.002, sp);
      pk.rotation.x = -0.05;
      // hood bunched behind the neck
      const hood = mesh(torus(0.085, 0.045, Math.PI * 2, 8, 18), top, 0, 0.535, -0.025, sp);
      hood.rotation.x = Math.PI / 2 - 0.35;
      hood.scale.set(1.15, 1.05, 1);
      const back = mesh(sphere(0.13, 14, 10), top, 0, 0.5, -0.11, sp);
      back.scale.set(1.15, 0.7, 0.55);
      for (const sx of [-1, 1]) {
        mesh(cyl(0.004, 0.004, 0.14, 5), white, 0.035 * sx, 0.44, front(0.44) + 0.012, sp);
        mesh(cyl(0.006, 0.006, 0.02, 6), metal, 0.035 * sx, 0.365, front(0.365) + 0.012, sp);
      }
    }
    if (topType === 'tracksuit') {
      mesh(box(0.012, 0.52, 0.008), metal, 0, 0.26, front(0.26) + 0.003, sp);
      const col = mesh(cyl(0.08, 0.095, 0.08, 18, true), top, 0, 0.56, 0, sp);
      col.material = mat(def.top.color, 0.88, 0, { side: THREE.DoubleSide });
      for (const sx of [-1, 1]) mesh(box(0.012, 0.4, 0.01), top2, 0.13 * sx * B, 0.25, front(0.25) - 0.03, sp).rotation.y = 0.5 * sx;
    }
    if (topType === 'bomber') {
      mesh(box(0.01, 0.5, 0.008), metal, 0, 0.25, front(0.25) + 0.003, sp);
      const col = mesh(torus(0.078, 0.022, Math.PI * 2, 6, 18), top2, 0, 0.545, 0.005, sp);
      col.rotation.x = Math.PI / 2 - 0.2;
      for (const sx of [-1, 1]) mesh(box(0.012, 0.1, 0.012), top2, 0.12 * sx * B, 0.18, front(0.18) - 0.005, sp).rotation.z = 0.25 * sx;
    }

    // trapezius slope from neck to shoulders + collarbones
    for (const sx of [-1, 1]) {
      const tr = mesh(sphere(0.07, 14, 10), shirtless ? skin : top, 0.085 * sx * B, 0.5, -0.018, sp);
      tr.scale.set(1.55 * B, 0.52, 0.95 * Math.max(0.92, B) * inflate);
      tr.rotation.z = -0.32 * sx;
      if (shirtless) {
        const cl = mesh(capsule(0.0065, 0.07), skin, 0.06 * sx * B, 0.505, front(0.5) - 0.008, sp);
        cl.rotation.z = Math.PI / 2 + 0.18 * sx;
      } else if (topType === 'tee' || topType === 'hoodie' || leather) {
        // shoulder seam
        const sm = mesh(box(0.11 * B, 0.003, 0.004), topRib, 0.12 * sx * B, 0.5, 0.0, sp);
        sm.rotation.z = -0.3 * sx;
      }
    }

    if (def.chain) {
      const ch = mesh(torus(0.1, 0.006, Math.PI * 2, 6, 32), gold, 0, 0.47, 0.035, sp);
      ch.rotation.x = 1.2;
      ch.scale.set(1.05, 1.3, 1);
      const pend = mesh(cyl(0.028, 0.028, 0.008, 18), gold, 0, 0.345, front(0.345) + 0.012, sp);
      pend.rotation.x = Math.PI / 2;
      mesh(sphere(0.012, 10, 8), mat('#bfe9ff', 0.05, 0.3, { emissive: '#1a3a4a' }), 0, 0.345, front(0.345) + 0.02, sp);
    }

    // ===== neck & head =====
    const nk = new THREE.Group();
    nk.position.y = 0.53;
    sp.add(nk);
    J.nk = nk;
    mesh(lathe('neck', PROFILE.neck, 14, 12), skin, 0, -0.01, 0, nk);
    const head = (this.head = new THREE.Group());
    head.position.y = 0.19;
    nk.add(head);
    // one continuous sculpted head: skull, brow, sockets, cheekbones, jaw and chin
    mesh(headGeometry(), skin, 0, 0, 0, head);
    // eyes
    const irisColor = def.eyes || '#2a1a10';
    for (const sx of [-1, 1]) {
      const eye = mesh(sphere(0.016, 12, 10), mat('#ece8e0', 0.25), 0.036 * sx, 0.012, 0.087, head);
      eye.scale.set(1.15, 0.8, 0.6);
      mesh(sphere(0.0085, 10, 8), mat(irisColor, 0.2), 0.036 * sx, 0.012, 0.0965, head);
      mesh(sphere(0.0035, 6, 4), mat('#ffffff', 0.1, 0, { emissive: '#666' }), 0.033 * sx, 0.016, 0.1015, head);
      // upper lid
      const lid = mesh(cached('lid', () => new THREE.SphereGeometry(0.0175, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)), skin, 0.036 * sx, 0.014, 0.088, head);
      lid.scale.set(1.15, 0.7, 0.65);
      const lash = mesh(torus(0.0172, 0.0016, Math.PI, 4, 10), mat('#0a0706', 0.8), 0.036 * sx, 0.0125, 0.092, head);
      lash.scale.set(1.15, 0.75, 0.65);
      const low = mesh(torus(0.016, 0.0022, Math.PI, 4, 10), skinDark, 0.036 * sx, 0.011, 0.091, head);
      low.rotation.z = Math.PI;
      low.scale.set(1.15, 0.55, 0.7);
      // eyebrow
      const eb = mesh(rbox(0.04, 0.008, 0.01, 0.003), mat(def.hair?.color && def.hair.type !== 'bleached' ? def.hair.color : '#1a120c', 0.9), 0.038 * sx, 0.044, 0.104, head);
      eb.rotation.z = -0.12 * sx;
      // ears
      const ear = mesh(sphere(0.026, 10, 8), skin, 0.098 * sx, -0.002, -0.005, head);
      ear.scale.set(0.38, 1, 0.72);
      const earIn = mesh(sphere(0.015, 8, 6), skinDark, 0.103 * sx, -0.002, -0.003, head);
      earIn.scale.set(0.3, 1, 0.6);
      const rim = mesh(torus(0.022, 0.0045, Math.PI * 1.4, 4, 12), skin, 0.1 * sx, 0.002, -0.006, head);
      rim.rotation.set(0, Math.PI / 2, Math.PI * 0.3);
      rim.scale.set(1, 1.15, 1);
      mesh(sphere(0.007, 6, 5), skin, 0.1 * sx, -0.022, 0.004, head); // lobe
    }
    // nose
    const bridge = mesh(rbox(0.022, 0.05, 0.028, 0.009), skin, 0, -0.005, 0.1, head);
    bridge.rotation.x = -0.28;
    const tip = mesh(sphere(0.017, 10, 8), skin, 0, -0.029, 0.112, head);
    tip.scale.set(1.35, 0.85, 0.85);
    for (const sx of [-1, 1]) {
      mesh(sphere(0.011, 8, 6), skin, 0.014 * sx, -0.032, 0.104, head);
      const ns = mesh(sphere(0.004, 6, 4), mat('#1a0d08', 0.9), 0.008 * sx, -0.039, 0.111, head); // nostril
      ns.scale.set(1.2, 0.6, 1);
      // nasolabial fold
      const nl = mesh(capsule(0.0035, 0.028), skinDark, 0.03 * sx, -0.05, 0.088, head);
      nl.rotation.set(0.3, 0, 0.35 * sx);
    }
    mesh(box(0.006, 0.012, 0.003), skinDark, 0, -0.045, 0.1, head); // philtrum
    // lips
    const ul = mesh(capsule(0.0072, 0.03), lipM, 0, -0.055, 0.0955, head);
    ul.rotation.z = Math.PI / 2;
    ul.scale.set(1, 1, 0.7);
    const ll = mesh(capsule(0.0082, 0.026), lipM, 0, -0.067, 0.0935, head);
    ll.rotation.z = Math.PI / 2;
    ll.scale.set(1, 1, 0.75);
    if (def.chain) for (const sx of [-1, 1]) mesh(sphere(0.006, 8, 6), mat('#e8f4ff', 0.05, 0.6, { emissive: '#223' }), 0.1 * sx, -0.03, 0.002, head);

    // ----- hair -----
    const h = def.hair || { type: 'none' };
    const cap = (r = 0.118, cover = 0.48, front = 0.0) => {
      const g = cached(`cap${r}_${cover}`, () => new THREE.SphereGeometry(r, 22, 12, 0, Math.PI * 2, 0, Math.PI * cover));
      const m = mesh(g, hairM, 0, 0.008, -0.006 - front, head);
      m.scale.set(0.92, 1.08, 1.04);
      m.rotation.x = -0.22;
      return m;
    };
    if (h.type === 'buzz') cap(0.115, 0.42);
    if (h.type === 'bleached') {
      cap(0.121, 0.46);
      const rootM = mat(shade(h.color, 0.55), 0.9);
      cap(0.119, 0.5).material = rootM;
      for (let i = 0; i < 46; i++) {
        const a = rand() * Math.PI * 2;
        const el = 0.15 + rand() * 0.95;
        const r = 0.118;
        const x = Math.cos(a) * Math.sin(el) * r * 0.92;
        const z = Math.sin(a) * Math.sin(el) * r - 0.005;
        const y = Math.cos(el) * r * 1.08 + 0.015;
        const len = 0.05 + rand() * 0.05;
        const t = mesh(cached(`spk${(len * 100) | 0}`, () => new THREE.ConeGeometry(0.02, len, 5)), hairM, x, y, z, head);
        t.lookAt(head.localToWorld(new THREE.Vector3(x * 3, y * 3 + 0.08, z * 3 + 0.1)));
        t.rotateX(Math.PI / 2);
      }
      for (let i = 0; i < 7; i++) {
        const t = mesh(cached('fringe', () => new THREE.ConeGeometry(0.018, 0.08, 5)), hairM, -0.06 + i * 0.02, 0.07, 0.092, head);
        t.rotation.x = Math.PI - 0.55;
        t.rotation.z = (rand() - 0.5) * 0.7;
      }
    }
    if (h.type === 'dreads' || h.type === 'twists') {
      cap(0.121, 0.5);
      const tipsM = h.tips ? mat(h.tips, 0.85) : hairM;
      const n = h.type === 'dreads' ? 52 : 46;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rand() * 0.15;
        if (h.type === 'dreads') {
          if (Math.sin(a) > 0.5) continue; // keep the face clear
          const len = 0.18 + rand() * 0.2;
          const row = i % 2;
          const g = new THREE.Group();
          g.position.set(Math.cos(a) * (0.1 - row * 0.02), 0.07 - row * 0.03, Math.sin(a) * (0.105 - row * 0.02) - 0.01);
          head.add(g);
          g.rotation.z = Math.cos(a) * 0.38;
          g.rotation.x = -Math.sin(a) * 0.35;
          const geo = cached(`dread${(len * 100) | 0}`, () => {
            const gg = new THREE.CylinderGeometry(0.012, 0.016, len, 6, 3);
            gg.translate(0, -len / 2, 0);
            return gg;
          });
          mesh(geo, hairM, 0, 0, 0, g);
          if (h.tips) mesh(sphere(0.014, 6, 5), tipsM, 0, -len, 0, g).scale.set(1, 2.2, 1);
          if (rand() < 0.15) mesh(cyl(0.017, 0.017, 0.014, 8), gold, 0, -len * 0.55, 0, g);
        } else {
          const el = 0.15 + rand() * 0.85;
          const x = Math.cos(a) * Math.sin(el) * 0.11;
          const z = Math.sin(a) * Math.sin(el) * 0.115 - 0.005;
          const y = Math.cos(el) * 0.12 + 0.02;
          const t = mesh(capsule(0.013, 0.035), hairM, x, y, z, head);
          t.lookAt(head.localToWorld(new THREE.Vector3(x * 4, y * 4, z * 4)));
          t.rotateX(Math.PI / 2);
        }
      }
    }
    if (h.type === 'long') {
      cap(0.123, 0.56);
      for (let i = 0; i < 26; i++) {
        const a = Math.PI * 1.5 + (i / 25 - 0.5) * Math.PI * 1.15; // back half (z < 0)
        const len = 0.28 + rand() * 0.08;
        const g = new THREE.Group();
        g.position.set(Math.cos(a) * 0.1, 0.04, Math.sin(a) * 0.1 - 0.01);
        head.add(g);
        g.rotation.z = Math.cos(a) * 0.15;
        g.rotation.x = -Math.sin(a) * 0.12;
        const geo = cached(`strand${(len * 100) | 0}`, () => {
          const gg = new THREE.CylinderGeometry(0.022, 0.012, len, 5);
          gg.translate(0, -len / 2, 0);
          return gg;
        });
        mesh(geo, hairM, 0, 0, 0, g).scale.set(1, 1, 0.6);
      }
      for (const sx of [-1, 1]) {
        const side = mesh(capsule(0.03, 0.22), hairM, 0.093 * sx, -0.08, 0.03, head);
        side.rotation.set(0.1, 0, 0.05 * sx);
        side.scale.set(0.7, 1, 1);
      }
      // centre part
      mesh(box(0.004, 0.003, 0.08), skinDark, 0, 0.128, 0.03, head).rotation.x = 0.4;
    }
    if (h.type === 'bob') {
      cap(0.124, 0.5);
      const g = cached('bob', () => new THREE.SphereGeometry(0.132, 22, 14, Math.PI / 2 + 0.78, Math.PI * 2 - 1.56, 0, Math.PI * 0.64));
      const shell = mesh(g, mat(h.color, 0.75, 0, { side: THREE.DoubleSide }), 0, 0.0, -0.008, head);
      shell.scale.set(1.0, 1.12, 1.06);
      const fr = mesh(rbox(0.17, 0.04, 0.04, 0.015), hairM, 0, 0.074, 0.094, head);
      fr.rotation.x = -0.4;
    }

    if (def.mask === 'ski' || def.mask === 'visor') {
      const mm = mat(def.maskColor || '#111', 0.97);
      const m = mesh(sphere(0.121, 22, 16), mm, 0, 0.006, -0.002, head);
      m.scale.set(0.92, 1.1, 1.05);
      const chinM = mesh(sphere(0.09, 16, 12), mm, 0, -0.06, 0.025, head);
      chinM.scale.set(0.98, 0.84, 1.02);
      // knit ribs
      for (let i = 0; i < 4; i++) {
        const r = mesh(torus(0.11 - i * 0.012, 0.003, Math.PI * 2, 4, 24), mat(shade(def.maskColor || '#111', 1.4), 0.97), 0, 0.09 + i * 0.012, -0.004, head);
        r.rotation.x = Math.PI / 2 - 0.2;
        r.scale.set(0.92, 1.05, 1);
      }
      if (def.mask === 'ski') {
        const hole = mesh(rbox(0.11, 0.034, 0.03, 0.012), skin, 0, 0.013, 0.103, head);
        hole.scale.z = 0.8;
        for (const sx of [-1, 1]) {
          mesh(sphere(0.012, 10, 8), mat('#ece8e0', 0.25), 0.032 * sx, 0.013, 0.115, head).scale.set(1.1, 0.8, 0.6);
          mesh(sphere(0.007, 8, 6), mat(irisColor, 0.2), 0.032 * sx, 0.013, 0.121, head);
        }
        const mouth = mesh(rbox(0.04, 0.016, 0.02, 0.006), lipM, 0, -0.058, 0.103, head);
        mouth.scale.z = 0.8;
      } else {
        const v = cached('visor', () => new THREE.CylinderGeometry(0.119, 0.119, 0.034, 24, 1, true, -Math.PI * 0.42, Math.PI * 0.84));
        const vm = mesh(v, mat(def.visor, 0.3, 0, { emissive: new THREE.Color(def.visor), emissiveIntensity: 2.4, side: THREE.DoubleSide }), 0, 0.018, 0.004, head);
        vm.scale.set(0.95, 1, 1.08);
        const vf = mesh(cached('visorF', () => new THREE.CylinderGeometry(0.122, 0.122, 0.05, 24, 1, true, -Math.PI * 0.45, Math.PI * 0.9)), mat('#050505', 0.3, 0.6, { side: THREE.DoubleSide }), 0, 0.018, 0.002, head);
        vf.scale.set(0.95, 1, 1.07);
      }
    }
    if (def.hat === 'beanie') {
      const bm = mat(def.hatColor || '#111', 0.97);
      const g = cached('beanie', () => new THREE.SphereGeometry(0.127, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.5));
      const b = mesh(g, bm, 0, 0.025, -0.006, head);
      b.scale.set(0.94, 1.22, 1.06);
      b.rotation.x = -0.14;
      const fold = mesh(cyl(0.124, 0.126, 0.05, 22), bm, 0, 0.035, -0.004, head);
      fold.scale.set(0.94, 1, 1.06);
      fold.rotation.x = -0.14;
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2;
        const rib = mesh(box(0.004, 0.048, 0.006), mat(shade(def.hatColor || '#111', 0.7), 0.97), Math.cos(a) * 0.118, 0.035, Math.sin(a) * 0.132 - 0.004, head);
        rib.rotation.y = -a;
      }
    }
    if (def.shades) {
      const sm = mat('#030303', 0.08, 0.7);
      for (const sx of [-1, 1]) {
        const lens = mesh(rbox(0.048, 0.028, 0.008, 0.006), sm, 0.037 * sx, 0.016, 0.106, head);
        lens.rotation.y = 0.12 * sx;
        mesh(box(0.004, 0.005, 0.11), sm, 0.088 * sx, 0.024, 0.055, head);
      }
      mesh(box(0.028, 0.006, 0.006), sm, 0, 0.022, 0.109, head);
    }

    // ===== arms =====
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? 1 : -1;
      const u = new THREE.Group();
      u.position.set(0.2 * sx * B, 0.465, 0);
      sp.add(u);
      const armS = Math.max(0.86, B * 0.95);
      const ua = mesh(lathe('uarm', PROFILE.upperArm), skin, 0, 0, 0, u);
      ua.scale.set(armS, 1, armS);
      const delt = mesh(sphere(0.064, 14, 10), shirtless || topType === 'tank' ? skin : top, 0, -0.005, 0, u);
      delt.scale.set(1.05 * armS, 0.95, 1.0 * armS);
      if (longSleeve) {
        const sl = mesh(sleeve('upperLong', SLEEVE.upperLong), top, 0, 0, 0, u);
        sl.scale.set(armS, 1, armS);
        sl.material = mat(def.top.color, leather ? 0.38 : 0.88, leather ? 0.15 : 0, { side: THREE.DoubleSide });
        if (topType === 'tracksuit') {
          const st = mat(def.top.color2, 0.85);
          mesh(box(0.012, 0.3, 0.018), st, 0.066 * sx * armS, -0.13, 0, u);
        }
        if (topType === 'bomber' && side === 'L') {
          mesh(rbox(0.012, 0.06, 0.05, 0.004), top2, 0.07 * armS, -0.1, 0, u);
          mesh(box(0.004, 0.05, 0.005), metal, 0.077 * armS, -0.1, 0.0, u);
        }
        mesh(sphere(0.06, 12, 8), top, 0, -0.29, 0, u); // elbow fill
        for (let i = 0; i < 3; i++) {
          const wr = mesh(torus(0.063 * armS, 0.0045, Math.PI * 1.1, 4, 12), top, 0, -0.22 - i * 0.022, 0, u);
          wr.rotation.set(Math.PI / 2 + (i - 1) * 0.15, 0, Math.PI * 0.6 + i * 0.5);
        }
      } else if (topType === 'tee') {
        const sl = mesh(sleeve('short', SLEEVE.short), top, 0, 0, 0, u);
        sl.scale.set(armS, 1, armS);
        sl.material = mat(def.top.color, 0.88, 0, { side: THREE.DoubleSide });
        mesh(torus(0.073, 0.007, Math.PI * 2, 5, 18), topRib, 0, -0.148, 0, u).rotation.x = Math.PI / 2;
      }
      if (def.tattoos) {
        const ink = mat('#24160f', 0.9);
        mesh(box(0.01, 0.14, 0.045), ink, 0.046 * sx * armS, -0.15, 0, u);
        mesh(torus(0.05, 0.004, Math.PI * 2, 4, 16), ink, 0, -0.08, 0, u).rotation.x = Math.PI / 2;
      }
      const l = new THREE.Group();
      l.position.y = -0.28;
      u.add(l);
      const fa = mesh(lathe('farm', PROFILE.foreArm), skin, 0, 0, 0, l);
      fa.scale.set(armS, 1, armS);
      mesh(sphere(0.04, 10, 8), skin, 0, 0, 0, l).scale.setScalar(armS);
      if (longSleeve) {
        const fs = mesh(sleeve('foreLong', SLEEVE.foreLong), top, 0, 0, 0, l);
        fs.scale.set(armS, 1, armS);
        fs.material = mat(def.top.color, leather ? 0.38 : 0.88, leather ? 0.15 : 0, { side: THREE.DoubleSide });
        const cuff = mesh(cyl(0.048, 0.046, 0.035, 14), topType === 'bomber' ? top2 : topRib, 0, -0.225, 0, l);
        cuff.scale.set(armS, 1, armS);
      }
      if (side === 'L' && def.chain) mesh(torus(0.036, 0.006, Math.PI * 2, 6, 18), gold, 0, -0.2, 0, l).rotation.x = Math.PI / 2;
      // hand
      const hand = new THREE.Group();
      hand.position.y = -0.255;
      l.add(hand);
      mesh(rbox(0.074, 0.082, 0.034, 0.014), skin, 0, -0.04, 0.004, hand);
      // wrist bone + back-of-hand tendons
      mesh(sphere(0.008, 6, 5), skin, 0.034 * sx, -0.004, 0.004, hand);
      for (let k = 0; k < 4; k++) mesh(box(0.004, 0.05, 0.003), skin, (-0.026 + k * 0.017) * sx, -0.05, 0.02, hand);
      // four curled fingers (two segments each) with knuckles and nails
      const FL = [0.03, 0.033, 0.031, 0.025];
      for (let k = 0; k < 4; k++) {
        const fx = (-0.027 + k * 0.018) * sx;
        const p1 = new THREE.Group();
        p1.position.set(fx, -0.079, 0.002);
        p1.rotation.set(0.75 + k * 0.05, 0, (k - 1.5) * 0.03 * sx);
        hand.add(p1);
        mesh(sphere(0.0098, 8, 6), skin, 0, 0, 0, p1);
        mesh(capLo(0.0088, FL[k] - 0.012), skin, 0, -FL[k] / 2, 0, p1);
        const p2 = new THREE.Group();
        p2.position.y = -FL[k];
        p2.rotation.x = 1.1;
        p1.add(p2);
        const l2 = FL[k] * 0.78;
        mesh(capLo(0.0082, l2 - 0.012), skin, 0, -l2 / 2, 0, p2);
        mesh(box(0.009, 0.008, 0.002), mat(shade(def.skin, 1.12), 0.3), 0, -l2 + 0.006, 0.0075, p2);
        mesh(box(0.012, 0.0015, 0.004), skinDark, 0, -0.0005, -0.007, p2); // crease
      }
      // thumb: two segments wrapping forward and in
      const th1 = new THREE.Group();
      th1.position.set(-0.034 * sx, -0.026, -0.008);
      th1.rotation.set(0.6, 0, -0.55 * sx);
      hand.add(th1);
      mesh(sphere(0.013, 8, 6), skin, 0, 0, 0, th1);
      mesh(capLo(0.0115, 0.018), skin, 0, -0.016, 0, th1);
      const th2 = new THREE.Group();
      th2.position.y = -0.032;
      th2.rotation.x = 0.45;
      th1.add(th2);
      mesh(capLo(0.0098, 0.014), skin, 0, -0.012, 0, th2);
      mesh(box(0.01, 0.009, 0.002), mat(shade(def.skin, 1.12), 0.3), 0, -0.019, 0.009, th2);
      J['u' + side] = u;
      J['l' + side] = l;
      this['hand' + side] = hand;
    }

    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    // Collapse ~250 part meshes into 1-2 skinned draw calls bound to the joints.
    this.meshes = mergeMeshes(root, {
      bones: [body, hips, sp, nk, J.uL, J.lL, J.uR, J.lR, J.tL, J.sL, J.tR, J.sR],
      receiveShadow: true,
    });

    this.cur = makePose();
    this.gun = null;
    this.gunMode = 'chest';
    this.gunMount = new THREE.Group();
    this.gunMount.position.set(-0.07, 0.29, 0.24);
    sp.add(this.gunMount);
    this.ikEnabled = false;
    this.t = Math.random() * 10;
  }

  holdGun(gun, mode = 'chest') {
    if (this.gun && this.gun.parent) this.gun.parent.remove(this.gun);
    this.gun = gun;
    this.gunMode = mode;
    if (!gun) { this.ikEnabled = false; return; }
    if (mode === 'chest') {
      gun.position.set(0, 0, 0);
      gun.rotation.set(0, 0, 0);
      this.gunMount.add(gun);
      this.ikEnabled = true;
    } else if (mode === 'hand') {
      gun.position.set(0, -0.06, 0.03);
      gun.rotation.set(Math.PI / 2, 0, 0);
      this.handR.add(gun);
      this.ikEnabled = false;
    } else if (mode === 'back') {
      // slung diagonally across the back, barrel up
      gun.position.set(0.02, 0.3, -0.19);
      gun.rotation.set(-Math.PI / 2, 0, 0);
      gun.rotateY(0.6);
      this.j.sp.add(gun);
      this.ikEnabled = false;
    }
  }

  applyPose(p, dt, k = 14) {
    const a = k === Infinity ? 1 : 1 - Math.exp(-k * dt);
    const c = this.cur;
    c.hy += (p.hy - c.hy) * a;
    c.hz += ((p.hz || 0) - c.hz) * a;
    for (let i = 0; i < 3; i++) c.hr[i] += (p.hr[i] - c.hr[i]) * a;
    for (const key of JOINTS) {
      const src = p[key], dst = c[key];
      for (let i = 0; i < 3; i++) dst[i] += (src[i] - dst[i]) * a;
    }
    this.hips.position.y = 0.94 + c.hy;
    this.hips.position.z = c.hz;
    this.hips.rotation.set(c.hr[0], c.hr[1], c.hr[2]);
    for (const key of JOINTS) {
      const v = c[key];
      this.j[key].rotation.set(v[0], v[1], v[2]);
    }
    if (this.ikEnabled && this.gun) this.solveArms();
  }

  solveArms() {
    this.root.updateMatrixWorld(true);
    const gR = this.gun.userData.gripR;
    const gL = this.gun.userData.gripL;
    if (gR) ik(this.j.uR, this.j.lR, gR.getWorldPosition(_tR), -1, this);
    if (gL) ik(this.j.uL, this.j.lL, gL.getWorldPosition(_tL), 1, this);
  }

  dispose() {}
}

const _tR = new THREE.Vector3();
const _tL = new THREE.Vector3();
const _S = new THREE.Vector3();
const _E = new THREE.Vector3();
const _n = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _down = new THREE.Vector3(0, -1, 0);
const _tmp = new THREE.Vector3();
const _tmp2 = new THREE.Vector3();

function aimBone(bone, worldDir) {
  bone.parent.getWorldQuaternion(_q);
  _q.invert();
  _tmp.copy(worldDir).applyQuaternion(_q).normalize();
  bone.quaternion.setFromUnitVectors(_down, _tmp);
  bone.updateMatrixWorld(true);
}

function ik(upper, lower, target, side, fighter) {
  const scale = fighter.body.scale.x;
  const a = 0.28 * scale, b = 0.3 * scale;
  upper.getWorldPosition(_S);
  _n.subVectors(target, _S);
  let d = _n.length();
  d = Math.min(Math.max(d, 0.05), (a + b) * 0.999);
  _n.normalize();
  const x = (a * a - b * b + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, a * a - x * x));
  _pole.set(side * 0.6, -1, -0.25).applyQuaternion(fighter.j.sp.getWorldQuaternion(_q));
  _pole.addScaledVector(_n, -_pole.dot(_n)).normalize();
  _E.copy(_S).addScaledVector(_n, x).addScaledVector(_pole, h);
  aimBone(upper, _tmp2.subVectors(_E, _S));
  lower.getWorldPosition(_E);
  aimBone(lower, _tmp2.subVectors(target, _E));
}

export function makePose(o = {}) {
  const p = { hy: 0, hz: 0, hr: [0, 0, 0] };
  for (const k of JOINTS) p[k] = [0, 0, 0];
  for (const k in o) p[k] = Array.isArray(o[k]) ? [...o[k]] : o[k];
  return p;
}

export function lerpPose(a, b, t) {
  const p = makePose();
  p.hy = a.hy + (b.hy - a.hy) * t;
  p.hz = (a.hz || 0) + ((b.hz || 0) - (a.hz || 0)) * t;
  for (let i = 0; i < 3; i++) p.hr[i] = a.hr[i] + (b.hr[i] - a.hr[i]) * t;
  for (const k of JOINTS) for (let i = 0; i < 3; i++) p[k][i] = a[k][i] + (b[k][i] - a[k][i]) * t;
  return p;
}

// ---------- procedural poses ----------
export const POSES = {
  rest: () => makePose({ uL: [0, 0, 0.1], uR: [0, 0, -0.1], lL: [-0.15, 0, 0], lR: [-0.15, 0, 0] }),

  // Gun held at chest; arms solved by IK.
  armedIdle(t, pitch = 0) {
    const br = Math.sin(t * 2.2) * 0.02;
    return makePose({
      hy: -0.02 + br * 0.3,
      hr: [0, 0.12, 0],
      sp: [-pitch * 0.75 + br, -0.12, 0],
      nk: [-pitch * 0.25, 0, 0],
      tL: [-0.08, 0, 0.05], sL: [0.1, 0, 0],
      tR: [0.12, 0, -0.08], sR: [0.08, 0, 0],
    });
  },

  // phase: walk-cycle phase, fwd/side: -1..1 local move intention, amp: 0..1 speed
  armedRun(t, phase, fwd, side, amp, pitch = 0) {
    const s = Math.sin(phase), c = Math.cos(phase);
    const A = 0.75 * amp;
    const bob = Math.abs(Math.sin(phase)) * 0.05 * amp;
    return makePose({
      hy: -0.04 * amp + bob - 0.02,
      hr: [0.05 * fwd * amp, 0, 0],
      sp: [-pitch * 0.75 + 0.08 * fwd * amp, -0.05, -0.05 * side * amp],
      nk: [-pitch * 0.25 - 0.05 * fwd * amp, 0, 0],
      tL: [-s * A * fwd - 0.05, 0, s * A * side * 0.5 + 0.03],
      sL: [Math.max(0, -c) * 1.2 * amp + 0.1, 0, 0],
      tR: [s * A * fwd - 0.05, 0, -s * A * side * 0.5 - 0.03],
      sR: [Math.max(0, c) * 1.2 * amp + 0.1, 0, 0],
    });
  },

  downed(t) {
    const sway = Math.sin(t * 1.5) * 0.04;
    return makePose({
      hy: -0.44,
      hr: [0.15, 0, 0],
      sp: [0.45 + sway, 0, 0.05],
      nk: [0.35, 0.2, 0],
      uL: [-0.5, 0, 0.25], lL: [-1.6, 0, 0],
      uR: [0.15, 0, -0.35], lR: [-0.6, 0, 0],
      tL: [-0.15, 0, 0.12], sL: [1.7, 0, 0],
      tR: [-0.05, 0, -0.12], sR: [1.75, 0, 0],
    });
  },

  // Kneeling with hands raised (finisher victim).
  surrender(t) {
    const sway = Math.sin(t * 3) * 0.03;
    return makePose({
      hy: -0.44,
      hr: [0.05, 0, 0],
      sp: [0.05 + sway, 0, 0],
      nk: [-0.1, 0, 0],
      uL: [0, 0, 1.45], lL: [-0.3, 0, 1.2],
      uR: [0, 0, -1.45], lR: [-0.3, 0, -1.2],
      tL: [-0.1, 0, 0.12], sL: [1.7, 0, 0],
      tR: [-0.1, 0, -0.12], sR: [1.7, 0, 0],
    });
  },

  dead() {
    return makePose({
      hy: -0.8,
      hr: [-1.5, 0, 0],
      sp: [0.05, 0, 0],
      nk: [-0.2, 0.6, 0],
      uL: [0, 0, 1.3], lL: [-0.4, 0, 0],
      uR: [0, 0, -1.0], lR: [-0.9, 0, 0],
      tL: [0.05, 0, 0.18], sL: [0.25, 0, 0],
      tR: [-0.3, 0, -0.1], sR: [0.6, 0, 0],
    });
  },

  // Menu pose: gun held low in right hand, weight shifted, swagger bob.
  swagger(t) {
    const b = Math.sin(t * 2.6) * 0.03;
    return makePose({
      hy: -0.015 + Math.abs(b) * 0.4,
      hr: [0, -0.15, 0.03],
      sp: [0.02 + b * 0.5, 0.1, -0.03],
      nk: [0.05 - b, -0.15, 0.04],
      uL: [0.05, 0, 0.18], lL: [-0.25, 0, 0],
      uR: [-0.25, 0.2, -0.22], lR: [-0.55, 0, 0],
      tL: [-0.12, 0, 0.1], sL: [0.18, 0, 0],
      tR: [0.06, 0.15, -0.12], sR: [0.04, 0, 0],
    });
  },

  // Menu pose: arm extended to the side pointing the gun.
  pointGun(t) {
    const b = Math.sin(t * 2) * 0.015;
    return makePose({
      hy: -0.02,
      hr: [0, 0.45, 0],
      sp: [0.03 + b, -0.25, 0],
      nk: [0, -0.75, 0],
      uL: [0.1, 0, 0.12], lL: [-0.35, 0, 0],
      uR: [-1.45, -0.6, 0], lR: [-0.05, 0, 0],
      tL: [-0.1, 0, 0.12], sL: [0.12, 0, 0],
      tR: [0.08, 0, -0.1], sR: [0.05, 0, 0],
    });
  },

  // Arms spread, chest out (taunt / finisher wind-up).
  armsOut(t) {
    const b = Math.sin(t * 2.4) * 0.05;
    return makePose({
      hy: -0.03,
      sp: [-0.12 + b * 0.3, 0, 0],
      nk: [-0.2, 0, 0],
      uL: [-0.25, 0, 1.15 + b], lL: [-0.6, 0, 0],
      uR: [-0.25, 0, -1.15 - b], lR: [-0.6, 0, 0],
      tL: [-0.05, 0, 0.12], sL: [0.1, 0, 0],
      tR: [0.05, 0, -0.12], sR: [0.06, 0, 0],
    });
  },

  crossed(t) {
    const b = Math.sin(t * 1.8) * 0.02;
    return makePose({
      hy: -0.01,
      hr: [0, 0.1, 0],
      sp: [-0.04 + b, -0.05, 0],
      nk: [-0.08, 0.1, 0],
      uL: [-0.55, 0.3, 0.35], lL: [-1.9, -0.6, 0],
      uR: [-0.55, -0.3, -0.35], lR: [-1.9, 0.6, 0],
      tL: [-0.04, 0, 0.14], sL: [0.06, 0, 0],
      tR: [0.04, 0, -0.14], sR: [0.06, 0, 0],
    });
  },
};
