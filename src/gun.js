import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { findAtt, WEAPONS } from './data.js';
import { mergeMeshes } from './merge.js';

// Procedural guns. Barrel points +Z, origin is at the right hand (pistol grip).

const texCache = new Map();

function wrapTexture(w) {
  if (texCache.has(w.id)) return texCache.get(w.id);
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  let seed = 7;
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  g.fillStyle = w.base;
  g.fillRect(0, 0, 256, 256);
  if (w.body === 'camo') {
    for (const col of [w.c2, w.c3, w.c2]) {
      g.fillStyle = col;
      for (let i = 0; i < 16; i++) {
        const x = r() * 256, y = r() * 256;
        g.beginPath();
        for (let k = 0; k < 7; k++) {
          const a = (k / 7) * Math.PI * 2;
          const rad = 14 + r() * 22;
          g.lineTo(x + Math.cos(a) * rad * 1.5, y + Math.sin(a) * rad);
        }
        g.closePath();
        g.fill();
      }
    }
  } else if (w.body === 'digital') {
    for (const col of [w.c2, w.c3]) {
      g.fillStyle = col;
      for (let i = 0; i < 90; i++) {
        const x = Math.floor(r() * 32) * 8, y = Math.floor(r() * 32) * 8;
        g.fillRect(x, y, 8 * (1 + Math.floor(r() * 3)), 8 * (1 + Math.floor(r() * 2)));
      }
    }
  } else if (w.body === 'stripes') {
    g.fillStyle = w.c2;
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      const x = i * 30 + r() * 10;
      g.moveTo(x, 0);
      g.bezierCurveTo(x + 30, 80, x - 20, 170, x + 15, 256);
      g.lineTo(x + 15 + 6 + r() * 8, 256);
      g.bezierCurveTo(x - 10, 170, x + 40, 80, x + 10 + r() * 8, 0);
      g.fill();
    }
  } else if (w.body === 'ice') {
    for (let i = 0; i < 400; i++) {
      g.fillStyle = r() > 0.5 ? '#ffffff' : '#8fd2ff';
      const s = 2 + r() * 5;
      g.fillRect(r() * 256, r() * 256, s, s);
    }
  } else if (w.body === 'gold') {
    const gr = g.createLinearGradient(0, 0, 256, 256);
    gr.addColorStop(0, '#a87a1e');
    gr.addColorStop(0.45, w.c2);
    gr.addColorStop(0.55, w.base);
    gr.addColorStop(1, '#8a6214');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
  } else {
    // solid: subtle wear noise
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(255,255,255,${r() * 0.04})`;
      g.fillRect(r() * 256, r() * 256, 2, 2);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  texCache.set(w.id, t);
  return t;
}

const B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
const RB = (x, y, z, r = 0.006) => new RoundedBoxGeometry(x, y, z, 2, Math.min(r, x / 2 - 1e-4, y / 2 - 1e-4, z / 2 - 1e-4));
const CYL = (r1, r2, h, s = 14) => new THREE.CylinderGeometry(r1, r2, h, s);

function part(parent, geo, m, x, y, z, rx = 0, ry = 0, rz = 0) {
  const o = new THREE.Mesh(geo, m);
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  o.castShadow = true;
  parent.add(o);
  return o;
}
// Cylinder lying along Z
function tube(parent, r1, r2, len, m, x, y, z, segs = 14) {
  return part(parent, CYL(r1, r2, len, segs), m, x, y, z, Math.PI / 2, 0, 0);
}
// Side-profile extrusion: pts are [z, y] pairs (or a THREE.Shape); extruded `w` wide along X, centered.
function profile(parent, pts, w, m, x = 0, bevel = 0.004) {
  let shape = pts;
  if (Array.isArray(pts)) {
    shape = new THREE.Shape();
    pts.forEach(([z, y], i) => (i ? shape.lineTo(z, y) : shape.moveTo(z, y)));
    shape.closePath();
  }
  const g = new THREE.ExtrudeGeometry(shape, { depth: w - bevel * 2, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 10 });
  g.translate(0, 0, -(w - bevel * 2) / 2);
  g.rotateY(-Math.PI / 2);
  const o = new THREE.Mesh(g, m);
  o.position.x = x;
  o.castShadow = true;
  parent.add(o);
  return o;
}
// Picatinny rail along Z
function rail(parent, len, m, x, y, z, w = 0.024) {
  part(parent, B(w, 0.008, len), m, x, y, z);
  const n = Math.floor(len / 0.012);
  const tooth = B(w + 0.006, 0.007, 0.006);
  for (let i = 0; i < n; i++) part(parent, tooth, m, x, y + 0.007, z - len / 2 + 0.006 + i * 0.012);
}
// Sling loop (small torus) standing on the gun's left side
function swivel(parent, m, x, y, z) {
  part(parent, new THREE.TorusGeometry(0.011, 0.0022, 5, 12), m, x, y, z, 0, Math.PI / 2, 0);
  part(parent, CYL(0.004, 0.004, 0.008, 6), m, x - 0.004 * Math.sign(x || 1), y + 0.01, z, 0, 0, Math.PI / 2);
}
// Pins / screws seen from the side (both sides)
function pins(parent, m, w, list) {
  for (const [y, z, r = 0.0035] of list) part(parent, CYL(r, r, w + 0.003, 8), m, 0, y, z, 0, 0, Math.PI / 2);
}
// Row of small dark slots (vents/serrations)
function slots(parent, m, n, x, y, z0, dz, sx, sy, sz) {
  for (let i = 0; i < n; i++) part(parent, B(sx, sy, sz), m, x, y, z0 + i * dz);
}
function triggerGroup(parent, metalM, z, y) {
  const g = new THREE.TorusGeometry(0.024, 0.0035, 6, 16, Math.PI);
  part(parent, g, metalM, 0, y, z, 0, Math.PI / 2, Math.PI);
  const tr = part(parent, B(0.006, 0.022, 0.005), metalM, 0, y + 0.004, z - 0.002);
  tr.rotation.x = 0.35;
}

const LAYOUT = {
  rifle: { muzzleZ: 0.66, railY: 0.08, railZ: 0.07, magZ: 0.15, stockZ: -0.06, underZ: 0.36, underY: -0.004, laserZ: 0.36, laserX: 0.04, gripL: [0.0, -0.05, 0.33] },
  smg: { muzzleZ: 0.4, railY: 0.075, railZ: 0.05, magZ: 0.05, stockZ: -0.05, underZ: 0.25, underY: -0.016, laserZ: 0.25, laserX: 0.035, gripL: [0.0, -0.06, 0.23] },
  shotgun: { muzzleZ: 0.78, railY: 0.07, railZ: 0.07, magZ: 0.12, stockZ: -0.06, underZ: 0.42, underY: -0.004, laserZ: 0.3, laserX: 0.04, gripL: [0.0, -0.07, 0.42] },
  pistol: { muzzleZ: 0.17, railY: 0.072, railZ: 0.03, magZ: -0.01, stockZ: -0.05, underZ: 0.1, underY: -0.005, laserZ: 0.1, laserX: 0.0, gripL: [0.03, -0.07, 0.0] },
};

export function buildGun(weaponId, loadout = {}) {
  const w = WEAPONS.find((x) => x.id === weaponId) || WEAPONS[0];
  const kind = w.model;
  const L = LAYOUT[kind];
  const wrap = findAtt('wrap', loadout.wrap);
  const tex = wrapTexture(wrap);
  const bodyM = new THREE.MeshStandardMaterial({ map: tex, roughness: wrap.metal ? 0.28 : 0.5, metalness: wrap.metal || 0.3 });
  const furnM = new THREE.MeshStandardMaterial({ color: wrap.furn, roughness: 0.55, metalness: 0.05 });
  const metalM = new THREE.MeshStandardMaterial({ color: '#232327', roughness: 0.32, metalness: 0.85 });
  const blackM = new THREE.MeshStandardMaterial({ color: '#111114', roughness: 0.62, metalness: 0.25 });
  const slotM = new THREE.MeshStandardMaterial({ color: '#030303', roughness: 0.9 });
  const brightM = new THREE.MeshStandardMaterial({ color: '#8a8a90', roughness: 0.25, metalness: 1 });

  const g = new THREE.Group();
  g.name = 'gun';
  const mag = findAtt('mag', loadout.mag);
  const stock = findAtt('stock', loadout.stock);

  // ================= bodies =================
  if (kind === 'rifle') {
    part(g, RB(0.05, 0.078, 0.34, 0.008), bodyM, 0, 0.02, 0.09);
    part(g, RB(0.046, 0.03, 0.3, 0.014), bodyM, 0, 0.062, 0.085); // dust cover
    part(g, B(0.002, 0.022, 0.075), slotM, -0.026, 0.04, 0.12); // ejection port
    part(g, B(0.003, 0.008, 0.11), metalM, -0.027, 0.012, 0.07); // selector
    for (let i = 0; i < 4; i++) part(g, CYL(0.003, 0.003, 0.054, 6), brightM, 0, 0.0 + (i % 2) * 0.03, -0.04 + i * 0.07, 0, 0, Math.PI / 2); // rivets
    part(g, RB(0.03, 0.03, 0.05, 0.006), metalM, 0, 0.075, 0.25); // rear sight block
    part(g, B(0.012, 0.012, 0.012), metalM, 0, 0.095, 0.25);
    // handguards
    part(g, RB(0.06, 0.055, 0.2, 0.014), furnM, 0, 0.002, 0.345);
    part(g, RB(0.052, 0.032, 0.16, 0.012), furnM, 0, 0.055, 0.34);
    for (const sx of [-1, 1]) slots(g, slotM, 4, sx * 0.0305, 0.005, 0.28, 0.035, 0.002, 0.024, 0.016);
    // barrel, gas tube, front sight
    tube(g, 0.011, 0.011, 0.24, metalM, 0, 0.022, 0.55);
    tube(g, 0.0095, 0.0095, 0.17, metalM, 0, 0.058, 0.5);
    part(g, RB(0.022, 0.035, 0.03, 0.005), metalM, 0, 0.04, 0.6);
    part(g, B(0.005, 0.03, 0.005), metalM, 0, 0.07, 0.605);
    tube(g, 0.014, 0.014, 0.025, metalM, 0, 0.022, 0.655);
    tube(g, 0.0065, 0.0065, 0.004, slotM, 0, 0.022, 0.6685); // bore
    // charging handle (right side), receiver rib, mag catch, swivels
    part(g, B(0.03, 0.007, 0.008), metalM, -0.035, 0.055, 0.165);
    part(g, CYL(0.007, 0.007, 0.012, 8), metalM, -0.05, 0.055, 0.165, 0, 0, Math.PI / 2);
    part(g, B(0.052, 0.004, 0.26), metalM, 0, 0.0, 0.1);
    part(g, RB(0.054, 0.012, 0.012, 0.003), metalM, 0, -0.022, 0.19);
    pins(g, brightM, 0.05, [[0.035, 0.0], [0.035, 0.2], [-0.002, 0.03]]);
    swivel(g, metalM, 0.032, -0.02, 0.43);
    swivel(g, metalM, 0.03, 0.02, -0.04);
    part(g, RB(0.064, 0.008, 0.02, 0.003), metalM, 0, 0.002, 0.448); // handguard retainer
    // grip
    profile(g, [[-0.025, -0.02], [0.022, -0.02], [0.0, -0.13], [-0.05, -0.128]], 0.034, furnM, 0, 0.006);
    for (let i = 0; i < 5; i++) part(g, B(0.036, 0.003, 0.025), slotM, 0, -0.04 - i * 0.018, -0.012 - i * 0.0042, 0.37); // grip texture
    triggerGroup(g, metalM, 0.04, -0.03);
  } else if (kind === 'smg') {
    part(g, RB(0.048, 0.07, 0.24, 0.01), bodyM, 0, 0.025, 0.06);
    part(g, RB(0.044, 0.035, 0.2, 0.012), bodyM, 0, 0.0, 0.06);
    part(g, B(0.002, 0.02, 0.06), slotM, -0.0245, 0.04, 0.08);
    part(g, B(0.006, 0.012, 0.03), metalM, -0.026, 0.05, 0.14); // charging handle
    // shroud with holes
    tube(g, 0.022, 0.022, 0.14, bodyM, 0, 0.03, 0.25, 16);
    for (let i = 0; i < 5; i++) for (const a of [0.6, -0.6]) {
      part(g, CYL(0.006, 0.006, 0.046, 8), slotM, 0, 0.03, 0.2 + i * 0.025, 0, 0, Math.PI / 2 + a * 0);
    }
    part(g, RB(0.05, 0.045, 0.12, 0.012), furnM, 0, -0.015, 0.24);
    tube(g, 0.011, 0.011, 0.08, metalM, 0, 0.03, 0.35);
    tube(g, 0.006, 0.006, 0.004, slotM, 0, 0.03, 0.391);
    tube(g, 0.023, 0.023, 0.006, metalM, 0, 0.03, 0.18);
    tube(g, 0.023, 0.023, 0.006, metalM, 0, 0.03, 0.32);
    // cocking tube cap, side rail, hand stop, swivels
    part(g, CYL(0.012, 0.012, 0.02, 10), metalM, 0, 0.045, -0.06, Math.PI / 2);
    rail(g, 0.08, blackM, 0.027, 0.03, 0.06, 0.014);
    part(g, RB(0.05, 0.02, 0.012, 0.004), furnM, 0, -0.045, 0.3);
    pins(g, brightM, 0.048, [[0.04, 0.0], [0.04, 0.15], [0.0, 0.12]]);
    swivel(g, metalM, 0.03, 0.0, 0.3);
    swivel(g, metalM, 0.028, 0.02, -0.05);
    profile(g, [[-0.025, -0.01], [0.02, -0.01], [0.004, -0.12], [-0.046, -0.118]], 0.034, furnM, 0, 0.006);
    for (let i = 0; i < 5; i++) part(g, B(0.036, 0.003, 0.025), slotM, 0, -0.03 - i * 0.017, -0.008 - i * 0.0042, 0.4);
    triggerGroup(g, metalM, 0.035, -0.022);
  } else if (kind === 'shotgun') {
    part(g, RB(0.054, 0.08, 0.24, 0.012), bodyM, 0, 0.02, 0.06);
    part(g, B(0.002, 0.03, 0.07), slotM, -0.0275, 0.03, 0.09);
    tube(g, 0.017, 0.017, 0.6, metalM, 0, 0.042, 0.47);
    tube(g, 0.008, 0.008, 0.02, slotM, 0, 0.042, 0.775);
    part(g, CYL(0.004, 0.004, 0.008, 6), brightM, 0, 0.062, 0.76); // bead
    tube(g, 0.015, 0.015, 0.46, bodyM, 0, 0.0, 0.4);
    tube(g, 0.017, 0.017, 0.03, metalM, 0, 0.0, 0.64); // mag-tube cap
    tube(g, 0.019, 0.019, 0.012, metalM, 0, 0.022, 0.62); // barrel clamp
    // perforated heat shield over the barrel
    const hs = new THREE.CylinderGeometry(0.024, 0.024, 0.26, 16, 1, true, -Math.PI * 0.42, Math.PI * 0.84);
    part(g, hs, new THREE.MeshStandardMaterial({ color: '#16161a', roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide }), 0, 0.042, 0.25, Math.PI / 2);
    for (let i = 0; i < 7; i++) for (const a of [-0.55, 0, 0.55]) {
      part(g, CYL(0.006, 0.006, 0.004, 8), slotM, Math.sin(a) * 0.0245, 0.042 + Math.cos(a) * 0.0245, 0.14 + i * 0.035, 0, 0, a);
    }
    // ghost-ring rear sight, receiver pins, swivel
    part(g, new THREE.TorusGeometry(0.009, 0.003, 6, 14), metalM, 0, 0.075, 0.02, 0, 0, 0);
    part(g, B(0.006, 0.02, 0.01), metalM, 0, 0.064, 0.02);
    pins(g, brightM, 0.055, [[0.0, 0.01], [0.0, 0.12]]);
    swivel(g, metalM, 0.028, -0.016, 0.6);
    // pump with grooves
    part(g, RB(0.062, 0.058, 0.17, 0.02), furnM, 0, 0.004, 0.42);
    for (let i = 0; i < 6; i++) part(g, B(0.064, 0.004, 0.006), slotM, 0, 0.005, 0.35 + i * 0.028);
    // side shell holder
    part(g, RB(0.012, 0.034, 0.1, 0.004), blackM, 0.033, 0.02, 0.05);
    const shellM = new THREE.MeshStandardMaterial({ color: '#b0201a', roughness: 0.5 });
    for (let i = 0; i < 4; i++) {
      part(g, CYL(0.009, 0.009, 0.03, 10), shellM, 0.04, 0.02, 0.02 + i * 0.022);
      part(g, CYL(0.0095, 0.0095, 0.008, 10), new THREE.MeshStandardMaterial({ color: '#c9a240', metalness: 1, roughness: 0.3 }), 0.04, 0.0, 0.02 + i * 0.022);
    }
    profile(g, [[-0.025, -0.02], [0.022, -0.02], [0.0, -0.125], [-0.05, -0.123]], 0.036, furnM, 0, 0.006);
    for (let i = 0; i < 5; i++) part(g, B(0.038, 0.003, 0.025), slotM, 0, -0.04 - i * 0.017, -0.012 - i * 0.0042, 0.37);
    triggerGroup(g, metalM, 0.04, -0.028);
  } else {
    // pistol
    part(g, RB(0.03, 0.034, 0.2, 0.006), bodyM, 0, 0.05, 0.06);
    for (const sx of [-1, 1]) slots(g, slotM, 6, sx * 0.0152, 0.05, -0.03, 0.008, 0.001, 0.026, 0.003);
    part(g, B(0.002, 0.014, 0.04), slotM, -0.0155, 0.058, 0.07);
    part(g, B(0.016, 0.008, 0.006), metalM, 0, 0.071, -0.03);
    part(g, B(0.005, 0.008, 0.005), metalM, 0, 0.071, 0.15);
    part(g, RB(0.028, 0.03, 0.165, 0.006), blackM, 0, 0.018, 0.06);
    rail(g, 0.05, blackM, 0, 0.0, 0.11, 0.02);
    profile(g, [[-0.03, 0.01], [0.02, 0.01], [0.004, -0.1], [-0.05, -0.1]], 0.03, furnM, 0, 0.005);
    for (let i = 0; i < 5; i++) part(g, B(0.031, 0.003, 0.03), slotM, 0, -0.02 - i * 0.015, -0.013 - i * 0.004, 0.22);
    part(g, RB(0.032, 0.008, 0.05, 0.003), blackM, 0, -0.1, -0.024);
    triggerGroup(g, metalM, 0.035, -0.008);
    // hammer, beavertail, slide stop, takedown, sights with dots, barrel crown
    part(g, RB(0.008, 0.02, 0.012, 0.003), metalM, 0, 0.065, -0.045, -0.4);
    part(g, RB(0.026, 0.008, 0.03, 0.003), blackM, 0, 0.03, -0.045, 0.3);
    part(g, RB(0.004, 0.008, 0.035, 0.002), metalM, -0.017, 0.032, 0.04);
    part(g, CYL(0.004, 0.004, 0.034, 8), metalM, 0, 0.03, 0.075, 0, 0, Math.PI / 2);
    part(g, B(0.004, 0.004, 0.002), new THREE.MeshStandardMaterial({ color: '#d8ffe8', emissive: '#5dff9a', emissiveIntensity: 0.8 }), 0, 0.076, 0.153);
    for (const sx of [-1, 1]) part(g, B(0.003, 0.003, 0.002), new THREE.MeshStandardMaterial({ color: '#d8ffe8', emissive: '#5dff9a', emissiveIntensity: 0.8 }), sx * 0.005, 0.074, -0.034);
    tube(g, 0.009, 0.009, 0.006, metalM, 0, 0.05, 0.158);
    tube(g, 0.005, 0.005, 0.004, slotM, 0, 0.05, 0.1615);
  }

  // ================= magazine =================
  if (kind === 'rifle') {
    const ext = mag.id === 'ext' ? 1.45 : 1;
    if (mag.id === 'drum') {
      part(g, RB(0.03, 0.05, 0.055, 0.006), blackM, 0, -0.04, L.magZ);
      part(g, CYL(0.078, 0.078, 0.052, 26), furnM, 0, -0.15, L.magZ + 0.02, 0, 0, Math.PI / 2);
      for (const sx of [-1, 1]) part(g, CYL(0.06, 0.06, 0.004, 26), blackM, sx * 0.027, -0.15, L.magZ + 0.02, 0, 0, Math.PI / 2);
      part(g, CYL(0.022, 0.022, 0.062, 12), brightM, 0, -0.15, L.magZ + 0.02, 0, 0, Math.PI / 2);
    } else {
      const s = new THREE.Shape();
      const z0 = L.magZ - 0.03;
      s.moveTo(z0, -0.02);
      s.lineTo(z0 + 0.065, -0.02);
      s.quadraticCurveTo(z0 + 0.08, -0.1 * ext, z0 + 0.14 * ext, -0.19 * ext);
      s.lineTo(z0 + 0.085 * ext, -0.215 * ext);
      s.quadraticCurveTo(z0 + 0.02, -0.12 * ext, z0, -0.02);
      profile(g, s, 0.03, mag.id === 'fast' ? furnM : blackM, 0, 0.004);
      for (let i = 1; i < 4; i++) {
        const t = i / 4;
        part(g, B(0.032, 0.004, 0.05), slotM, 0, -0.02 - 0.18 * ext * t, z0 + 0.04 + 0.09 * ext * t * t, 0.5 * t);
      }
      if (mag.id === 'fast') {
        profile(g, s, 0.03, blackM, 0.033, 0.004);
        part(g, B(0.068, 0.02, 0.05), new THREE.MeshStandardMaterial({ color: '#d8c070', roughness: 0.8 }), 0.016, -0.09, z0 + 0.07);
      }
    }
  } else if (kind === 'smg') {
    const len = mag.id === 'ext' ? 0.2 : 0.13;
    if (mag.id === 'drum') {
      part(g, RB(0.028, 0.05, 0.04, 0.006), blackM, 0, -0.035, L.magZ);
      part(g, CYL(0.062, 0.062, 0.048, 24), furnM, 0, -0.12, L.magZ, 0, 0, Math.PI / 2);
      part(g, CYL(0.02, 0.02, 0.054, 12), brightM, 0, -0.12, L.magZ, 0, 0, Math.PI / 2);
    } else {
      part(g, RB(0.026, len, 0.04, 0.005), mag.id === 'fast' ? furnM : blackM, 0, -0.01 - len / 2, L.magZ, 0.08);
      part(g, RB(0.03, 0.012, 0.046, 0.004), blackM, 0, -0.015 - len, L.magZ + 0.008, 0.08);
      for (let i = 0; i < 4; i++) part(g, B(0.027, 0.002, 0.03), slotM, 0, -0.03 - i * len * 0.22, L.magZ + 0.002 + i * 0.002);
      if (mag.id === 'fast') part(g, RB(0.026, len, 0.04, 0.005), blackM, 0.03, -0.01 - len / 2, L.magZ, 0.08);
    }
  } else if (kind === 'pistol') {
    if (mag.id === 'ext' || mag.id === 'fast') {
      const len = mag.id === 'ext' ? 0.12 : 0.03;
      part(g, RB(0.026, len, 0.034, 0.005), mag.id === 'fast' ? furnM : blackM, 0, -0.1 - len / 2, -0.03, 0.22);
    } else if (mag.id === 'drum') {
      part(g, CYL(0.05, 0.05, 0.04, 22), furnM, 0, -0.15, -0.045, 0, 0, Math.PI / 2);
      part(g, CYL(0.016, 0.016, 0.046, 10), brightM, 0, -0.15, -0.045, 0, 0, Math.PI / 2);
    }
  } else if (mag.id === 'drum' || mag.id === 'ext') {
    tube(g, 0.016, 0.016, mag.id === 'drum' ? 0.62 : 0.54, metalM, 0, -0.026, 0.42);
  }

  // ================= stock =================
  if (kind !== 'pistol') {
    const sz = L.stockZ;
    if (stock.id === 'fold') {
      for (const [yy, xx] of [[0.03, 0.013], [-0.025, -0.013]]) tube(g, 0.005, 0.005, 0.2, metalM, xx, yy, sz - 0.1, 8);
      part(g, RB(0.042, 0.085, 0.014, 0.005), blackM, 0, 0.003, sz - 0.205);
      part(g, CYL(0.008, 0.008, 0.05, 10), brightM, 0, 0.0, sz + 0.005, 0, 0, Math.PI / 2);
    } else if (stock.id === 'heavy') {
      profile(g, [[sz + 0.01, 0.05], [sz - 0.26, 0.06], [sz - 0.27, -0.06], [sz - 0.2, -0.07], [sz - 0.1, -0.03], [sz + 0.01, -0.02]], 0.05, furnM, 0, 0.008);
      part(g, RB(0.054, 0.135, 0.028, 0.008), blackM, 0, -0.003, sz - 0.275);
      part(g, RB(0.03, 0.02, 0.1, 0.006), blackM, 0, 0.065, sz - 0.15);
    } else if (kind === 'rifle') {
      profile(g, [[sz + 0.01, 0.045], [sz - 0.25, 0.0], [sz - 0.25, -0.095], [sz - 0.12, -0.07], [sz + 0.01, -0.02]], 0.042, furnM, 0, 0.007);
      part(g, RB(0.046, 0.1, 0.02, 0.006), blackM, 0, -0.045, sz - 0.255, -0.1);
    } else if (kind === 'smg') {
      tube(g, 0.006, 0.006, 0.16, metalM, 0.016, 0.02, sz - 0.08, 8);
      tube(g, 0.006, 0.006, 0.16, metalM, -0.016, 0.02, sz - 0.08, 8);
      part(g, RB(0.044, 0.08, 0.016, 0.006), blackM, 0, 0.005, sz - 0.16);
    } else {
      profile(g, [[sz + 0.01, 0.05], [sz - 0.28, 0.02], [sz - 0.29, -0.09], [sz - 0.15, -0.07], [sz + 0.01, -0.02]], 0.044, furnM, 0, 0.007);
      part(g, RB(0.048, 0.11, 0.02, 0.006), blackM, 0, -0.035, sz - 0.29, -0.1);
    }
  } else if (stock.id !== 'none') {
    tube(g, 0.005, 0.005, 0.15, metalM, 0, 0.0, -0.12, 8);
    part(g, RB(0.032, 0.07, 0.012, 0.004), blackM, 0, -0.012, -0.2);
  }

  // ================= muzzle =================
  const muz = findAtt('muzzle', loadout.muzzle);
  let mzEnd = L.muzzleZ;
  const my = kind === 'pistol' ? 0.05 : kind === 'shotgun' ? 0.042 : kind === 'smg' ? 0.03 : 0.022;
  if (muz.id === 'supp') {
    tube(g, 0.023, 0.023, 0.18, blackM, 0, my, mzEnd + 0.09, 18);
    for (let i = 0; i < 3; i++) tube(g, 0.0245, 0.0245, 0.006, metalM, 0, my, mzEnd + 0.02 + i * 0.07, 18);
    tube(g, 0.008, 0.008, 0.004, slotM, 0, my, mzEnd + 0.181);
    mzEnd += 0.18;
  } else if (muz.id === 'comp') {
    tube(g, 0.018, 0.018, 0.065, metalM, 0, my, mzEnd + 0.032, 12);
    for (let i = 0; i < 3; i++) part(g, B(0.038, 0.004, 0.008), slotM, 0, my + 0.01, mzEnd + 0.015 + i * 0.016);
    mzEnd += 0.065;
  } else if (muz.id === 'brake') {
    part(g, RB(0.05, 0.032, 0.075, 0.006), metalM, 0, my, mzEnd + 0.037);
    for (let i = 0; i < 3; i++) part(g, B(0.052, 0.022, 0.009), slotM, 0, my, mzEnd + 0.016 + i * 0.02);
    mzEnd += 0.075;
  }

  // ================= sight =================
  const sight = findAtt('sight', loadout.sight);
  const ry = L.railY, rz = L.railZ;
  if (sight.id !== 'none' || kind === 'smg' || kind === 'shotgun') rail(g, kind === 'pistol' ? 0.06 : 0.14, blackM, 0, ry - 0.004, rz, 0.022);
  const glassM = new THREE.MeshStandardMaterial({ color: '#3a6d8a', roughness: 0.05, metalness: 0.9, transparent: true, opacity: 0.7 });
  if (sight.id === 'dot') {
    part(g, RB(0.03, 0.015, 0.05, 0.004), blackM, 0, ry + 0.01, rz);
    tube(g, 0.019, 0.019, 0.055, blackM, 0, ry + 0.04, rz, 18);
    part(g, new THREE.CircleGeometry(0.015, 16), glassM, 0, ry + 0.04, rz + 0.028);
    part(g, new THREE.CircleGeometry(0.003, 8), new THREE.MeshBasicMaterial({ color: '#ff2020' }), 0, ry + 0.04, rz - 0.024, 0, Math.PI);
    part(g, CYL(0.006, 0.006, 0.012, 8), blackM, 0.022, ry + 0.04, rz, 0, 0, Math.PI / 2);
  } else if (sight.id === 'holo') {
    part(g, RB(0.045, 0.016, 0.075, 0.004), blackM, 0, ry + 0.012, rz);
    part(g, RB(0.006, 0.052, 0.024, 0.002), blackM, 0.021, ry + 0.042, rz + 0.022);
    part(g, RB(0.006, 0.052, 0.024, 0.002), blackM, -0.021, ry + 0.042, rz + 0.022);
    part(g, RB(0.048, 0.008, 0.026, 0.003), blackM, 0, ry + 0.07, rz + 0.022);
    part(g, B(0.036, 0.044, 0.002), glassM, 0, ry + 0.044, rz + 0.022);
    part(g, RB(0.02, 0.014, 0.028, 0.004), blackM, 0.016, ry + 0.022, rz - 0.02);
  } else if (sight.id === 'scope') {
    for (const dz of [-0.04, 0.04]) part(g, RB(0.028, 0.03, 0.016, 0.004), blackM, 0, ry + 0.022, rz + dz);
    tube(g, 0.017, 0.017, 0.16, blackM, 0, ry + 0.045, rz, 18);
    tube(g, 0.026, 0.017, 0.05, blackM, 0, ry + 0.045, rz + 0.1, 18);
    tube(g, 0.017, 0.022, 0.045, blackM, 0, ry + 0.045, rz - 0.1, 18);
    part(g, new THREE.CircleGeometry(0.024, 18), glassM, 0, ry + 0.045, rz + 0.126);
    part(g, CYL(0.009, 0.009, 0.022, 10), blackM, 0, ry + 0.07, rz);
    part(g, CYL(0.009, 0.009, 0.022, 10), blackM, 0.026, ry + 0.045, rz, 0, 0, Math.PI / 2);
  } else if (kind === 'rifle') {
    part(g, B(0.026, 0.016, 0.022), metalM, 0, ry - 0.002, rz - 0.06);
  }

  // ================= underbarrel =================
  const under = findAtt('under', loadout.under);
  if (under.id !== 'none' && kind !== 'pistol') rail(g, 0.08, blackM, 0, L.underY - 0.024, L.underZ, 0.022);
  if (under.id === 'grip') {
    part(g, CYL(0.016, 0.018, 0.09, 12), furnM, 0, L.underY - 0.075, L.underZ);
    for (let i = 0; i < 4; i++) part(g, CYL(0.0185, 0.0185, 0.004, 12), blackM, 0, L.underY - 0.05 - i * 0.018, L.underZ);
  } else if (under.id === 'angled') {
    profile(g, [[L.underZ - 0.05, L.underY - 0.03], [L.underZ + 0.04, L.underY - 0.03], [L.underZ - 0.02, L.underY - 0.075]], 0.03, furnM, 0, 0.005);
  }

  // ================= laser =================
  const laser = findAtt('laser', loadout.laser);
  let beam = null;
  const laserOrigin = new THREE.Object3D();
  if (laser.id !== 'none') {
    const lx = kind === 'pistol' ? 0 : L.laserX;
    const ly = kind === 'pistol' ? -0.004 : L.underY + 0.02;
    part(g, RB(0.026, 0.026, 0.062, 0.005), blackM, lx, ly, L.laserZ);
    part(g, B(0.008, 0.005, 0.012), new THREE.MeshStandardMaterial({ color: laser.color, emissive: laser.color, emissiveIntensity: 0.6 }), lx + (kind === 'pistol' ? 0 : 0.014), ly + 0.01, L.laserZ - 0.015);
    part(g, new THREE.CircleGeometry(0.007, 12), new THREE.MeshBasicMaterial({ color: laser.color }), lx, ly, L.laserZ + 0.0315);
    laserOrigin.position.set(lx, ly, L.laserZ + 0.03);
    g.add(laserOrigin);
    const bm = new THREE.MeshBasicMaterial({
      color: laser.color, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false,
    });
    beam = new THREE.Mesh(new THREE.CylinderGeometry(0.0025, 0.0025, 1, 6, 1, true), bm);
    beam.geometry.translate(0, 0.5, 0);
    beam.geometry.rotateX(Math.PI / 2);
    beam.position.copy(laserOrigin.position);
    beam.scale.z = 12;
    beam.renderOrder = 5;
    g.add(beam);
  }

  // --- anchors
  const gripR = new THREE.Object3D();
  gripR.position.set(0, -0.03, -0.01);
  g.add(gripR);
  const gripL = new THREE.Object3D();
  gripL.position.set(...L.gripL);
  if (under.id !== 'none' && kind !== 'pistol') gripL.position.set(0, L.underY - 0.08, L.underZ);
  g.add(gripL);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, kind === 'pistol' ? 0.05 : 0.03, mzEnd + 0.01);
  g.add(muzzle);

  // muzzle flash (hidden; game toggles it)
  const flash = makeFlash();
  flash.visible = false;
  muzzle.add(flash);

  g.userData = { gripR, gripL, muzzle, flash, beam, laserOrigin, kind, weaponId };
  g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  // Collapse ~150 parts into a handful of draw calls (flash + laser beam stay separate).
  mergeMeshes(g, { keep: (o) => o === flash || o === beam });
  return g;
}

let flashTex = null;
function makeFlash() {
  if (!flashTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(255,255,230,1)');
    gr.addColorStop(0.25, 'rgba(255,200,90,0.9)');
    gr.addColorStop(0.6, 'rgba(255,120,20,0.35)');
    gr.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = gr;
    x.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const r = i % 2 ? 22 : 64;
      x.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r);
    }
    x.fill();
    flashTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.MeshBasicMaterial({ map: flashTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  const g = new THREE.Group();
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.22, 0.22), m);
  g.add(front);
  const h = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.36), m);
  h.rotation.x = Math.PI / 2;
  h.position.z = 0.12;
  g.add(h);
  const v = new THREE.Mesh(new THREE.PlaneGeometry(0.36, 0.16), m);
  v.rotation.y = Math.PI / 2;
  v.position.z = 0.12;
  g.add(v);
  return g;
}
