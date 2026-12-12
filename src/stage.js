import * as THREE from 'three';
import { disposeTree } from './merge.js';
import { Fighter3D, POSES } from './characters.js';
import { buildGun } from './gun.js';
import { CHARACTERS } from './data.js';
import { envMap } from './env.js';

// The 3D backdrop behind menus: a dark studio with plaques on the wall.
export class Stage {
  constructor(renderer) {
    this.renderer = renderer;
    const s = (this.scene = new THREE.Scene());
    s.background = new THREE.Color('#060607');
    s.fog = new THREE.Fog('#060607', 7, 16);
    s.environment = envMap(renderer);
    s.environmentIntensity = 0.3;
    this.camera = new THREE.PerspectiveCamera(32, innerWidth / innerHeight, 0.1, 60);
    this.t = 0;

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40), new THREE.MeshStandardMaterial({ color: '#141416', roughness: 0.35, metalness: 0.3 }));
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    s.add(floor);
    const wallM = new THREE.MeshStandardMaterial({ color: '#17171a', roughness: 0.9 });
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(40, 12), wallM);
    wall.position.set(0, 6, -3.5);
    wall.receiveShadow = true;
    s.add(wall);
    // framed plaques (discs) on the wall
    const frameM = new THREE.MeshStandardMaterial({ color: '#0c0c0d', roughness: 0.4, metalness: 0.4 });
    const discM = [
      new THREE.MeshStandardMaterial({ color: '#d4af37', roughness: 0.2, metalness: 1 }),
      new THREE.MeshStandardMaterial({ color: '#c9ccd1', roughness: 0.15, metalness: 1 }),
    ];
    for (let i = -4; i <= 4; i++) {
      for (const y of [1.9, 3.3]) {
        if ((i + (y > 2 ? 1 : 0)) % 3 === 0) continue;
        const g = new THREE.Group();
        g.position.set(i * 1.5 + (y > 2 ? 0.6 : 0), y, -3.45);
        const f = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.06), frameM);
        g.add(f);
        const mat = new THREE.Mesh(new THREE.PlaneGeometry(0.78, 0.98), new THREE.MeshStandardMaterial({ color: '#77736b', roughness: 0.9 }));
        mat.position.z = 0.032;
        g.add(mat);
        const d = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.01, 32), discM[(i + 5) % 2]);
        d.rotation.x = Math.PI / 2;
        d.position.set(0, 0.1, 0.04);
        g.add(d);
        const lab = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.012, 20), new THREE.MeshStandardMaterial({ color: '#1a1a1a' }));
        lab.rotation.x = Math.PI / 2;
        lab.position.set(0, 0.1, 0.041);
        g.add(lab);
        const pl = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.08), new THREE.MeshStandardMaterial({ color: '#222' }));
        pl.position.set(0, -0.32, 0.035);
        g.add(pl);
        s.add(g);
      }
    }
    // hanging bulbs
    this.bulbs = [];
    for (const x of [-3.2, 3.8]) {
      const b = new THREE.Mesh(new THREE.SphereGeometry(0.06, 12, 8), new THREE.MeshBasicMaterial({ color: '#ffd9a0' }));
      b.position.set(x, 3.2, -1.5);
      s.add(b);
      const c = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 3), new THREE.MeshBasicMaterial({ color: '#111' }));
      c.position.set(x, 4.8, -1.5);
      s.add(c);
      const l = new THREE.PointLight('#ffb76b', 3, 6, 2);
      l.position.copy(b.position);
      s.add(l);
      this.bulbs.push(l);
    }

    s.add(new THREE.HemisphereLight('#bcc8ff', '#201810', 0.35));
    const key = (this.key = new THREE.SpotLight('#fff3e0', 60, 14, 0.5, 0.6, 1.4));
    key.position.set(1.8, 5.5, 3.5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    s.add(key, key.target);
    const rim = new THREE.DirectionalLight('#9fb8ff', 1.6);
    rim.position.set(-3, 3, -3);
    s.add(rim);
    this.gunLight = new THREE.DirectionalLight('#ffffff', 0);
    this.gunLight.position.set(0.5, 3, 4);
    this.gunLight.target.position.set(0, 1.25, 0);
    s.add(this.gunLight, this.gunLight.target);
    this.gunLight2 = new THREE.PointLight('#ffd7a8', 0, 6, 1.5);
    this.gunLight2.position.set(-1.2, 1.8, 1.5);
    s.add(this.gunLight2);
    const fill = new THREE.DirectionalLight('#ffffff', 0.35);
    fill.position.set(0, 2, 5);
    s.add(fill);

    this.fighters = [];
    this.gun = null;
    this.mode = 'title';
    this.camTarget = { pos: new THREE.Vector3(0, 1.4, 6), look: new THREE.Vector3(0, 1.1, 0) };
    this.camera.position.copy(this.camTarget.pos);
    this.dust = makeDust();
    s.add(this.dust);
  }

  clear() {
    this.gunLight.intensity = 0;
    this.gunLight2.intensity = 0;
    for (const f of this.fighters) { this.scene.remove(f.fig.root); disposeTree(f.fig.root); }
    this.fighters = [];
    if (this.gun) { this.scene.remove(this.gun); disposeTree(this.gun); this.gun = null; }
  }

  addFighter(def, { x = 0, z = 0, ry = 0, pose = 'swagger', weapon = null, loadout = {}, hold = 'hand' } = {}) {
    const fig = new Fighter3D(def);
    fig.root.position.set(x, 0, z);
    fig.root.rotation.y = ry;
    if (weapon) fig.holdGun(buildGun(weapon, loadout), hold);
    this.scene.add(fig.root);
    const f = { fig, pose, t: Math.random() * 5 };
    fig.applyPose(POSES[pose](f.t, 0), 0.016, Infinity);
    this.fighters.push(f);
    return f;
  }

  portrait() { return innerWidth / innerHeight < 0.9; }

  showTitle(defs, weapon) {
    this.clear();
    this.mode = 'title';
    const p = this.portrait();
    const poses = ['pointGun', 'swagger', 'crossed'];
    defs.slice(0, 3).forEach((d, i) => {
      const x = p ? (i - 1) * 0.95 : 0.9 + i * 1.05;
      const z = p ? (i === 1 ? 0.3 : -0.2) : i === 1 ? 0.35 : -0.15 * i;
      this.addFighter(d, { x, z, ry: p ? -0.15 * (i - 1) : -0.35, pose: poses[i], weapon: i === 2 ? null : weapon, hold: i === 0 ? 'hand' : 'hand' });
    });
    this.key.target.position.set(p ? 0 : 1.9, 0, 0);
    this.setCam(p ? [0, 1.5, 7.8] : [0.2, 1.45, 7.2], p ? [0, 1.25, 0] : [0.9, 1.15, 0]);
  }

  showSelect(def, weapon, loadout) {
    this.clear();
    this.mode = 'select';
    const p = this.portrait();
    const f = this.addFighter(def, { x: p ? 0 : -0.75, ry: p ? 0.15 : 0.32, pose: 'swagger', weapon, loadout, hold: 'hand' });
    f.cycle = true;
    this.key.target.position.set(p ? 0 : -0.75, 0, 0);
    this.setCam(p ? [0, 1.25, 4.8] : [0.45, 1.25, 4.6], p ? [0, 1.15, 0] : [0.15, 1.08, 0]);
  }

  showGun(weaponId, loadout) {
    if (this.gun) { this.scene.remove(this.gun); disposeTree(this.gun); }
    if (this.mode !== 'armory') {
      this.clear();
      this.mode = 'armory';
      this.gunSpin = 0.4;
    }
    const g = buildGun(weaponId, loadout);
    const pivot = new THREE.Group();
    // center the gun around its bounding box
    const box = new THREE.Box3().setFromObject(g);
    const c = box.getCenter(new THREE.Vector3());
    g.position.sub(c);
    pivot.add(g);
    const size = box.getSize(new THREE.Vector3());
    const scale = 1.6 / Math.max(size.z, 0.5);
    pivot.scale.setScalar(scale);
    pivot.position.set(0, 1.25, 0);
    this.gun = pivot;
    this.scene.add(pivot);
    this.gunLight.intensity = 3.2;
    this.gunLight2.intensity = 4;
    const p = this.portrait();
    this.key.target.position.set(0, 1, 0);
    this.setCam(p ? [0, 1.45, 4.6] : [0, 1.45, 3.4], [0, 1.2, 0]);
  }

  showResults(winner, loser) {
    this.clear();
    this.mode = 'results';
    this.addFighter(winner, { x: 0, ry: 0.1, pose: 'armsOut' });
    if (loser) {
      const l = this.addFighter(loser, { x: 1.2, z: -0.8, ry: -1.2, pose: 'dead' });
      l.static = true;
    }
    this.key.target.position.set(0, 0, 0);
    const p = this.portrait();
    this.setCam(p ? [0, 1.5, 5.2] : [0, 1.4, 4.6], [0, 1.1, 0]);
  }

  showEmpty() {
    this.clear();
    this.mode = 'empty';
    this.setCam([0, 2.2, 7], [0, 1.8, 0]);
  }

  setCam(pos, look) {
    this.camTarget.pos.set(...pos);
    this.camTarget.look.set(...look);
  }

  update(dt) {
    this.t += dt;
    for (const f of this.fighters) {
      f.t += dt;
      let pose = f.pose;
      if (f.cycle) {
        const k = Math.floor(f.t / 4) % 2;
        pose = k ? 'pointGun' : 'swagger';
      }
      f.fig.applyPose(POSES[pose](f.t, 0), dt, 5);
    }
    if (this.gun) {
      this.gunSpin += dt;
      this.gun.rotation.y = Math.PI / 2 + Math.sin(this.gunSpin * 0.5) * 0.5;
      this.gun.rotation.x = Math.sin(this.gunSpin * 0.35) * 0.08;
    }
    for (const b of this.bulbs) b.intensity = 3 + Math.sin(this.t * 3 + b.position.x) * 0.2;
    const a = Math.min(1, dt * 3);
    this.camera.position.lerp(this.camTarget.pos, a);
    const sway = Math.sin(this.t * 0.4) * 0.05;
    this._look = (this._look || this.camTarget.look.clone()).lerp(this.camTarget.look, a);
    this.camera.lookAt(this._look.x + sway, this._look.y, this._look.z);
    this.dust.rotation.y += dt * 0.02;
    this.dust.position.y = Math.sin(this.t * 0.2) * 0.1;
  }

  render() { this.renderer.render(this.scene, this.camera); }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }
}

