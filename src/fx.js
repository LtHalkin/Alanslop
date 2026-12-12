import * as THREE from 'three';

// Pooled tracers, sparks and blood puffs.
export class FX {
  constructor(scene) {
    this.scene = scene;
    this.tracers = [];
    const tm = new THREE.MeshBasicMaterial({ color: '#ffe7a8', transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false });
    const tg = new THREE.CylinderGeometry(0.012, 0.012, 1, 5, 1, true);
    tg.translate(0, 0.5, 0);
    tg.rotateX(Math.PI / 2);
    for (let i = 0; i < 40; i++) {
      const m = new THREE.Mesh(tg, tm.clone());
      m.visible = false;
      m.userData.life = 0;
      scene.add(m);
      this.tracers.push(m);
    }
    this.ti = 0;

    // particles
    this.max = 400;
    const geo = new THREE.BufferGeometry();
    this.pos = new Float32Array(this.max * 3);
    this.col = new Float32Array(this.max * 3);
    this.vel = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max);
    this.grav = new Float32Array(this.max);
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const sprite = document.createElement('canvas');
    sprite.width = sprite.height = 32;
    const g = sprite.getContext('2d');
    const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 32, 32);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.07, vertexColors: true, map: new THREE.CanvasTexture(sprite), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    }));
    this.points.frustumCulled = false;
    scene.add(this.points);
    this.blood = new THREE.Points(geo.clone(), new THREE.PointsMaterial({
      size: 0.09, color: '#6a0000', map: this.points.material.map, transparent: true, depthWrite: false,
    }));
    this.bpos = this.blood.geometry.attributes.position.array;
    this.bvel = new Float32Array(this.max * 3);
    this.blife = new Float32Array(this.max);
    this.blood.frustumCulled = false;
    scene.add(this.blood);
    this.pi = 0; this.bi = 0;
    for (let i = 0; i < this.max; i++) { this.pos[i * 3 + 1] = -100; this.bpos[i * 3 + 1] = -100; }
  }

  tracer(from, to) {
    const m = this.tracers[this.ti++ % this.tracers.length];
    m.position.copy(from);
    m.lookAt(to);
    m.scale.set(1, 1, from.distanceTo(to));
    m.visible = true;
    m.userData.life = 0.06;
    m.material.opacity = 0.9;
  }

  sparks(p, n = 8, color = [1, 0.8, 0.4]) {
    for (let k = 0; k < n; k++) {
      const i = this.pi++ % this.max;
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.vel.set([(Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4], i * 3);
      this.col.set(color, i * 3);
      this.life[i] = 0.25 + Math.random() * 0.25;
      this.grav[i] = 9;
    }
  }

  dust(p, n = 6) {
    for (let k = 0; k < n; k++) {
      const i = this.pi++ % this.max;
      this.pos.set([p.x, p.y, p.z], i * 3);
      this.vel.set([(Math.random() - 0.5) * 1.2, Math.random() * 1.2, (Math.random() - 0.5) * 1.2], i * 3);
      this.col.set([0.25, 0.24, 0.22], i * 3);
      this.life[i] = 0.5 + Math.random() * 0.4;
      this.grav[i] = 1;
    }
  }

  bleed(p, dir, n = 10) {
    for (let k = 0; k < n; k++) {
      const i = this.bi++ % this.max;
      this.bpos.set([p.x, p.y, p.z], i * 3);
      this.bvel.set([
        dir.x * 2 + (Math.random() - 0.5) * 2.5,
        dir.y * 2 + Math.random() * 2,
        dir.z * 2 + (Math.random() - 0.5) * 2.5,
      ], i * 3);
      this.blife[i] = 0.4 + Math.random() * 0.4;
    }
  }

  update(dt) {
    for (const m of this.tracers) {
      if (!m.visible) continue;
      m.userData.life -= dt;
      m.material.opacity = Math.max(0, m.userData.life / 0.06) * 0.9;
      if (m.userData.life <= 0) m.visible = false;
    }
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] > 0) {
        this.life[i] -= dt;
        const j = i * 3;
        this.vel[j + 1] -= this.grav[i] * dt;
        this.pos[j] += this.vel[j] * dt;
        this.pos[j + 1] += this.vel[j + 1] * dt;
        this.pos[j + 2] += this.vel[j + 2] * dt;
        if (this.life[i] <= 0) this.pos[j + 1] = -100;
      }
      if (this.blife[i] > 0) {
        this.blife[i] -= dt;
        const j = i * 3;
        this.bvel[j + 1] -= 9 * dt;
        this.bpos[j] += this.bvel[j] * dt;
        this.bpos[j + 1] = Math.max(0.01, this.bpos[j + 1] + this.bvel[j + 1] * dt);
        this.bpos[j + 2] += this.bvel[j + 2] * dt;
        if (this.blife[i] <= 0) this.bpos[j + 1] = -100;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
    this.blood.geometry.attributes.position.needsUpdate = true;
  }

  dispose() {
    this.scene.remove(this.points, this.blood, ...this.tracers);
  }
}
