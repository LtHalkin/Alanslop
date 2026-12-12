import * as THREE from 'three';
import { mergeMeshes } from './merge.js';

export const MAPS = [
  { id: 'station', name: 'DEAD END STATION', sub: 'Derelict subway platform' },
  { id: 'roof', name: 'SKYLINE ROOF', sub: 'Rooftop at midnight' },
];

// Play-area bounds and ceiling height of the current map (set by buildArena).
export const BOUNDS = { minX: -13, maxX: 13, minZ: -19, maxZ: 19 };
let CEIL = 5;

export function buildArena(id = 'station') {
  const map = MAPS.find((m) => m.id === id) || MAPS[0];
  const a = map.id === 'roof' ? buildRoof() : buildStation();
  a.map = map;
  // nav points: free grid cells
  a.nav = [];
  for (let x = BOUNDS.minX + 1; x <= BOUNDS.maxX - 1; x += 1.5) {
    for (let z = BOUNDS.minZ + 1; z <= BOUNDS.maxZ - 1; z += 1.5) {
      if (!circleBlocked(a.boxes, x, z, 0.75)) a.nav.push(new THREE.Vector3(x, 0, z));
    }
  }
  // Collapse hundreds of static props into a few draw calls.
  mergeMeshes(a.group, { keep: (o) => o.userData.keep || o.isLight });
  return a;
}

function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 4;
  return t;
}

function grime(g, w, h, n, a) {
  for (let i = 0; i < n; i++) {
    g.fillStyle = `rgba(0,0,0,${Math.random() * a})`;
    const r = 4 + Math.random() * 30;
    g.beginPath();
    g.arc(Math.random() * w, Math.random() * h, r, 0, Math.PI * 2);
    g.fill();
  }
}