function makeDust() {
  const n = 300;
  const pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    pos[i * 3] = (Math.random() - 0.5) * 10;
    pos[i * 3 + 1] = Math.random() * 5;
    pos[i * 3 + 2] = (Math.random() - 0.5) * 6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  return new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffe8c0', size: 0.012, transparent: true, opacity: 0.5 }));
}

// Render a portrait thumbnail for every character (data URLs).
export function renderThumbnails() {
  const W = 240, H = 320;
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  r.setSize(W, H);
  r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.outputColorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Scene();
  s.add(new THREE.HemisphereLight('#ffffff', '#333', 1.0));
  const k = new THREE.DirectionalLight('#fff', 2.6);
  k.position.set(2, 4, 5);
  s.add(k);
  const rim = new THREE.DirectionalLight('#9fb8ff', 2);
  rim.position.set(-3, 2, -3);
  s.add(rim);
  const cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 20);
  cam.position.set(0, 1.05, 4.6);
  cam.lookAt(0, 0.92, 0);
  const out = {};
  const poses = ['swagger', 'pointGun', 'crossed', 'armsOut'];
  CHARACTERS.forEach((def, i) => {
    const f = new Fighter3D(def);
    const pose = poses[i % poses.length];
    if (pose === 'pointGun' || pose === 'swagger') f.holdGun(buildGun(i % 2 ? 'strap' : 'stick', {}), 'hand');
    f.root.rotation.y = pose === 'pointGun' ? -0.2 : 0.25;
    f.applyPose(POSES[pose](1, 0), 0.016, Infinity);
    s.add(f.root);
    r.render(s, cam);
    out[def.id] = r.domElement.toDataURL('image/png');
    s.remove(f.root);
    disposeTree(f.root);
  });
  r.dispose();
  r.forceContextLoss?.();
  return out;
}