// "Dead End Station" — a derelict subway platform.
function buildStation() {
  Object.assign(BOUNDS, { minX: -13, maxX: 13, minZ: -19, maxZ: 19 });
  CEIL = 5;
  const group = new THREE.Group();
  const boxes = []; // collision/bullet AABBs

  const floorTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#3a3936';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) {
      const v = 50 + Math.random() * 14;
      g.fillStyle = `rgb(${v},${v - 1},${v - 3})`;
      g.fillRect(x * 64 + 1, y * 64 + 1, 62, 62);
    }
    grime(g, w, h, 120, 0.12);
  }, [13, 19]);
  const wallTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#6d6a62';
    g.fillRect(0, 0, w, h);
    for (let y = 0; y < 32; y++) for (let x = 0; x < 16; x++) {
      const v = 175 + Math.random() * 25;
      g.fillStyle = `rgb(${v},${v - 4},${v - 14})`;
      g.fillRect(x * 32 + ((y % 2) * 16) + 1, y * 16 + 1, 30, 14);
    }
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(0,0,0,0.15)');
    gr.addColorStop(0.7, 'rgba(30,20,10,0.35)');
    gr.addColorStop(1, 'rgba(20,15,5,0.75)');
    g.fillStyle = gr;
    g.fillRect(0, 0, w, h);
    grime(g, w, h, 60, 0.18);
  }, [8, 1]);
  const concreteTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#76736c';
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2000; i++) {
      const v = 90 + Math.random() * 60;
      g.fillStyle = `rgba(${v},${v},${v - 5},0.25)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    grime(g, w, h, 30, 0.2);
    g.fillStyle = '#d6b41e';
    for (let i = 0; i < 6; i++) {
      g.save(); g.translate(i * 48, 0); g.transform(1, 0, -0.6, 1, 0, 0);
      g.fillRect(0, h - 40, 22, 40); g.restore();
    }
  });

  const floorM = new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.85, metalness: 0.05 });
  const wallM = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.55 });
  const concreteM = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.9 });
  const darkM = new THREE.MeshStandardMaterial({ color: '#1a1a1c', roughness: 0.7, metalness: 0.4 });
  const pillarM = new THREE.MeshStandardMaterial({ color: '#2a3138', roughness: 0.5, metalness: 0.5 });
  const crateM = new THREE.MeshStandardMaterial({
    map: canvasTex(128, 128, (g) => {
      g.fillStyle = '#5a4630'; g.fillRect(0, 0, 128, 128);
      g.strokeStyle = '#3a2a18'; g.lineWidth = 10; g.strokeRect(5, 5, 118, 118);
      g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 128); g.stroke();
      for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,0.15)'; g.fillRect(0, i * 16, 128, 2); }
    }), roughness: 0.9,
  });

  const W = BOUNDS.maxX - BOUNDS.minX, D = BOUNDS.maxZ - BOUNDS.minZ, H = 5;

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D), floorM);
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);
  // yellow platform edge line
  const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.35, D), new THREE.MeshStandardMaterial({ color: '#c9a417', roughness: 0.8 }));
  edge.rotation.x = -Math.PI / 2;
  edge.position.set(9.6, 0.005, 0);

  const ceil = new THREE.Mesh(new THREE.PlaneGeometry(W, D), new THREE.MeshStandardMaterial({ color: '#121214', roughness: 1 }));
  ceil.rotation.x = Math.PI / 2;
  ceil.position.y = H;
  group.add(ceil);

  function addBox(x, y, z, w, h, d, m, collide = true, shadow = true) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
    mesh.position.set(x, y + h / 2, z);
    mesh.castShadow = shadow;
    mesh.receiveShadow = true;
    group.add(mesh);
    if (collide) boxes.push(new THREE.Box3().setFromObject(mesh));
    return mesh;
  }

  // walls
  const wallTexZ = wallTex.clone(); wallTexZ.repeat.set(10, 1); wallTexZ.needsUpdate = true;
  const wallTexX = wallTex.clone(); wallTexX.repeat.set(7, 1); wallTexX.needsUpdate = true;
  const wallMZ = wallM.clone(); wallMZ.map = wallTexZ;
  const wallMX = wallM.clone(); wallMX.map = wallTexX;
  addBox(BOUNDS.minX - 0.5, 0, 0, 1, H, D + 2, wallMZ, true, false);
  addBox(BOUNDS.maxX + 0.5, 0, 0, 1, H, D + 2, wallMZ, true, false);
  addBox(0, 0, BOUNDS.minZ - 0.5, W + 2, H, 1, wallMX, true, false);
  addBox(0, 0, BOUNDS.maxZ + 0.5, W + 2, H, 1, wallMX, true, false);

  // station signs on the west wall
  const signTex = canvasTex(1024, 128, (g, w, h) => {
    g.fillStyle = '#0b0b0c'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#f2f2f2';
    g.font = 'bold 76px Helvetica, Arial, sans-serif';
    g.textBaseline = 'middle';
    g.fillText('Dead End St', 40, h / 2 + 4);
    const cols = ['#e2382b', '#f6a01a', '#2f8f3a'];
    cols.forEach((c, i) => { g.fillStyle = c; g.beginPath(); g.arc(820 + i * 72, h / 2, 30, 0, Math.PI * 2); g.fill(); });
    g.fillStyle = '#111'; g.font = 'bold 36px Helvetica, Arial';
    ['D', 'E', '9'].forEach((t, i) => g.fillText(t, 808 + i * 72, h / 2 + 2));
  });
  for (const z of [-11, 11]) {
    const s = new THREE.Mesh(new THREE.PlaneGeometry(6, 0.75), new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.4 }));
    s.position.set(BOUNDS.minX + 0.02, 3.2, z);
    s.rotation.y = Math.PI / 2;
    group.add(s);
  }
  // posters (abstract, original)
  const posterCols = [['#ff3d6e', '#1c1c1c'], ['#ffd23d', '#2b2bff'], ['#9b5cff', '#101010'], ['#e8e8e8', '#ff4d00']];
  posterCols.forEach(([a, b], i) => {
    const t = canvasTex(128, 192, (g, w, h) => {
      g.fillStyle = b; g.fillRect(0, 0, w, h);
      g.fillStyle = a;
      g.beginPath(); g.arc(w / 2, h * 0.42, 40, 0, Math.PI * 2); g.fill();
      g.fillRect(14, h - 46, w - 28, 10);
      g.fillRect(14, h - 30, w - 60, 8);
      g.fillStyle = 'rgba(255,255,255,0.08)'; g.fillRect(0, 0, w, 30);
    });
    const p = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 1.65), new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }));
    p.position.set(BOUNDS.minX + 0.02, 1.7, -3 + i * 2.2 - 1);
    p.rotation.y = Math.PI / 2;
    group.add(p);
  });

  // subway train along the east side (solid cover)
  const trainTex = canvasTex(1024, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#9aa0a6'); gr.addColorStop(0.5, '#c4c9ce'); gr.addColorStop(1, '#6d7278');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(0,0,0,0.08)'; g.fillRect(i * 26, 0, 2, h); }
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#ffe9b8'; g.fillRect(40 + i * 165, 60, 110, 70);
      g.fillStyle = 'rgba(0,0,0,0.25)'; g.fillRect(40 + i * 165, 60, 110, 8);
    }
    g.fillStyle = '#c0392b'; g.fillRect(0, 170, w, 10);
    g.font = 'bold 40px Helvetica'; g.fillStyle = '#e2382b';
    g.beginPath(); g.arc(980, 100, 26, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#fff'; g.fillText('D', 966, 114);
    for (let i = 0; i < 20; i++) {
      g.strokeStyle = ['#ff3d6e', '#3dc1ff', '#ffd23d', '#7dff9a'][i % 4];
      g.lineWidth = 6; g.beginPath();
      const x = 60 + Math.random() * 900;
      g.moveTo(x, 200 + Math.random() * 40);
      g.bezierCurveTo(x + 30, 150, x + 60, 250, x + 90, 190 + Math.random() * 40);
      g.stroke();
    }
  });
  const emis = canvasTex(1024, 256, (g, w, h) => {
    g.fillStyle = '#000'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = '#c9a76a'; g.fillRect(40 + i * 165, 68, 110, 62); }
  });
  const trainM = new THREE.MeshStandardMaterial({ map: trainTex, emissiveMap: emis, emissive: new THREE.Color('#ffffff'), emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.6 });
  const train = addBox(11.6, 0.15, -2, 3, 3.3, 22, darkM);
  train.material = [trainM, trainM, darkM, darkM, darkM, darkM];
  const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = shadow;
    o.receiveShadow = true;
    group.add(o);
    return o;
  };
  const steelM = new THREE.MeshStandardMaterial({ color: '#8b9096', roughness: 0.35, metalness: 0.8 });
  // train roof, skirt, doors, headlights
  const roof = put(new THREE.CylinderGeometry(1.5, 1.5, 22, 24, 1, false, 0, Math.PI), steelM, 11.6, 3.45, -2, Math.PI / 2, 0, Math.PI / 2);
  roof.scale.set(1, 1, 0.22);
  put(new THREE.BoxGeometry(2.9, 0.18, 21.6), new THREE.MeshStandardMaterial({ color: '#0d0d0e', roughness: 0.9 }), 11.6, 0.06, -2);
  const doorM = new THREE.MeshStandardMaterial({ color: '#7d8288', roughness: 0.3, metalness: 0.8 });
  const doorWin = new THREE.MeshStandardMaterial({ color: '#2a2418', emissive: '#c9a76a', emissiveIntensity: 0.9, roughness: 0.1 });
  for (const z of [-10.5, -4.3, 1.9, 7.2]) {
    for (const dz of [-0.33, 0.33]) {
      put(new THREE.BoxGeometry(0.05, 2.15, 0.64), doorM, 10.08, 1.25, z + dz);
      put(new THREE.PlaneGeometry(0.4, 0.75), doorWin, 10.05, 1.75, z + dz, 0, -Math.PI / 2, 0);
    }
    put(new THREE.BoxGeometry(0.03, 2.2, 0.02), new THREE.MeshStandardMaterial({ color: '#111' }), 10.04, 1.25, z);
    put(new THREE.BoxGeometry(0.06, 0.06, 1.4), darkM, 10.07, 2.37, z);
  }
  const headM = new THREE.MeshBasicMaterial({ color: '#fff6dc' });
  for (const x of [10.6, 12.6]) put(new THREE.CircleGeometry(0.13, 16), headM, x, 0.75, 9.01, 0, 0, 0, false);
  put(new THREE.PlaneGeometry(1.4, 0.3), new THREE.MeshBasicMaterial({ color: '#ff8a1f' }), 11.6, 2.9, 9.01, 0, 0, 0, false);
  put(new THREE.PlaneGeometry(1.2, 1.0), new THREE.MeshStandardMaterial({ color: '#1b2026', roughness: 0.05, metalness: 0.7 }), 11.6, 2.0, 9.01, 0, 0, 0, false);

  // tactile strip along the platform edge
  const tactTex = canvasTex(64, 64, (g2) => {
    g2.fillStyle = '#c9a417'; g2.fillRect(0, 0, 64, 64);
    g2.fillStyle = '#a58612';
    for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g2.beginPath(); g2.arc(8 + x * 16, 8 + y * 16, 5, 0, Math.PI * 2); g2.fill(); }
  }, [2, 60]);
  put(new THREE.PlaneGeometry(0.6, D), new THREE.MeshStandardMaterial({ map: tactTex, roughness: 0.7 }), 9.6, 0.006, 0, -Math.PI / 2, 0, 0, false);

  // pillars: riveted steel I-beams with hazard wraps
  const hazTex = canvasTex(128, 32, (g2, w2, h2) => {
    g2.fillStyle = '#e0b31a'; g2.fillRect(0, 0, w2, h2);
    g2.fillStyle = '#111';
    for (let i = -2; i < 10; i++) { g2.beginPath(); g2.moveTo(i * 16, h2); g2.lineTo(i * 16 + 8, h2); g2.lineTo(i * 16 + 8 + h2, 0); g2.lineTo(i * 16 + h2, 0); g2.fill(); }
  }, [2, 1]);
  const hazM = new THREE.MeshStandardMaterial({ map: hazTex, roughness: 0.6 });
  const rivetGeo = new THREE.SphereGeometry(0.018, 6, 4);
  const pillarList = [];
  for (const x of [-5, 5]) for (const z of [-14, -7, 0, 7, 14]) if (!(x === 5 && z === 0)) pillarList.push([x, z]);
  const rivets = new THREE.InstancedMesh(rivetGeo, pillarM, pillarList.length * 2 * 2 * 14);
  let ri = 0;
  const mt = new THREE.Matrix4();
  for (const [x, z] of pillarList) {
    put(new THREE.BoxGeometry(0.12, H, 0.62), pillarM, x, H / 2, z);
    for (const s of [-1, 1]) {
      put(new THREE.BoxGeometry(0.8, H, 0.08), pillarM, x, H / 2, z + s * 0.35);
      for (const sx of [-1, 1]) for (let k = 0; k < 14; k++) {
        mt.makeTranslation(x + sx * 0.3, 0.9 + k * 0.28, z + s * 0.395);
        rivets.setMatrixAt(ri++, mt);
      }
    }
    put(new THREE.BoxGeometry(0.86, 0.85, 0.86), hazM, x, 0.43, z);
    put(new THREE.BoxGeometry(1.0, 0.08, 1.0), darkM, x, 0.04, z);
    put(new THREE.BoxGeometry(1.1, 0.25, 0.9), pillarM, x, H - 0.5, z);
    boxes.push(new THREE.Box3(new THREE.Vector3(x - 0.43, 0, z - 0.43), new THREE.Vector3(x + 0.43, H, z + 0.43)));
  }
  rivets.count = ri;
  group.add(rivets);

  // ticket booth (center cover)
  const woodM = new THREE.MeshStandardMaterial({ color: '#3b2a20', roughness: 0.55 });
  const trimM = new THREE.MeshStandardMaterial({ color: '#b08d3c', roughness: 0.3, metalness: 0.9 });
  put(new THREE.BoxGeometry(2.6, 1.05, 2.6), woodM, 0, 0.525, 0);
  put(new THREE.BoxGeometry(2.7, 0.06, 2.7), trimM, 0, 1.07, 0);
  for (const [px, pz] of [[-1.27, -1.27], [1.27, -1.27], [-1.27, 1.27], [1.27, 1.27], [0, 1.27], [0, -1.27], [1.27, 0], [-1.27, 0]]) {
    put(new THREE.BoxGeometry(0.08, 1.4, 0.08), trimM, px, 1.8, pz);
  }
  const winM = new THREE.MeshStandardMaterial({ color: '#f5d389', emissive: '#b8862c', emissiveIntensity: 0.7, roughness: 0.15, metalness: 0.2, transparent: true, opacity: 0.85 });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    for (const o of [-0.63, 0.63]) {
      const cx = Math.sin(a) * 1.29 + Math.cos(a) * o, cz = Math.cos(a) * 1.29 - Math.sin(a) * o;
      put(new THREE.PlaneGeometry(1.15, 1.3), winM, cx, 1.8, cz, 0, a, 0, false);
    }
  }
  put(new THREE.BoxGeometry(3.1, 0.16, 3.1), darkM, 0, 2.58, 0);
  const tokTex = canvasTex(512, 96, (g2, w2, h2) => {
    g2.fillStyle = '#101010'; g2.fillRect(0, 0, w2, h2);
    g2.fillStyle = '#f2d27a'; g2.font = 'bold 64px Helvetica, Arial'; g2.textAlign = 'center'; g2.textBaseline = 'middle';
    g2.fillText('TOKENS', w2 / 2, h2 / 2 + 4);
  });
  const tokM = new THREE.MeshStandardMaterial({ map: tokTex, emissive: '#ffffff', emissiveMap: tokTex, emissiveIntensity: 0.6 });
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    put(new THREE.BoxGeometry(2.4, 0.42, 0.06), [darkM, darkM, darkM, darkM, tokM, darkM], Math.sin(a) * 1.3, 2.88, Math.cos(a) * 1.3, 0, a, 0);
  }
  put(new THREE.BoxGeometry(1.4, 0.05, 0.3), woodM, 0, 1.12, 1.42);
  boxes.push(new THREE.Box3(new THREE.Vector3(-1.32, 0, -1.32), new THREE.Vector3(1.32, 2.66, 1.32)));

  // jersey barriers
  const jShape = new THREE.Shape();
  [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.13, 0.32], [0.09, 1.02], [-0.09, 1.02], [-0.13, 0.32], [-0.3, 0.08]].forEach(([x, y], i) => (i ? jShape.lineTo(x, y) : jShape.moveTo(x, y)));
  const jGeo = new THREE.ExtrudeGeometry(jShape, { depth: 2.4, bevelEnabled: true, bevelThickness: 0.02, bevelSize: 0.015, bevelSegments: 1 });
  jGeo.translate(0, 0, -1.2);
  const jM = new THREE.MeshStandardMaterial({ map: concreteTex, roughness: 0.92 });
  const barriers = [[-8, -10, 0], [7.2, 11, 0.0], [2.8, -6.5, 0], [-2.8, 6.5, 0], [-9.5, 3.5, 1], [6.5, -14.5, 0], [-6.5, 14.5, 0], [-2.5, -12, 0], [2.5, 12, 0]];
  for (const [x, z, rot] of barriers) {
    put(jGeo, jM, x, 0, z, 0, rot ? 0 : Math.PI / 2, 0);
    put(new THREE.BoxGeometry(rot ? 0.235 : 2.3, 0.08, rot ? 2.3 : 0.235), hazM, x, 0.7, z);
    const w = rot ? 0.6 : 2.4, d = rot ? 2.4 : 0.6;
    boxes.push(new THREE.Box3(new THREE.Vector3(x - w / 2, 0, z - d / 2), new THREE.Vector3(x + w / 2, 1.05, z + d / 2)));
  }
  // crates with plank frames
  const frameM = new THREE.MeshStandardMaterial({ color: '#3d2c1a', roughness: 0.9 });
  for (const [x, z, h] of [[7.6, 3, 1.2], [7.6, 4.3, 2.4], [-9, -15.5, 1.2], [-10.3, -15.5, 1.2], [3.8, 16, 1.2], [-4, -16.5, 2.4], [-10.5, 9, 1.2]]) {
    addBox(x, 0, z, 1.2, h, 1.2, crateM);
    for (let lv = 0; lv < h / 1.2; lv++) {
      const y0 = lv * 1.2;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) put(new THREE.BoxGeometry(0.09, 1.2, 0.09), frameM, x + sx * 0.57, y0 + 0.6, z + sz * 0.57);
      for (const yy of [0.045, 1.155]) for (const s of [-1, 1]) {
        put(new THREE.BoxGeometry(1.22, 0.09, 0.09), frameM, x, y0 + yy, z + s * 0.57);
        put(new THREE.BoxGeometry(0.09, 0.09, 1.22), frameM, x + s * 0.57, y0 + yy, z);
      }
    }
  }
  // benches: slats on steel legs
  const slatM = new THREE.MeshStandardMaterial({ color: '#6b4a2c', roughness: 0.7 });
  for (const z of [-4, 10, -16]) {
    for (let k = 0; k < 3; k++) put(new THREE.BoxGeometry(0.15, 0.04, 2.2), slatM, -12.4 + k * 0.17, 0.46, z);
    for (let k = 0; k < 2; k++) put(new THREE.BoxGeometry(0.03, 0.12, 2.2), slatM, -12.62, 0.68 + k * 0.16, z, 0, 0, -0.12);
    for (const dz of [-0.95, 0.95]) {
      put(new THREE.BoxGeometry(0.5, 0.05, 0.05), steelM, -12.25, 0.42, z + dz);
      put(new THREE.BoxGeometry(0.05, 0.42, 0.05), steelM, -12.05, 0.21, z + dz);
      put(new THREE.BoxGeometry(0.05, 0.85, 0.05), steelM, -12.6, 0.42, z + dz);
    }
    boxes.push(new THREE.Box3(new THREE.Vector3(-12.7, 0, z - 1.1), new THREE.Vector3(-11.95, 0.5, z + 1.1)));
  }
  // trash cans: ribbed bins with liners
  const binM = new THREE.MeshStandardMaterial({ color: '#2f4a33', roughness: 0.55, metalness: 0.5 });
  const bagM = new THREE.MeshStandardMaterial({ color: '#0c0c0c', roughness: 0.3 });
  for (const [x, z] of [[-4.2, -7], [4.2, 7], [-4.2, 14], [4.2, -14]]) {
    put(new THREE.CylinderGeometry(0.3, 0.27, 0.85, 18, 1, true), new THREE.MeshStandardMaterial({ color: '#2f4a33', roughness: 0.55, metalness: 0.5, side: THREE.DoubleSide }), x, 0.425, z);
    put(new THREE.CircleGeometry(0.27, 16), binM, x, 0.02, z, -Math.PI / 2);
    for (const y of [0.15, 0.45, 0.75]) put(new THREE.TorusGeometry(0.3, 0.015, 5, 22), binM, x, y, z, Math.PI / 2);
    put(new THREE.TorusGeometry(0.3, 0.025, 6, 22), steelM, x, 0.85, z, Math.PI / 2);
    const bag = put(new THREE.SphereGeometry(0.29, 14, 8), bagM, x, 0.8, z);
    bag.scale.set(1, 0.35, 1);
    boxes.push(new THREE.Box3(new THREE.Vector3(x - 0.3, 0, z - 0.3), new THREE.Vector3(x + 0.3, 0.85, z + 0.3)));
  }
  // ceiling pipes and conduit
  for (const [x, r, c] of [[-11.6, 0.11, '#4a3b2e'], [-11.1, 0.07, '#5d1f1a'], [-10.75, 0.04, '#777']]) {
    put(new THREE.CylinderGeometry(r, r, D, 10), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.6 }), x, H - 0.3, 0, Math.PI / 2, 0, 0, false);
  }
  for (let z = -18; z <= 18; z += 3) put(new THREE.BoxGeometry(1.2, 0.04, 0.06), steelM, -11.2, H - 0.18, z, 0, 0, 0, false);
  // litter
  const paperM = new THREE.MeshStandardMaterial({ color: '#cfc8b6', roughness: 0.9, side: THREE.DoubleSide });
  for (let k = 0; k < 14; k++) {
    const p = put(new THREE.PlaneGeometry(0.22, 0.3), paperM, (Math.sin(k * 7.3) * 0.5 + 0.5) * 20 - 11, 0.006, (Math.sin(k * 3.1 + 1) * 0.5 + 0.5) * 34 - 17, -Math.PI / 2, 0, k, false);
    p.rotation.y = Math.sin(k) * 0.2;
  }
  // baseboards
  for (const [x, z, w, d] of [[BOUNDS.minX + 0.03, 0, 0.06, D], [0, BOUNDS.minZ + 0.03, W, 0.06], [0, BOUNDS.maxZ - 0.03, W, 0.06]]) {
    put(new THREE.BoxGeometry(w, 0.3, d), new THREE.MeshStandardMaterial({ color: '#1a1714', roughness: 0.8 }), x, 0.15, z, 0, 0, 0, false);
  }

  // ceiling beams & fluorescent strips
  const tubeM = new THREE.MeshStandardMaterial({ color: '#e8f4ff', emissive: '#dff0ff', emissiveIntensity: 2.2 });
  const flick = [];
  for (let z = -17; z <= 17; z += 4.25) {
    addBox(0, H - 0.35, z, W, 0.35, 0.3, darkM, false, false);
    for (const x of [-8, 0, 7]) {
      const flickers = Math.random() < 0.22;
      const t = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.06, 1.6), flickers ? tubeM.clone() : tubeM);
      t.position.set(x, H - 0.42, z + 1.3);
      t.userData.keep = flickers;
      group.add(t);
      const hsg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.08, 1.7), darkM);
      hsg.position.set(x, H - 0.36, z + 1.3);
      group.add(hsg);
      if (flickers) flick.push(t);
    }
  }
  // exit sign
  const exitTex = canvasTex(256, 96, (g, w, h) => {
    g.fillStyle = '#0a2a12'; g.fillRect(0, 0, w, h);
    g.fillStyle = '#3dff6a'; g.font = 'bold 64px Helvetica'; g.textBaseline = 'middle'; g.fillText('EXIT', 50, h / 2 + 3);
  });
  for (const z of [BOUNDS.minZ + 0.03, BOUNDS.maxZ - 0.03]) {
    const e = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.45), new THREE.MeshBasicMaterial({ map: exitTex }));
    e.position.set(-6, 3.6, z);
    if (z > 0) e.rotation.y = Math.PI;
    group.add(e);
    // dark doorway
    const door = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 3), new THREE.MeshBasicMaterial({ color: '#030303' }));
    door.position.set(-6, 1.5, z + (z > 0 ? -0.01 : 0.01));
    if (z > 0) door.rotation.y = Math.PI;
    group.add(door);
  }

  // lights
  const lights = new THREE.Group();
  const hemi = new THREE.HemisphereLight('#9fb4c8', '#2a2018', 0.55);
  lights.add(hemi);
  const sun = new THREE.DirectionalLight('#dfe8ff', 1.3);
  sun.position.set(-6, 14, 5);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -20; sc.right = 20; sc.top = 24; sc.bottom = -24; sc.near = 1; sc.far = 40;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  lights.add(sun, sun.target);
  const pts = [];
  for (const [x, z, c, i] of [[-7, -12, '#cfe2ff', 14], [6, -4, '#ffe2b0', 12], [-6, 6, '#cfe2ff', 14], [4, 14, '#ff9b6b', 10]]) {
    const p = new THREE.PointLight(c, i, 18, 1.6);
    p.position.set(x, H - 0.8, z);
    lights.add(p);
    pts.push(p);
  }
  group.add(lights);

  const spawns = [
    new THREE.Vector3(0, 0, -17), new THREE.Vector3(0, 0, 17),
    new THREE.Vector3(-10, 0, -17.5), new THREE.Vector3(7.5, 0, -17.5),
    new THREE.Vector3(-10.5, 0, 16.5), new THREE.Vector3(7.5, 0, 17.5),
    new THREE.Vector3(-11, 0, 0), new THREE.Vector3(8.5, 0, -8),
  ];

  let ft = 0;
  function update(dt) {
    ft += dt;
    for (let i = 0; i < flick.length; i++) {
      const on = Math.sin(ft * (7 + i * 3)) + Math.sin(ft * (13 + i)) > -0.6 || Math.random() > 0.97;
      flick[i].material.emissiveIntensity = on ? 2.2 : 0.15;
    }
  }

  return { group, boxes, spawns, update, sun, atmosphere: { bg: '#050506', fog: ['#0a0a0c', 0.028], env: 0.22 } };
}

// "Skyline Roof" — a tar-and-gravel rooftop above the city at midnight.
function buildRoof() {
  Object.assign(BOUNDS, { minX: -12, maxX: 12, minZ: -16, maxZ: 16 });
  CEIL = Infinity;
  const group = new THREE.Group();
  const boxes = [];
  const W = BOUNDS.maxX - BOUNDS.minX, D = BOUNDS.maxZ - BOUNDS.minZ;
  let seed = 1337;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

  const put = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0, shadow = true) => {
    const o = new THREE.Mesh(geo, m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = shadow;
    o.receiveShadow = true;
    group.add(o);
    return o;
  };
  const solid = (x0, y0, z0, x1, y1, z1) => boxes.push(new THREE.Box3(new THREE.Vector3(x0, y0, z0), new THREE.Vector3(x1, y1, z1)));
  const block = (x, y, z, w, h, d, m, collide = true, shadow = true) => {
    const o = put(new THREE.BoxGeometry(w, h, d), m, x, y + h / 2, z, 0, 0, 0, shadow);
    if (collide) solid(x - w / 2, y, z - d / 2, x + w / 2, y + h, z + d / 2);
    return o;
  };

  // ---------- textures & materials ----------
  const roofTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#34353a'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 9000; i++) {
      const v = 30 + Math.random() * 50;
      g.fillStyle = `rgba(${v},${v},${v + 4},0.5)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = 3;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 128); g.lineTo(w, i * 128); g.stroke(); }
    g.strokeStyle = 'rgba(120,120,128,0.18)'; g.lineWidth = 2;
    for (let i = 0; i <= 4; i++) { g.beginPath(); g.moveTo(0, i * 128 + 4); g.lineTo(w, i * 128 + 4); g.stroke(); }
    grime(g, w, h, 70, 0.16);
  }, [5, 7]);
  const concTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#777570'; g.fillRect(0, 0, w, h);
    for (let i = 0; i < 2500; i++) {
      const v = 90 + Math.random() * 60;
      g.fillStyle = `rgba(${v},${v},${v - 6},0.25)`;
      g.fillRect(Math.random() * w, Math.random() * h, 2, 2);
    }
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(20,15,10,0.45)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    grime(g, w, h, 30, 0.2);
  }, [6, 1]);
  const brickTex = canvasTex(256, 256, (g, w, h) => {
    g.fillStyle = '#3b2a24'; g.fillRect(0, 0, w, h);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) {
      const r = 110 + Math.random() * 40;
      g.fillStyle = `rgb(${r},${r * 0.48},${r * 0.36})`;
      g.fillRect(x * 32 + (y % 2) * 16 + 1, y * 16 + 1, 30, 14);
    }
    grime(g, w, h, 40, 0.22);
  }, [1, 1]);
  const tagTex = canvasTex(256, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'italic bold 64px Helvetica, Arial';
    g.lineJoin = 'round';
    g.strokeStyle = '#111'; g.lineWidth = 12; g.strokeText('VERSE', 18, 86);
    g.fillStyle = '#e94f9b'; g.fillText('VERSE', 18, 86);
    g.fillStyle = '#ffd23d'; g.fillRect(20, 96, 190, 6);
  });
  tagTex.wrapS = tagTex.wrapT = THREE.ClampToEdgeWrapping;
  const winTex = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = '#07080d'; g.fillRect(0, 0, w, h);
    const cols = ['#ffd99a', '#fff1cf', '#bfe3ff', '#ffb36b'];
    for (let y = 0; y < 30; y++) for (let x = 0; x < 8; x++) {
      if (Math.random() < 0.38) {
        g.fillStyle = cols[(Math.random() * cols.length) | 0];
        g.globalAlpha = 0.45 + Math.random() * 0.55;
        g.fillRect(x * 32 + 7, y * 16 + 40 + 4, 18, 9);
      }
    }
    g.globalAlpha = 1;
  });
  winTex.anisotropy = 1;

  const roofM = new THREE.MeshStandardMaterial({ map: roofTex, roughness: 0.95 });
  const concM = new THREE.MeshStandardMaterial({ map: concTex, roughness: 0.92 });
  const brickM = new THREE.MeshStandardMaterial({ map: brickTex, roughness: 0.85 });
  const copingM = new THREE.MeshStandardMaterial({ color: '#5d636b', roughness: 0.4, metalness: 0.75 });
  const metalM = new THREE.MeshStandardMaterial({ color: '#7a8087', roughness: 0.62, metalness: 0.55 });
  const metalDk = new THREE.MeshStandardMaterial({ color: '#33373c', roughness: 0.6, metalness: 0.6 });
  const darkM = new THREE.MeshStandardMaterial({ color: '#141518', roughness: 0.7 });
  const rustM = new THREE.MeshStandardMaterial({ color: '#6b4632', roughness: 0.85, metalness: 0.35 });
  const woodM = new THREE.MeshStandardMaterial({ color: '#5a4431', roughness: 0.9 });
  const doorM = new THREE.MeshStandardMaterial({ color: '#2c4a3c', roughness: 0.6, metalness: 0.5 });
  const glassM = new THREE.MeshStandardMaterial({ color: '#2f4a5c', roughness: 0.08, metalness: 0.7, emissive: '#0d2230', emissiveIntensity: 1 });
  const bulbM = new THREE.MeshStandardMaterial({ color: '#fff2c8', emissive: '#ffcf7a', emissiveIntensity: 3 });

  // ---------- floor, parapets, facade ----------
  const floor = put(new THREE.PlaneGeometry(W + 2, D + 2), roofM, 0, 0, 0, -Math.PI / 2, 0, 0, false);
  floor.receiveShadow = true;
  const PH = 1.05;
  for (const [x, z, w, d] of [[BOUNDS.minX - 0.25, 0, 0.5, D + 1], [BOUNDS.maxX + 0.25, 0, 0.5, D + 1], [0, BOUNDS.minZ - 0.25, W + 1, 0.5], [0, BOUNDS.maxZ + 0.25, W + 1, 0.5]]) {
    block(x, 0, z, w, PH, d, concM);
    put(new THREE.BoxGeometry(w + 0.12, 0.06, d + 0.12), copingM, x, PH + 0.03, z);
  }
  // building facade dropping away below the parapet
  const fac = put(new THREE.BoxGeometry(W + 1.6, 30, D + 1.6), new THREE.MeshStandardMaterial({ color: '#191a1f', roughness: 0.9 }), 0, -15.02, 0, 0, 0, 0, false);
  fac.receiveShadow = false;
  // roof drains & patches
  for (const [x, z] of [[-11, -15], [11, 15], [11, -15], [-11, 15]]) put(new THREE.CylinderGeometry(0.18, 0.18, 0.04, 12), metalDk, x, 0.02, z, 0, 0, 0, false);
  for (let i = 0; i < 10; i++) {
    const p = put(new THREE.PlaneGeometry(0.8 + rnd() * 1.6, 0.6 + rnd() * 1.2), new THREE.MeshStandardMaterial({ color: '#2a2b30', roughness: 0.97 }), rnd() * 20 - 10, 0.004, rnd() * 28 - 14, -Math.PI / 2, 0, rnd() * 3, false);
    p.castShadow = false;
  }

  // ---------- stair bulkhead (centre cover) ----------
  block(0, 0, 0, 3.2, 2.9, 2.6, brickM);
  put(new THREE.BoxGeometry(3.5, 0.16, 2.9), concM, 0, 2.98, 0);
  put(new THREE.BoxGeometry(3.56, 0.05, 2.96), copingM, 0, 3.08, 0);
  // door with frame, handle, step and caged lamp
  put(new THREE.BoxGeometry(1.0, 2.05, 0.06), doorM, 0.5, 1.03, 1.31);
  for (const dx of [-0.04, 1.04]) put(new THREE.BoxGeometry(0.07, 2.12, 0.1), metalDk, dx, 1.06, 1.31);
  put(new THREE.BoxGeometry(1.15, 0.07, 0.1), metalDk, 0.5, 2.12, 1.31);
  put(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), metalM, 0.88, 1.05, 1.37, 0, 0, Math.PI / 2);
  put(new THREE.BoxGeometry(1.3, 0.14, 0.45), concM, 0.5, 0.07, 1.52);
  put(new THREE.SphereGeometry(0.07, 12, 8), bulbM, 0.5, 2.38, 1.42, 0, 0, 0, false);
  put(new THREE.TorusGeometry(0.085, 0.008, 4, 12), metalDk, 0.5, 2.38, 1.42);
  put(new THREE.TorusGeometry(0.085, 0.008, 4, 12), metalDk, 0.5, 2.38, 1.42, 0, Math.PI / 2, 0);
  put(new THREE.BoxGeometry(0.16, 0.12, 0.1), metalDk, 0.5, 2.48, 1.35);
  // ladder up the back
  for (const lx of [-0.55, -0.05]) put(new THREE.BoxGeometry(0.05, 3.1, 0.05), metalM, lx, 1.55, -1.38);
  for (let i = 0; i < 9; i++) put(new THREE.CylinderGeometry(0.018, 0.018, 0.5, 6), metalM, -0.3, 0.3 + i * 0.32, -1.38, 0, 0, Math.PI / 2);
  // rooftop vents on the bulkhead
  put(new THREE.CylinderGeometry(0.16, 0.16, 0.6, 12), metalM, 1.0, 3.4, -0.6);
  put(new THREE.ConeGeometry(0.3, 0.2, 12), metalM, 1.0, 3.8, -0.6);
  // antenna mast with blinking light
  for (let i = 0; i < 3; i++) put(new THREE.CylinderGeometry(0.03 - i * 0.008, 0.035 - i * 0.008, 1.6, 6), metalM, -1.1, 3.9 + i * 1.6, 0.6);
  const blinkM = new THREE.MeshBasicMaterial({ color: '#ff2a2a' });
  const blink = put(new THREE.SphereGeometry(0.07, 10, 8), blinkM, -1.1, 7.95, 0.6, 0, 0, 0, false);
  blink.userData.keep = true;
  // neon sign on the west wall
  const neonTex = canvasTex(512, 128, (g, w, h) => {
    g.clearRect(0, 0, w, h);
    g.font = 'italic bold 92px Helvetica, Arial';
    g.textAlign = 'center'; g.textBaseline = 'middle';
    g.shadowColor = '#ff2d95'; g.shadowBlur = 24;
    g.strokeStyle = '#ff5fb0'; g.lineWidth = 10; g.strokeText('CYPHER', w / 2, h / 2 + 4);
    g.shadowBlur = 0; g.strokeStyle = '#ffe1f0'; g.lineWidth = 3; g.strokeText('CYPHER', w / 2, h / 2 + 4);
  });
  neonTex.wrapS = neonTex.wrapT = THREE.ClampToEdgeWrapping;
  const neonM = new THREE.MeshBasicMaterial({ map: neonTex, transparent: true, depthWrite: false });
  const neon = put(new THREE.PlaneGeometry(2.6, 0.65), neonM, -1.62, 2.2, 0, 0, -Math.PI / 2, 0, false);
  neon.userData.keep = true;
  put(new THREE.PlaneGeometry(1.7, 0.85), new THREE.MeshStandardMaterial({ map: tagTex, transparent: true, roughness: 0.9, depthWrite: false }), 1.615, 1.1, -0.3, 0, Math.PI / 2, 0, false);
  solid(-1.6, 0, -1.3, 1.6, 3.1, 1.3);

  // ---------- water tower (north-west) ----------
  const wx = -7.6, wz = -11;
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    put(new THREE.BoxGeometry(0.18, 3.3, 0.18), rustM, wx + sx * 1.1, 1.65, wz + sz * 1.1);
    put(new THREE.BoxGeometry(0.4, 0.12, 0.4), concM, wx + sx * 1.1, 0.06, wz + sz * 1.1);
    solid(wx + sx * 1.1 - 0.12, 0, wz + sz * 1.1 - 0.12, wx + sx * 1.1 + 0.12, 3.3, wz + sz * 1.1 + 0.12);
  }
  // X-bracing on all four faces
  const bh = 2.6, bl = Math.hypot(2.2, bh), ba = Math.atan2(bh, 2.2);
  for (const s of [-1, 1]) {
    for (const az of [-1.1, 1.1]) put(new THREE.BoxGeometry(bl, 0.06, 0.06), rustM, wx, 1.75, wz + az, 0, 0, s * ba);
    for (const ax of [-1.1, 1.1]) put(new THREE.BoxGeometry(0.06, 0.06, bl), rustM, wx + ax, 1.75, wz, s * ba, 0, 0);
  }
  for (const az of [-1.1, 1.1]) put(new THREE.BoxGeometry(2.3, 0.08, 0.08), rustM, wx, 0.45, wz + az);
  for (const ax of [-1.1, 1.1]) put(new THREE.BoxGeometry(0.08, 0.08, 2.3), rustM, wx + ax, 0.45, wz);
  put(new THREE.CylinderGeometry(1.75, 1.75, 2.5, 28), woodM, wx, 4.55, wz);
  for (const y of [3.6, 4.55, 5.5]) put(new THREE.TorusGeometry(1.77, 0.035, 5, 32), metalDk, wx, y, wz, Math.PI / 2);
  put(new THREE.ConeGeometry(1.9, 0.9, 28), metalDk, wx, 6.25, wz);
  put(new THREE.CylinderGeometry(1.8, 1.8, 0.12, 28), metalDk, wx, 3.3, wz);
  solid(wx - 1.75, 3.3, wz - 1.75, wx + 1.75, 6.7, wz + 1.75);

  // ---------- AC units ----------
  const acUnit = (x, z, rot) => {
    const w = rot ? 1.4 : 2.2, d = rot ? 2.2 : 1.4;
    block(x, 0.12, z, w, 1.2, d, metalM);
    put(new THREE.BoxGeometry(w + 0.1, 0.12, d + 0.1), metalDk, x, 0.06, z);
    put(new THREE.BoxGeometry(w + 0.06, 0.05, d + 0.06), metalDk, x, 1.345, z);
    // louvred side vents
    const along = rot ? [0, 1] : [1, 0];
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const vx = x + (rot ? s * (w / 2 + 0.005) : -0.8 + i * 0.32);
      const vz = z + (rot ? -0.8 + i * 0.32 : s * (d / 2 + 0.005));
      put(new THREE.BoxGeometry(rot ? 0.02 : 0.22, 0.7, rot ? 0.22 : 0.02), darkM, vx, 0.75, vz);
    }
    // two fans on top
    for (const k of [-0.5, 0.5]) {
      const fx = x + along[0] * k, fz = z + along[1] * k;
      put(new THREE.CylinderGeometry(0.42, 0.42, 0.04, 20), darkM, fx, 1.36, fz);
      put(new THREE.TorusGeometry(0.42, 0.025, 5, 24), metalDk, fx, 1.38, fz, Math.PI / 2);
      for (let b = 0; b < 4; b++) put(new THREE.BoxGeometry(0.8, 0.012, 0.03), metalDk, fx, 1.39, fz, 0, (b * Math.PI) / 4, 0);
      put(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 10), metalDk, fx, 1.4, fz);
    }
    solid(x - w / 2, 0, z - d / 2, x + w / 2, 1.4, z + d / 2);
  };
  acUnit(6.4, -8, 0);
  acUnit(-6.4, 8, 0);
  acUnit(8.8, 2.5, 1);
  acUnit(-8.8, -2.5, 1);

  // ---------- duct runs ----------
  const duct = (x, z0, z1, up) => {
    const len = Math.abs(z1 - z0), zc = (z0 + z1) / 2;
    block(x, 0.25, zc, 0.75, 0.7, len, metalM);
    for (let z = Math.min(z0, z1) + 0.4; z < Math.max(z0, z1); z += 1.2) {
      put(new THREE.BoxGeometry(0.8, 0.04, 0.06), metalDk, x, 0.97, z);
      put(new THREE.BoxGeometry(0.06, 0.25, 0.06), metalDk, x - 0.3, 0.125, z);
      put(new THREE.BoxGeometry(0.06, 0.25, 0.06), metalDk, x + 0.3, 0.125, z);
    }
    block(x, 0.25, up, 0.8, 2.2, 0.8, metalM);
    put(new THREE.BoxGeometry(0.95, 0.35, 0.95), metalDk, x, 2.6, up);
    solid(x - 0.4, 0, zc - len / 2, x + 0.4, 0.95, zc + len / 2);
  };
  duct(3.6, 4.5, 10, 10.4);
  duct(-3.6, -10, -4.5, -10.4);

  // ---------- skylights ----------
  for (const [x, z] of [[4.6, -2.6], [-4.6, 2.6]]) {
    block(x, 0, z, 1.8, 0.45, 1.3, concM);
    const sk = put(new THREE.CylinderGeometry(0.0, 1.0, 0.45, 4, 1), glassM, x, 0.67, z, 0, Math.PI / 4, 0);
    sk.scale.set(1.25, 1, 0.9);
    for (let i = -1; i <= 1; i++) put(new THREE.BoxGeometry(0.03, 0.03, 1.3), metalDk, x + i * 0.45, 0.47, z);
    solid(x - 0.9, 0, z - 0.65, x + 0.9, 0.9, z + 0.65);
  }

  // ---------- planters (low cover between spawns) ----------
  for (const z of [-8.6, 8.6]) {
    block(0, 0, z, 2.6, 0.9, 0.7, concM);
    put(new THREE.BoxGeometry(2.45, 0.05, 0.55), new THREE.MeshStandardMaterial({ color: '#2a1f17', roughness: 1 }), 0, 0.88, z);
    for (let i = 0; i < 5; i++) {
      const st = put(new THREE.ConeGeometry(0.12, 0.5 + rnd() * 0.4, 5), new THREE.MeshStandardMaterial({ color: '#3d3a22', roughness: 1 }), -1 + i * 0.5, 1.1, z, (rnd() - 0.5) * 0.4, 0, (rnd() - 0.5) * 0.5);
      st.castShadow = true;
    }
  }

  // ---------- chimney stacks ----------
  for (const [x, z] of [[2.2, 9.4], [-2.2, -9.4], [10.4, -12.6]]) {
    put(new THREE.CylinderGeometry(0.32, 0.36, 1.7, 14), brickM, x, 0.85, z);
    put(new THREE.CylinderGeometry(0.38, 0.38, 0.12, 14), concM, x, 1.76, z);
    put(new THREE.CylinderGeometry(0.22, 0.22, 0.04, 12), darkM, x, 1.83, z);
    solid(x - 0.34, 0, z - 0.34, x + 0.34, 1.8, z + 0.34);
  }

  // ---------- crates & pallets (south-west corner) ----------
  const crateM2 = new THREE.MeshStandardMaterial({ color: '#6a5033', roughness: 0.85 });
  for (const [x, z, h] of [[-9.8, 13.4, 1.1], [-9.8, 13.4 - 1.15, 2.2], [-8.6, 14.6, 1.1]]) {
    block(x, 0, z, 1.1, h, 1.1, crateM2);
    for (let lv = 0; lv < Math.round(h / 1.1); lv++) {
      for (const s of [-1, 1]) {
        put(new THREE.BoxGeometry(1.14, 0.08, 0.08), woodM, x, lv * 1.1 + 0.04, z + s * 0.52);
        put(new THREE.BoxGeometry(1.14, 0.08, 0.08), woodM, x, lv * 1.1 + 1.06, z + s * 0.52);
        put(new THREE.BoxGeometry(0.08, 1.1, 0.08), woodM, x + s * 0.52, lv * 1.1 + 0.55, z + 0.52);
        put(new THREE.BoxGeometry(0.08, 1.1, 0.08), woodM, x + s * 0.52, lv * 1.1 + 0.55, z - 0.52);
      }
    }
  }
  for (let i = 0; i < 4; i++) {
    for (let k = 0; k < 5; k++) put(new THREE.BoxGeometry(1.2, 0.025, 0.14), woodM, 9.6, 0.11 + i * 0.14, -6 - 0.5 + k * 0.25);
    for (const k of [-0.5, 0, 0.5]) put(new THREE.BoxGeometry(1.2, 0.09, 0.1), woodM, 9.6, 0.05 + i * 0.14, -6 + k);
  }
  solid(9.0, 0, -6.6, 10.2, 0.6, -5.4);

  // ---------- satellite dish ----------
  put(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), metalM, 10.2, 0.65, 12.0);
  const dish = put(new THREE.SphereGeometry(0.7, 20, 10, 0, Math.PI * 2, 0, 0.6), new THREE.MeshStandardMaterial({ color: '#c9ccd0', roughness: 0.5, metalness: 0.3, side: THREE.DoubleSide }), 10.2, 1.45, 12.0, -0.9, 0.6, 0);
  dish.castShadow = true;
  put(new THREE.CylinderGeometry(0.015, 0.015, 0.8, 6), metalDk, 10.0, 1.65, 11.75, -0.5, 0.6, 0);
  put(new THREE.BoxGeometry(0.5, 0.1, 0.5), metalDk, 10.2, 0.05, 12.0);
  solid(9.9, 0, 11.7, 10.5, 1.8, 12.3);

  // ---------- billboard (south edge, facing the roof) ----------
  const bbTex = canvasTex(1024, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, w, h);
    gr.addColorStop(0, '#1b0b3a'); gr.addColorStop(1, '#0b2b45');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = '#ff3d9a';
    g.beginPath(); g.arc(780, 250, 170, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffd23d';
    g.beginPath(); g.arc(780, 250, 110, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffffff';
    g.font = 'bold italic 120px Helvetica, Arial';
    g.fillText('VOLT', 60, 210);
    g.font = 'bold 64px Helvetica, Arial';
    g.fillStyle = '#3de0ff';
    g.fillText('ENERGY DRINK', 64, 300);
    g.font = '36px Helvetica, Arial';
    g.fillStyle = 'rgba(255,255,255,0.7)';
    g.fillText('stay up. stay loud.', 66, 370);
  });
  bbTex.wrapS = bbTex.wrapT = THREE.ClampToEdgeWrapping;
  const bbz = 14.6;
  for (const x of [4.6, 9.4]) {
    put(new THREE.BoxGeometry(0.22, 5.6, 0.22), metalDk, x, 2.8, bbz);
    solid(x - 0.14, 0, bbz - 0.14, x + 0.14, 5.6, bbz + 0.14);
  }
  put(new THREE.BoxGeometry(5.6, 0.12, 0.12), metalDk, 7, 2.35, bbz);
  const bb = put(new THREE.PlaneGeometry(6, 3), new THREE.MeshStandardMaterial({ map: bbTex, emissiveMap: bbTex, emissive: '#ffffff', emissiveIntensity: 0.85, roughness: 0.6 }), 7, 4.0, bbz - 0.08, 0, Math.PI, 0, false);
  bb.castShadow = false;
  put(new THREE.BoxGeometry(6.2, 3.2, 0.1), darkM, 7, 4.0, bbz + 0.0);
  for (let i = 0; i < 4; i++) {
    put(new THREE.BoxGeometry(0.05, 0.05, 0.5), metalDk, 5 + i * 1.35, 5.62, bbz - 0.28);
    put(new THREE.BoxGeometry(0.18, 0.1, 0.12), bulbM, 5 + i * 1.35, 5.62, bbz - 0.55, 0, 0, 0, false);
  }
  put(new THREE.BoxGeometry(6, 0.05, 0.6), metalDk, 7, 2.45, bbz - 0.3);
  solid(4, 2.4, bbz - 0.2, 10, 5.6, bbz + 0.1);

  // ---------- skyline ----------
  const cityM = new THREE.MeshBasicMaterial({ map: winTex, color: '#b3b6c8', fog: false });
  const roofTop = new THREE.MeshBasicMaterial({ color: '#0b0c12', fog: false });
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2;
    const dist = 30 + rnd() * 52;
    const bw = 5 + rnd() * 10, bd = 5 + rnd() * 10;
    const top = -18 + rnd() * rnd() * 70;
    const bottom = -70, bh = top - bottom;
    const x = Math.cos(a) * dist * 1.0, z = Math.sin(a) * dist * 1.1;
    const geo = new THREE.BoxGeometry(bw, bh, bd);
    const uv = geo.attributes.uv;
    // scale window grid by face size; roof face (group 2) maps to the dark margin
    for (let f = 0; f < 6; f++) {
      for (let v = 0; v < 4; v++) {
        const k = f * 4 + v;
        if (f === 2 || f === 3) { uv.setXY(k, 0.5, 0.02); continue; }
        const fw = f < 2 ? bd : bw;
        uv.setXY(k, uv.getX(k) * fw / 8, 0.08 + uv.getY(k) * bh / 16);
      }
    }
    const b = put(geo, cityM, x, bottom + bh / 2, z, 0, rnd() * 0.3, 0, false);
    b.receiveShadow = false;
    put(new THREE.BoxGeometry(bw + 0.1, 0.4, bd + 0.1), roofTop, x, top + 0.2, z, 0, b.rotation.y, 0, false).receiveShadow = false;
    if (top > 12 && rnd() < 0.6) {
      put(new THREE.CylinderGeometry(0.15, 0.3, 6, 6), roofTop, x, top + 3, z, 0, 0, 0, false).receiveShadow = false;
      put(new THREE.SphereGeometry(0.35, 8, 6), blinkM, x, top + 6.2, z, 0, 0, 0, false).receiveShadow = false;
    }
  }
  // street glow far below
  const glowTex = canvasTex(256, 256, (g, w, h) => {
    const gr = g.createRadialGradient(w / 2, h / 2, 10, w / 2, h / 2, w / 2);
    gr.addColorStop(0, 'rgba(255,150,70,0.0)'); gr.addColorStop(0.45, 'rgba(255,140,60,0.35)'); gr.addColorStop(1, 'rgba(255,120,40,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  glowTex.wrapS = glowTex.wrapT = THREE.ClampToEdgeWrapping;
  const glow = put(new THREE.CircleGeometry(92, 32), new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false, fog: false, color: '#ffb070' }), 0, -40, 0, -Math.PI / 2, 0, 0, false);
  glow.receiveShadow = false;

  // sky dome with gradient, stars and moon
  const skyGeo = new THREE.SphereGeometry(100, 32, 16);
  const cols = [];
  const cTop = new THREE.Color('#04050c'), cMid = new THREE.Color('#17143a'), cHor = new THREE.Color('#4a2a52'), tmp = new THREE.Color();
  const sp = skyGeo.attributes.position;
  for (let i = 0; i < sp.count; i++) {
    const t = sp.getY(i) / 100;
    if (t > 0.25) tmp.copy(cMid).lerp(cTop, Math.min(1, (t - 0.25) / 0.6));
    else if (t > -0.05) tmp.copy(cHor).lerp(cMid, (t + 0.05) / 0.3);
    else tmp.copy(cHor).lerp(new THREE.Color('#1a1020'), Math.min(1, (-t - 0.05) * 4));
    cols.push(tmp.r, tmp.g, tmp.b);
  }
  skyGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  const sky = new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }));
  sky.renderOrder = -10;
  sky.userData.keep = true;
  group.add(sky);
  const starPos = [];
  for (let i = 0; i < 700; i++) {
    const u = rnd() * Math.PI * 2, v = 0.12 + rnd() * 0.85;
    starPos.push(Math.cos(u) * Math.sqrt(1 - v * v) * 96, v * 96, Math.sin(u) * Math.sqrt(1 - v * v) * 96);
  }
  const stars = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3)),
    new THREE.PointsMaterial({ color: '#dfe6ff', size: 1.6, sizeAttenuation: false, fog: false, transparent: true, opacity: 0.8, depthWrite: false }));
  stars.renderOrder = -9;
  group.add(stars);
  const moonDir = new THREE.Vector3(-0.45, 0.42, -0.79).normalize();
  const haloTex = canvasTex(128, 128, (g, w, h) => {
    const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, 'rgba(220,230,255,0.55)'); gr.addColorStop(0.3, 'rgba(160,180,255,0.18)'); gr.addColorStop(1, 'rgba(120,140,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  haloTex.wrapS = haloTex.wrapT = THREE.ClampToEdgeWrapping;
  const moon = new THREE.Mesh(new THREE.CircleGeometry(3.2, 32), new THREE.MeshBasicMaterial({ color: '#f3f0e2', fog: false }));
  moon.position.copy(moonDir).multiplyScalar(92);
  moon.lookAt(0, 0, 0);
  moon.renderOrder = -8;
  moon.userData.keep = true;
  group.add(moon);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(26, 26), new THREE.MeshBasicMaterial({ map: haloTex, transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
  halo.position.copy(moonDir).multiplyScalar(93);
  halo.lookAt(0, 0, 0);
  halo.renderOrder = -9;
  halo.userData.keep = true;
  group.add(halo);

  // ---------- lights ----------
  const lights = new THREE.Group();
  lights.add(new THREE.HemisphereLight('#6b78b8', '#1c1614', 0.75));
  const sun = new THREE.DirectionalLight('#c3d0ff', 1.25);
  sun.position.copy(moonDir).multiplyScalar(24);
  sun.target.position.set(0, 0, 0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  const sc = sun.shadow.camera;
  sc.left = -22; sc.right = 22; sc.top = 22; sc.bottom = -22; sc.near = 1; sc.far = 60;
  sun.shadow.bias = -0.0008;
  sun.shadow.normalBias = 0.02;
  lights.add(sun, sun.target);
  const pts = [];
  for (const [x, y, z, c, i] of [[0.5, 2.3, 2.2, '#ffc27a', 9], [7, 3.2, 12.2, '#ff4fb0', 16], [-3.2, 2.2, 0, '#ff3d9a', 7], [-7.5, 2.5, -6.5, '#7fd8ff', 8]]) {
    const p = new THREE.PointLight(c, i, 14, 1.6);
    p.position.set(x, y, z);
    lights.add(p);
    pts.push(p);
  }
  group.add(lights);

  const spawns = [
    new THREE.Vector3(0, 0, -13.8), new THREE.Vector3(0, 0, 13.8),
    new THREE.Vector3(-10.6, 0, -14.6), new THREE.Vector3(10.6, 0, -14.6),
    new THREE.Vector3(-10.6, 0, 5.5), new THREE.Vector3(10.8, 0, 8),
    new THREE.Vector3(-10.8, 0, -7), new THREE.Vector3(5.5, 0, 4.2),
  ];

  let ft = 0;
  function update(dt) {
    ft += dt;
    blink.visible = ft % 1.4 < 0.18;
    const on = Math.sin(ft * 9) + Math.sin(ft * 23) > -1.2 || Math.random() > 0.98;
    neonM.opacity = on ? 1 : 0.25;
    pts[2].intensity = on ? 7 : 1.5;
  }

  return { group, boxes, spawns, update, sun, atmosphere: { bg: '#07060f', fog: ['#16132a', 0.02], env: 0.16 } };
}

export function circleBlocked(boxes, x, z, r) {
  if (x - r < BOUNDS.minX || x + r > BOUNDS.maxX || z - r < BOUNDS.minZ || z + r > BOUNDS.maxZ) return true;
  for (const b of boxes) {
    if (b.max.y < 0.3 || b.min.y > 1.9) continue;
    if (x + r > b.min.x && x - r < b.max.x && z + r > b.min.z && z - r < b.max.z) return true;
  }
  return false;
}

// Push a circle out of boxes (xz). Returns adjusted position in place.
export function resolveCircle(boxes, p, r) {
  for (let iter = 0; iter < 2; iter++) {
    for (const b of boxes) {
      if (b.max.y < 0.3 || b.min.y > 1.9) continue;
      const cx = Math.max(b.min.x, Math.min(p.x, b.max.x));
      const cz = Math.max(b.min.z, Math.min(p.z, b.max.z));
      const dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 < r * r) {
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          p.x = cx + (dx / d) * r;
          p.z = cz + (dz / d) * r;
        } else {
          // center inside box: push out along shallowest axis
          const ox = Math.min(p.x - b.min.x, b.max.x - p.x);
          const oz = Math.min(p.z - b.min.z, b.max.z - p.z);
          if (ox < oz) p.x = p.x - b.min.x < b.max.x - p.x ? b.min.x - r : b.max.x + r;
          else p.z = p.z - b.min.z < b.max.z - p.z ? b.min.z - r : b.max.z + r;
        }
      }
    }
  }
  p.x = Math.max(BOUNDS.minX + r, Math.min(BOUNDS.maxX - r, p.x));
  p.z = Math.max(BOUNDS.minZ + r, Math.min(BOUNDS.maxZ - r, p.z));
  return p;
}

const _ray = new THREE.Ray();
const _hit = new THREE.Vector3();
// Returns distance to the first box hit along dir (normalized) within maxDist, or Infinity.
export function rayBoxes(boxes, origin, dir, maxDist) {
  _ray.origin.copy(origin);
  _ray.direction.copy(dir);
  let best = Infinity;
  for (const b of boxes) {
    if (_ray.intersectBox(b, _hit)) {
      const d = _hit.distanceTo(origin);
      if (d < best && d <= maxDist) best = d;
    }
  }
  // floor & ceiling
  if (dir.y < -1e-4) { const d = -origin.y / dir.y; if (d < best && d <= maxDist) best = d; }
  if (dir.y > 1e-4 && CEIL < Infinity) { const d = (CEIL - origin.y) / dir.y; if (d < best && d <= maxDist) best = d; }
  return best;
}
