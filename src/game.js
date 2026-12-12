import * as THREE from 'three';
import { Fighter3D, POSES } from './characters.js';
import { buildGun } from './gun.js';
import { weaponStats } from './data.js';
import { buildArena, resolveCircle, rayBoxes, circleBlocked, BOUNDS } from './arena.js';
import { FX } from './fx.js';
import { FINISHERS, sampleFinisher } from './finishers.js';
import { sfx, setMusicIntensity } from './audio.js';
import { save } from './save.js';
import { isTouch } from './input.js';
import { envMap } from './env.js';

const KOS_TO_WIN_ROUND = 3;
const ROUNDS_TO_WIN = 2;
const ROUND_TIME = 90;
const DOWN_TIME = 4.5;
const FINISH_RANGE = 2.4;
const RADIUS = 0.38;

const DIFF = {
  easy: { aimErr: 0.08, react: 0.65, turn: 3.2, dmgMul: 0.65, finish: 0.4, burst: [2, 4], pause: [0.5, 0.9] },
  normal: { aimErr: 0.05, react: 0.4, turn: 5, dmgMul: 0.8, finish: 0.7, burst: [3, 6], pause: [0.3, 0.6] },
  hard: { aimErr: 0.028, react: 0.24, turn: 8, dmgMul: 0.95, finish: 0.95, burst: [4, 8], pause: [0.18, 0.4] },
};

const V = () => new THREE.Vector3();
const _v1 = V(), _v2 = V(), _v3 = V(), _dir = V();
const _c1 = V(), _c2 = V(), _c3 = V(), _c4 = V();
const _q1 = new THREE.Quaternion();

class Combatant {
  constructor(game, def, weaponId, loadout, isBot) {
    this.game = game;
    this.def = def;
    this.isBot = isBot;
    this.fig = new Fighter3D(def);
    this.weaponId = weaponId;
    this.loadout = loadout;
    this.gun = buildGun(weaponId, loadout);
    this.fig.holdGun(this.gun, 'chest');
    this.stats = weaponStats(weaponId, loadout);
    this.pos = V();
    this.vel = V();
    this.vy = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.hp = 100;
    this.state = 'alive';
    this.ammo = this.stats.mag;
    this.reloadT = 0;
    this.fireCD = 0;
    this.bloom = 0;
    this.phase = 0;
    this.t = Math.random() * 5;
    this.downT = 0;
    this.downHp = 0;
    this.lastHurt = -99;
    this.kos = 0;
    this.finishers = 0;
    this.flashT = 0;
    this.moveF = 0;
    this.moveS = 0;
    this.moveAmp = 0;
    this.deadT = 0;
    // hitbox markers
    const mk = (parent, x, y, z) => { const o = new THREE.Object3D(); o.position.set(x, y, z); parent.add(o); return o; };
    const j = this.fig.j;
    this.hitboxes = [
      { o: mk(this.fig.head, 0, 0.0, 0.0), r: 0.15, mul: 1.9, part: 'head' },
      { o: mk(j.sp, 0, 0.3, 0), r: 0.25, mul: 1.0, part: 'chest' },
      { o: mk(this.fig.hips, 0, 0, 0), r: 0.21, mul: 0.9, part: 'body' },
      { o: mk(j.tL, 0, -0.22, 0), r: 0.13, mul: 0.7, part: 'leg' },
      { o: mk(j.tR, 0, -0.22, 0), r: 0.13, mul: 0.7, part: 'leg' },
      { o: mk(j.sL, 0, -0.2, 0), r: 0.11, mul: 0.6, part: 'leg' },
      { o: mk(j.sR, 0, -0.2, 0), r: 0.11, mul: 0.6, part: 'leg' },
    ];
    this.hbPos = this.hitboxes.map(() => V());
  }

  get eye() { return _eye.set(this.pos.x, this.pos.y + 1.5 * (this.def.height || 1), this.pos.z); }
  chest(out = V()) { return out.set(this.pos.x, this.pos.y + (this.state === 'alive' ? 1.25 : 0.75), this.pos.z); }
  get canAct() { return this.state === 'alive'; }

  updateHitboxes() {
    for (let i = 0; i < this.hitboxes.length; i++) this.hitboxes[i].o.getWorldPosition(this.hbPos[i]);
  }

  // Ray vs hitbox spheres; returns {t, hb} or null.
  rayHit(origin, dir, maxT) {
    let best = null;
    for (let i = 0; i < this.hitboxes.length; i++) {
      const c = this.hbPos[i], r = this.hitboxes[i].r;
      _v3.subVectors(origin, c);
      const b = _v3.dot(dir);
      const cc = _v3.lengthSq() - r * r;
      const disc = b * b - cc;
      if (disc < 0) continue;
      const t = -b - Math.sqrt(disc);
      if (t > 0 && t < maxT && (!best || t < best.t)) best = { t, hb: this.hitboxes[i], idx: i };
    }
    return best;
  }

  forward(out = V()) { return out.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  aimDir(out = V()) {
    const cp = Math.cos(this.pitch);
    return out.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
  }
}
const _eye = V();

export class Match {
  constructor(opts) {
    this.o = opts;
    this.renderer = opts.renderer;
    this.input = opts.input;
    this.hud = opts.hud;
    this.diff = DIFF[opts.difficulty] || DIFF.normal;
    const scene = (this.scene = new THREE.Scene());
    this.arena = buildArena(opts.map);
    scene.add(this.arena.group);
    const atm = this.arena.atmosphere;
    scene.background = new THREE.Color(atm.bg);
    scene.fog = new THREE.FogExp2(atm.fog[0], atm.fog[1]);
    scene.environment = envMap(this.renderer);
    scene.environmentIntensity = atm.env;
    // phones: smaller shadow map
    if (isTouch) this.arena.sun.shadow.mapSize.set(1024, 1024);
    this.camera = new THREE.PerspectiveCamera(70, innerWidth / innerHeight, 0.05, 120);
    this.baseFov = 70;
    this.fx = new FX(scene);
    this.flashLight = new THREE.PointLight('#ffb35a', 0, 7, 2);
    scene.add(this.flashLight);

    this.player = new Combatant(this, opts.playerDef, opts.playerWeapon, opts.playerLoadout, false);
    this.bot = new Combatant(this, opts.botDef, opts.botWeapon, opts.botLoadout, true);
    for (const c of [this.player, this.bot]) scene.add(c.fig.root);
    this.player.foe = this.bot;
    this.bot.foe = this.player;
    this.brain = new BotBrain(this, this.bot, this.player);

    this.round = 1;
    this.roundWins = { p: 0, b: 0 };
    this.timer = ROUND_TIME;
    this.phase = 'intro';
    this.phaseT = 0;
    this.time = 0;
    this.timeScale = 1;
    this.slowT = 0;
    this.shake = 0;
    this.paused = false;
    this.hitT = 0;
    this.camPos = V();
    this.camLook = V();
    this.totals = { kos: 0, finishers: 0, deaths: 0 };
    this.feed = [];
    this.adsT = 0;
    this.hudCache = {};
    this.resetRound(true);
    this.banner(`ROUND ${this.round}`, `${this.player.def.name}  VS  ${this.bot.def.name} · ${this.arena.map.name}`, 2.4);
    setMusicIntensity(1);
  }

  // ---------------- round flow ----------------
  resetRound(first) {
    const sp = this.arena.spawns;
    this.spawnAt(this.player, sp[0], 0);
    this.spawnAt(this.bot, sp[1], Math.PI);
    this.player.kos = 0;
    this.bot.kos = 0;
    this.timer = ROUND_TIME;
    this.phase = 'intro';
    this.phaseT = 0;
    this.brain.reset();
    if (!first) this.banner(`ROUND ${this.round}`, 'FIRST TO 3 KOS', 2.2);
  }

  spawnAt(c, p, yaw) {
    c.pos.copy(p);
    c.vel.set(0, 0, 0);
    c.vy = 0;
    c.yaw = yaw;
    c.pitch = 0;
    c.hp = 100;
    c.state = 'alive';
    c.ammo = c.stats.mag;
    c.reloadT = 0;
    c.bloom = 0;
    c.downT = 0;
    c.gun.visible = true;
    c.fig.holdGun(c.gun, 'chest');
    c.fig.root.position.copy(c.pos);
    c.fig.root.rotation.set(0, yaw, 0);
    c.fig.applyPose(POSES.armedIdle(0), 0.016, Infinity);
  }

  respawn(c) {
    // pick spawn farthest from the foe, preferring no line of sight
    let best = null, bestScore = -Infinity;
    for (const s of this.arena.spawns) {
      const d = s.distanceTo(c.foe.pos);
      const seen = this.los(_v1.set(s.x, 1.5, s.z), c.foe.chest(_v2));
      const score = d + (seen ? 0 : 12) + Math.random() * 3;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    const yaw = Math.atan2(c.foe.pos.x - best.x, c.foe.pos.z - best.z);
    this.spawnAt(c, best, yaw);
    if (c.isBot) this.brain.reset();
  }

  los(a, b) {
    _dir.subVectors(b, a);
    const d = _dir.length();
    _dir.divideScalar(d);
    return rayBoxes(this.arena.boxes, a, _dir, d) >= d - 0.05;
  }

  banner(big, small = '', dur = 1.6, cls = '') {
    const el = this.hud.banner;
    el.className = 'hud-banner show ' + cls;
    el.querySelector('.big').textContent = big;
    el.querySelector('.small').textContent = small;
    clearTimeout(this._bt);
    this._bt = setTimeout(() => { el.className = 'hud-banner'; }, dur * 1000);
  }

  pushFeed(html) {
    const el = document.createElement('div');
    el.innerHTML = html;
    this.hud.feed.prepend(el);
    setTimeout(() => el.classList.add('out'), 3500);
    setTimeout(() => el.remove(), 4200);
    while (this.hud.feed.children.length > 4) this.hud.feed.lastChild.remove();
  }

  // ---------------- combat ----------------
  damage(target, amount, attacker, part, dir) {
    if (target.state === 'alive') {
      target.hp -= amount;
      target.lastHurt = this.time;
      if (!target.isBot) {
        this.hud.vig.style.opacity = Math.min(0.9, 0.35 + amount / 50);
        sfx.hurt();
        this.shake = Math.max(this.shake, 0.08);
      }
      if (target.hp <= 0) {
        target.hp = 0;
        target.state = 'downed';
        target.downT = DOWN_TIME;
        target.downHp = 45;
        target.reloadT = 0;
        if (target.isBot) {
          this.banner('DOWNED', isTouch ? 'TAP FINISH FOR A FINISHER' : 'GET CLOSE — PRESS F FOR A FINISHER', 2.0, 'red');
        } else {
          this.banner('YOU\'RE DOWN', `${attacker.def.name} IS COMING`, 1.8, 'red');
          this.brain.onFoeDowned();
        }
        sfx.ko();
      }
    } else if (target.state === 'downed') {
      target.downHp -= amount;
      if (target.downHp <= 0) this.ko(target, attacker, false);
    }
    if (part === 'head' && attacker && !attacker.isBot) this.hitT = 0.25;
  }

  ko(victim, killer, finisher) {
    victim.state = 'dead';
    victim.deadT = 0;
    victim.gun.visible = false;
    killer.kos++;
    if (finisher) killer.finishers++;
    if (!killer.isBot) {
      this.totals.kos++;
      if (finisher) this.totals.finishers++;
    } else this.totals.deaths++;
    const how = finisher ? `<b class="fin">${killer.def.finisher.name}</b>` : `<i>${killer.stats.name}</i>`;
    this.pushFeed(`<span class="${killer.isBot ? 'b' : 'p'}">${killer.def.name}</span> ${how} <span class="${victim.isBot ? 'b' : 'p'}">${victim.def.name}</span>`);
    if (!finisher) this.banner('KO', `${killer.def.name}  ${killer.kos} — ${victim.def.name} ${victim.kos}`, 1.4, killer.isBot ? 'red' : '');
    killer.hp = Math.min(100, killer.hp + 50);
    if (killer.kos >= KOS_TO_WIN_ROUND) this.endRound(killer);
  }

  endRound(winner) {
    this.phase = 'roundEnd';
    this.phaseT = 0;
    if (winner) {
      this.roundWins[winner.isBot ? 'b' : 'p']++;
      this.banner(winner.isBot ? 'ROUND LOST' : 'ROUND WON', `${winner.def.name} TAKES ROUND ${this.round}`, 2.6, winner.isBot ? 'red' : 'gold');
    } else this.banner('DRAW', 'NOBODY TAKES IT', 2.6);
    sfx.bell();
  }

  fire(c) {
    const s = c.stats;
    if (c.reloadT > 0 || c.fireCD > 0) return;
    if (c.ammo <= 0) { this.startReload(c); if (!c.isBot) sfx.dry(); return; }
    c.ammo--;
    c.fireCD = 1 / s.rof;
    const muzzle = c.gun.userData.muzzle.getWorldPosition(V());
    const isP = !c.isBot;
    let origin, base;
    if (isP) {
      origin = this.camera.position.clone();
      base = this.camera.getWorldDirection(V());
    } else {
      origin = c.eye.clone();
      base = this.brain.aimVector(V());
    }
    const moving = Math.min(1, c.vel.length() / 4);
    const adsK = isP && this.adsT > 0.5 ? s.adsMul : s.hipMul;
    let spread = s.spread * adsK * (1 + moving * 0.8) + c.bloom;
    if (c.vy !== 0 || c.pos.y > 0.01) spread += 0.05;
    if (c.isBot) spread = spread * 0.6 + this.brain.errNow;
    let anyHit = false;
    for (let k = 0; k < s.pellets; k++) {
      const d = coneDir(base, spread);
      const wallT = rayBoxes(this.arena.boxes, origin, d, 200);
      const foe = c.foe;
      let hit = null;
      if (foe.state !== 'dead') {
        foe.updateHitboxes();
        hit = foe.rayHit(origin, d, wallT);
      }
      const endT = hit ? hit.t : Math.min(wallT, 120);
      const end = origin.clone().addScaledVector(d, endT);
      // make sure the shot from the muzzle isn't blocked by cover right in front of it
      const md = _v1.subVectors(end, muzzle);
      const mlen = md.length();
      md.divideScalar(mlen);
      const blockT = rayBoxes(this.arena.boxes, muzzle, md, mlen);
      if (blockT < mlen - 0.1) {
        const p = muzzle.clone().addScaledVector(md, blockT);
        this.fx.sparks(p, 5);
        if (k < 3) this.fx.tracer(muzzle, p);
        continue;
      }
      if (k < 4 || Math.random() < 0.4) this.fx.tracer(muzzle, end);
      if (hit) {
        anyHit = true;
        const dist = origin.distanceTo(end);
        const fall = dist > s.range ? Math.max(0.35, 1 - (dist - s.range) / s.range) : 1;
        let dmg = s.dmg * hit.hb.mul * fall * (c.isBot ? this.diff.dmgMul : 1);
        this.fx.bleed(end, d, 8);
        this.damage(foe, dmg, c, hit.hb.part, d);
        if (isP) sfx.hit(hit.hb.part === 'head');
      } else if (wallT < 120) {
        this.fx.sparks(end, 6);
        this.fx.dust(end, 3);
      }
    }
    if (isP && anyHit) {
      this.hitT = Math.max(this.hitT, 0.12);
      this.hud.hit.classList.remove('show');
      void this.hud.hit.offsetWidth;
      this.hud.hit.classList.add('show');
    }
    // recoil & bloom
    c.bloom = Math.min(0.08, c.bloom + s.spread * 0.35);
    if (isP) {
      this.recoilV = (this.recoilV || 0) + s.recoil * (0.8 + Math.random() * 0.4);
      c.yaw += (Math.random() - 0.5) * s.recoil * 0.6;
      this.shake = Math.max(this.shake, s.pellets > 1 ? 0.12 : 0.03);
    }
    c.flashT = 0.05;
    const vol = isP ? 1 : Math.max(0.15, 1 - this.player.pos.distanceTo(c.pos) / 40);
    sfx.shot(c.gun.userData.kind, s.quiet, vol);
    if (c.ammo === 0) setTimeout(() => this.startReload(c), 150);
  }

  startReload(c) {
    if (c.reloadT > 0 || c.ammo >= c.stats.mag || c.state !== 'alive') return;
    c.reloadT = c.stats.reload;
    if (!c.isBot) sfx.reload();
  }

  // ---------------- finishers ----------------
  canFinish(att, vic) {
    return att.state === 'alive' && vic.state === 'downed' && vic.downT > 0.3 &&
      att.pos.distanceTo(vic.pos) < FINISH_RANGE && this.los(att.eye.clone(), vic.chest(V()));
  }

  startFinisher(att, vic) {
    const fin = FINISHERS[att.def.finisher.anim] || FINISHERS.stomp;
    const frameYaw = Math.atan2(att.pos.x - vic.pos.x, att.pos.z - vic.pos.z);
    this.fin = { fin, att, vic, t: 0, frameYaw, origin: vic.pos.clone().setY(0), fired: new Set() };
    this.phase = 'finisher';
    this.phaseT = 0;
    if (fin.gun === 'back') att.fig.holdGun(att.gun, 'back');
    vic.gun.visible = false;
    this.hud.lb.classList.add('show');
    this.hud.root.classList.add('cine');
    this.hud.fin.querySelector('div').textContent = att.def.finisher.name;
    this.hud.fin.classList.add('show');
    this.input.reset();
    sfx.whoosh();
  }

  updateFinisher(dt) {
    const F = this.fin;
    F.t += dt;
    const { fin, att, vic, frameYaw, origin } = F;
    const s = sampleFinisher(fin, Math.min(F.t, fin.dur));
    const place = (c, r, baseYaw) => {
      const cs = Math.cos(frameYaw), sn = Math.sin(frameYaw);
      c.pos.set(origin.x + r.x * cs + r.z * sn, r.y, origin.z - r.x * sn + r.z * cs);
      c.yaw = frameYaw + baseYaw + r.ry;
      c.fig.root.position.copy(c.pos);
      c.fig.root.rotation.set(0, c.yaw, 0);
    };
    place(att, s.A.root, Math.PI);
    place(vic, s.V.root, 0);
    att.fig.applyPose(s.A.pose, dt, 30);
    vic.fig.applyPose(s.V.pose, dt, 30);
    for (const [et, name] of fin.events) {
      const key = et + name;
      if (F.t >= et && !F.fired.has(key)) {
        F.fired.add(key);
        const chest = vic.fig.j.sp.getWorldPosition(V()).add(_v1.set(0, 0.3, 0));
        const dir = _v2.subVectors(vic.pos, att.pos).setY(0.3).normalize();
        if (name === 'hit' || name === 'hitBig') {
          sfx.punch();
          this.fx.bleed(chest, dir, name === 'hitBig' ? 22 : 10);
          if (name === 'hitBig') { this.shake = 0.35; this.slowT = 0.35; }
        } else if (name === 'shot') {
          att.flashT = 0.06;
          sfx.shot(att.gun.userData.kind, false, 1);
          this.fx.bleed(chest, dir, 14);
          const m = att.gun.userData.muzzle.getWorldPosition(V());
          this.fx.tracer(m, chest);
          this.shake = 0.15;
        } else if (name === 'whoosh') sfx.whoosh();
        else if (name === 'thud') { sfx.punch(); this.fx.dust(vic.pos.clone().setY(0.1), 14); this.shake = 0.15; }
      }
    }
    // cinematic camera orbit: swing round the side with more room, never leave the play area
    const rad = 3.6;
    const focus = _v3.set(origin.x, 0.85, origin.z).addScaledVector(_v1.set(Math.sin(frameYaw), 0, Math.cos(frameYaw)), 0.5);
    if (F.side === undefined) {
      const room = (s) => {
        const a0 = frameYaw + s * 1.6;
        _dir.set(Math.sin(a0), 0.28, Math.cos(a0)).normalize();
        return Math.min(rayBoxes(this.arena.boxes, focus, _dir, rad), boundsRoom(focus, _dir));
      };
      F.side = room(1) >= room(-1) ? 1 : -1;
    }
    const a = frameYaw + F.side * (1.25 + F.t * 0.32);
    _dir.set(Math.sin(a), 0.28, Math.cos(a)).normalize();
    let d = Math.min(rayBoxes(this.arena.boxes, focus, _dir, rad), boundsRoom(focus, _dir));
    d = Math.min(rad, d - 0.25);
    this.camPos.copy(focus).addScaledVector(_dir, Math.max(1.0, d));
    this.camLook.copy(focus);
    if (F.t >= fin.dur + 0.4) this.endFinisher();
  }

  endFinisher() {
    const { att, vic } = this.fin;
    this.hud.lb.classList.remove('show');
    this.hud.root.classList.remove('cine');
    this.hud.fin.classList.remove('show');
    att.fig.holdGun(att.gun, 'chest');
    vic.state = 'downed';
    this.phase = 'fight';
    this.fin = null;
    this.banner('FINISHED', `${att.def.finisher.name}  +60`, 1.6, att.isBot ? 'red' : 'gold');
    this.ko(vic, att, true);
  }

  // ---------------- per-frame ----------------
  update(rawDt) {
    if (this.paused) return;
    if (this.slowT > 0) { this.slowT -= rawDt; this.timeScale = 0.3; } else this.timeScale = 1;
    const dt = Math.min(0.05, rawDt) * this.timeScale;
    this.time += dt;
    this.phaseT += dt;
    this.arena.update(dt);
    this.fx.update(dt);
    const P = this.player, B = this.bot;

    if (this.input.was('Escape') && this.o.onPause) { this.o.onPause(); }

    if (this.phase === 'finisher') {
      this.updateFinisher(dt);
    } else {
      const fighting = this.phase === 'fight';
      if (this.phase === 'intro' && this.phaseT > 2.4) {
        this.phase = 'fight';
        this.phaseT = 0;
        this.banner('FIGHT', '', 0.9, 'gold');
        sfx.horn();
      }
      if (this.phase === 'roundEnd' && this.phaseT > 3.2) {
        if (this.roundWins.p >= ROUNDS_TO_WIN || this.roundWins.b >= ROUNDS_TO_WIN) {
          this.finish();
          return;
        }
        this.round++;
        this.resetRound(false);
      }
      if (fighting) {
        this.timer -= dt;
        if (this.timer <= 0) {
          this.timer = 0;
          const w = P.kos > B.kos ? P : B.kos > P.kos ? B : P.hp > B.hp ? P : B.hp > P.hp ? B : null;
          this.endRound(w);
        }
      }
      this.updatePlayer(P, dt, fighting);
      this.brain.update(dt, fighting);
      this.updateCombatant(B, dt);
      this.updateCombatant(P, dt);
      // personal space
      _v1.subVectors(P.pos, B.pos).setY(0);
      const sep = _v1.length();
      if (sep < RADIUS * 2 && sep > 1e-4 && P.state !== 'dead' && B.state !== 'dead') {
        _v1.multiplyScalar((RADIUS * 2 - sep) / sep / 2);
        P.pos.add(_v1); B.pos.sub(_v1);
      }
      this.updateCamera(dt);
    }

    // shared visuals
    for (const c of [P, B]) {
      const fl = c.gun.userData.flash;
      if (c.flashT > 0) {
        c.flashT -= dt;
        fl.visible = true;
        fl.rotation.z = Math.random() * Math.PI;
        fl.scale.setScalar(c.stats.quiet ? 0.35 : 0.8 + Math.random() * 0.5);
        c.gun.userData.muzzle.getWorldPosition(this.flashLight.position);
        this.flashLight.intensity = c.stats.quiet ? 2 : 14;
      } else fl.visible = false;
      const beam = c.gun.userData.beam;
      if (beam) {
        beam.visible = c.gun.visible && c.state === 'alive';
        if (beam.visible) {
          const o = c.gun.userData.laserOrigin.getWorldPosition(_v1);
          const q = c.gun.getWorldQuaternion(_q1);
          _dir.set(0, 0, 1).applyQuaternion(q);
          const len = Math.min(40, rayBoxes(this.arena.boxes, o, _dir, 40));
          beam.scale.z = len / c.gun.getWorldScale(_v2).z;
        }
      }
    }
    if (P.flashT <= 0 && B.flashT <= 0) this.flashLight.intensity *= 0.5;

    this.updateHud(dt);
    this.input.endFrame();
  }

  updatePlayer(P, dt, fighting) {
    const inp = this.input;
    const sens = 0.0022 * (save.settings.sens || 1);
    const zoom = this.adsT > 0.5 ? P.stats.zoom : 1;
    if (P.state !== 'dead') {
      P.yaw -= inp.mouse.dx * sens / zoom;
      P.pitch -= inp.mouse.dy * sens / zoom;
    }
    // recoil recovery
    if (this.recoilV) {
      const r = Math.min(this.recoilV, dt * 0.5 + this.recoilV * 0.25);
      P.pitch += r * 1.4;
      this.recoilV -= r;
    }
    P.pitch = Math.max(-1.1, Math.min(1.15, P.pitch));
    const canMove = fighting && P.state === 'alive';
    const mx = canMove ? inp.moveX : 0, my = canMove ? inp.moveY : 0;
    const wantAds = canMove && inp.ads && !(inp.sprint && my > 0);
    this.adsT += ((wantAds ? 1 : 0) - this.adsT) * Math.min(1, dt * 14);
    const sprint = canMove && inp.sprint && my > 0 && !wantAds;
    let speed = (sprint ? 6.4 : 4.3) * P.stats.move * (wantAds ? 0.6 : 1);
    const len = Math.hypot(mx, my);
    const fx = Math.sin(P.yaw), fz = Math.cos(P.yaw);
    const rx = -Math.cos(P.yaw), rz = Math.sin(P.yaw);
    let tx = 0, tz = 0;
    if (len > 0.01) {
      const k = Math.min(1, len) / len;
      tx = (fx * my + rx * mx) * k * speed;
      tz = (fz * my + rz * mx) * k * speed;
    }
    const acc = Math.min(1, dt * 12);
    P.vel.x += (tx - P.vel.x) * acc;
    P.vel.z += (tz - P.vel.z) * acc;
    P.moveF = my; P.moveS = mx;
    P.sprinting = sprint;
    if (canMove && inp.was('Space') && P.pos.y <= 0.001) { P.vy = 4.6; }
    if (canMove) {
      if (inp.was('KeyR')) this.startReload(P);
      if ((P.stats.auto ? inp.fire : inp.was('Fire')) && !sprint) this.fire(P);
      if (isTouch && inp.fire) this.aimAssist(P, dt);
      if (inp.was('KeyF') && this.canFinish(P, this.bot)) this.startFinisher(P, this.bot);
    }
  }

  aimAssist(P, dt) {
    const B = this.bot;
    if (B.state === 'dead') return;
    const to = B.chest(V()).sub(this.camera.position);
    const dist = to.length();
    to.divideScalar(dist);
    const aim = this.camera.getWorldDirection(V());
    const ang = aim.angleTo(to);
    if (ang < 0.12 && this.los(this.camera.position, B.chest(V()))) {
      const ty = Math.atan2(to.x, to.z);
      let dy = ty - P.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      P.yaw += dy * Math.min(1, dt * 4);
      const tp = Math.asin(to.y);
      P.pitch += (tp - P.pitch) * Math.min(1, dt * 3);
    }
  }

  updateCombatant(c, dt) {
    c.t += dt;
    c.fireCD -= dt;
    c.bloom = Math.max(0, c.bloom - dt * 0.12);
    if (c.reloadT > 0) {
      c.reloadT -= dt;
      if (c.reloadT <= 0) { c.reloadT = 0; c.ammo = c.stats.mag; }
    }
    // physics
    if (c.state === 'alive') {
      c.pos.x += c.vel.x * dt;
      c.pos.z += c.vel.z * dt;
      resolveCircle(this.arena.boxes, c.pos, RADIUS);
    } else {
      c.vel.multiplyScalar(0.8);
    }
    if (c.pos.y > 0 || c.vy !== 0) {
      c.vy -= 14 * dt;
      c.pos.y += c.vy * dt;
      if (c.pos.y <= 0) { c.pos.y = 0; c.vy = 0; }
    }
    // health regen
    if (c.state === 'alive' && this.time - c.lastHurt > 5 && c.hp < 100) c.hp = Math.min(100, c.hp + 12 * dt);

    if (c.state === 'downed') {
      c.downT -= dt;
      if (c.downT <= 0 && this.phase === 'fight') {
        this.ko(c, c.foe, false);
      }
    }
    if (c.state === 'dead') {
      c.deadT += dt;
      if (c.deadT > 2.2 && this.phase === 'fight') this.respawn(c);
    }

    // animation
    const fig = c.fig;
    fig.root.position.copy(c.pos);
    fig.root.rotation.set(0, c.yaw, 0);
    const spd = Math.hypot(c.vel.x, c.vel.z);
    if (c.state === 'alive') {
      // local movement direction for leg animation
      const fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
      const lf = (c.vel.x * fx + c.vel.z * fz) / Math.max(spd, 0.001);
      const ls = (c.vel.x * -fz + c.vel.z * fx) / Math.max(spd, 0.001);
      const amp = Math.min(1, spd / 4.3);
      c.moveAmp += (amp - c.moveAmp) * Math.min(1, dt * 10);
      c.phase += dt * (6 + spd * 1.6);
      const pitch = c.isBot ? c.pitch : c.pitch;
      let pose;
      if (c.moveAmp > 0.06) pose = POSES.armedRun(c.t, c.phase, lf >= 0 ? Math.max(0.3, lf) : lf, -ls, c.moveAmp, pitch);
      else pose = POSES.armedIdle(c.t, pitch);
      if (c.pos.y > 0.05) { pose.tL[0] -= 0.6; pose.sL[0] += 0.9; pose.tR[0] -= 0.2; pose.sR[0] += 0.5; }
      if (c.reloadT > 0) pose.sp[0] += 0.25;
      fig.applyPose(pose, dt, 16);
    } else if (c.state === 'downed') {
      fig.ikEnabled = false;
      c.gun.visible = false;
      fig.applyPose(POSES.downed(c.t), dt, 8);
    } else {
      fig.applyPose(POSES.dead(), dt, 7);
    }
    if (c.state === 'alive' && c.gun.visible && !fig.ikEnabled) fig.ikEnabled = true;
  }

  updateCamera(dt) {
    const P = this.player;
    const cam = this.camera;
    if (this.phase === 'intro' && this.round === 1 && this.phaseT < 2.2) {
      // orbit the player
      const a = P.yaw + Math.PI * (1 - this.phaseT / 2.2) * 0.9;
      const focus = _v3.copy(P.pos).setY(1.3);
      _dir.set(Math.sin(a), 0.2, Math.cos(a)).normalize();
      const d = Math.min(3.2, rayBoxes(this.arena.boxes, focus, _dir, 3.2) - 0.2);
      this.camPos.copy(focus).addScaledVector(_dir, d);
      this.camLook.copy(focus);
      cam.position.lerp(this.camPos, 1);
      cam.lookAt(this.camLook);
      this.setFov(this.baseFov);
      return;
    }
    const aim = P.aimDir(_v1);
    const ads = this.adsT;
    const right = _v2.set(-Math.cos(P.yaw), 0, Math.sin(P.yaw));
    const h = P.def.height || 1;
    const pivot = _v3.set(P.pos.x, P.pos.y + (P.state === 'alive' ? 1.58 * h : 0.9), P.pos.z);
    const back = P.state === 'dead' ? 3.4 : (this.camera.aspect < 1 ? 2.9 : 2.5) - ads * 1.15;
    const portrait = this.camera.aspect < 1;
    const side = (portrait ? 0.34 : 0.62) - ads * 0.15;
    // pivot to shoulder, then back
    const shoulder = _c1.copy(pivot).addScaledVector(right, side);
    let sd = rayBoxes(this.arena.boxes, pivot, right, side + 0.2);
    if (sd < side + 0.2) shoulder.copy(pivot).addScaledVector(right, Math.max(0, sd - 0.2));
    const backDir = _c2.copy(aim).negate();
    backDir.y += 0.12;
    backDir.normalize();
    let bd = rayBoxes(this.arena.boxes, shoulder, backDir, back + 0.2);
    bd = Math.min(back, bd - 0.2);
    const want = _c3.copy(shoulder).addScaledVector(backDir, Math.max(0.3, bd));
    if (want.y < 0.25) want.y = 0.25;
    cam.position.copy(want);
    const look = _c4.copy(want).add(aim);
    // shake
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 1.5);
      const s = this.shake * 0.15;
      cam.position.x += (Math.random() - 0.5) * s;
      cam.position.y += (Math.random() - 0.5) * s;
    }
    cam.lookAt(look);
    this.setFov(this.baseFov / (1 + (P.stats.zoom - 1) * ads) + (P.sprinting ? 6 : 0));
  }

  setFov(f) {
    if (Math.abs(this.camera.fov - f) > 0.01) {
      this.camera.fov += (f - this.camera.fov) * 0.3;
      this.camera.updateProjectionMatrix();
    }
  }

  updateHud(dt) {
    const P = this.player, B = this.bot, h = this.hud;
    const set = (key, el, v) => { if (this.hudCache[key] !== v) { this.hudCache[key] = v; el.textContent = v; } };
    const style = (key, el, prop, v) => { if (this.hudCache[key] !== v) { this.hudCache[key] = v; el.style[prop] = v; } };
    set('t', h.timer, String(Math.ceil(this.timer)));
    set('pk', h.pkos, String(P.kos));
    set('bk', h.bkos, String(B.kos));
    set('pn', h.pname, P.def.name);
    set('bn', h.bname, B.def.name);
    set('pr', h.ppips, '●'.repeat(this.roundWins.p) + '○'.repeat(ROUNDS_TO_WIN - this.roundWins.p));
    set('br', h.bpips, '●'.repeat(this.roundWins.b) + '○'.repeat(ROUNDS_TO_WIN - this.roundWins.b));
    style('hp', h.hp, 'width', `${P.state === 'downed' ? (P.downT / DOWN_TIME) * 100 : P.hp}%`);
    style('hpc', h.hp, 'background', P.state === 'downed' ? '#ff3b3b' : P.hp < 35 ? '#ff6b3b' : '#f2f2f2');
    style('ehp', h.ehp, 'width', `${B.state === 'downed' ? (B.downT / DOWN_TIME) * 100 : B.state === 'dead' ? 0 : B.hp}%`);
    style('ehpc', h.ehp, 'background', B.state === 'downed' ? '#ffcf3b' : '#ff3b3b');
    set('am', h.ammo, String(P.ammo));
    set('mg', h.mag, `/${P.stats.mag}`);
    set('wn', h.wname, P.stats.name);
    set('rl', h.reload, P.reloadT > 0 ? 'RELOADING' : P.ammo === 0 ? 'PRESS R' : '');
    // crosshair spread
    const moving = Math.min(1, P.vel.length() / 4);
    const adsK = this.adsT > 0.5 ? P.stats.adsMul : P.stats.hipMul;
    const spread = P.stats.spread * adsK * (1 + moving * 0.8) + P.bloom;
    const px = Math.round(6 + spread * 600 / (1 + (P.stats.zoom - 1) * this.adsT));
    style('cx', h.cross, '--gap', `${px}px`);
    style('cxo', h.cross, 'opacity', P.state === 'alive' && this.phase !== 'finisher' && !P.sprinting ? '1' : '0');
    style('sc', h.scope, 'opacity', this.adsT > 0.8 && P.stats.zoom > 2 ? '1' : '0');
    h.vig.style.opacity = Math.max(0, parseFloat(h.vig.style.opacity || 0) - dt * 1.2);
    const lowHp = P.state === 'alive' && P.hp < 35 ? 0.45 : 0;
    if (+h.vig.style.opacity < lowHp) h.vig.style.opacity = lowHp;
    // prompt
    let prompt = '';
    if (this.phase === 'fight') {
      if (this.canFinish(P, B)) prompt = `${isTouch ? 'TAP FINISH' : '[F]'}  FINISHER — ${P.def.finisher.name}`;
      else if (B.state === 'downed') prompt = 'FINISH THEM — GET CLOSE';
      else if (P.state === 'downed') prompt = `DOWNED — ${Math.ceil(P.downT)}`;
      else if (P.state === 'dead') prompt = 'RESPAWNING…';
    }
    set('pm', h.prompt, prompt);
    h.touchFinish && style('tf', h.touchFinish, 'display', this.canFinish(P, B) ? 'flex' : 'none');
  }

  finish() {
    this.phase = 'over';
    const win = this.roundWins.p > this.roundWins.b;
    const res = {
      win,
      rounds: this.roundWins.p,
      roundsLost: this.roundWins.b,
      kos: this.totals.kos,
      finishers: this.totals.finishers,
      deaths: this.totals.deaths,
      player: this.player.def,
      bot: this.bot.def,
    };
    res.cash = res.kos * 40 + res.finishers * 60 + (win ? 250 : 60);
    this.o.onEnd(res);
  }

  render() {
    if (this.phase === 'finisher') {
      this.camera.position.lerp(this.camPos, 0.12);
      this.camera.lookAt(this.camLook);
      this.setFov(50);
    }
    this.renderer.render(this.scene, this.camera);
  }

  resize(w, h) {
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  dispose() {
    clearTimeout(this._bt);
    // Shared (cached) materials survive between matches; per-match geometry and materials are freed.
    this.scene.traverse((o) => {
      if (o.geometry && !o.geometry._shared) o.geometry.dispose();
      if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => {
        if (m._shared) return;
        // canvas textures re-upload on next use if cached elsewhere, so freeing them is safe
        for (const k of ['map', 'emissiveMap']) if (m[k]) m[k].dispose();
        m.dispose();
      });
    });
  }
}

function coneDir(base, spread) {
  if (spread <= 0) return base.clone();
  // random direction within a cone (gaussian-ish)
  const a = Math.random() * Math.PI * 2;
  const r = spread * Math.sqrt(Math.random());
  const up = Math.abs(base.y) < 0.99 ? _up : _right;
  const u = V().crossVectors(base, up).normalize();
  const v = V().crossVectors(base, u).normalize();
  return base.clone().addScaledVector(u, Math.cos(a) * r).addScaledVector(v, Math.sin(a) * r).normalize();
}
// Distance along dir (xz) before leaving the play area, inset slightly.
function boundsRoom(o, dir) {
  let t = Infinity;
  const inset = 0.35;
  if (dir.x > 1e-4) t = Math.min(t, (BOUNDS.maxX - inset - o.x) / dir.x);
  if (dir.x < -1e-4) t = Math.min(t, (BOUNDS.minX + inset - o.x) / dir.x);
  if (dir.z > 1e-4) t = Math.min(t, (BOUNDS.maxZ - inset - o.z) / dir.z);
  if (dir.z < -1e-4) t = Math.min(t, (BOUNDS.minZ + inset - o.z) / dir.z);
  return Math.max(0, t);
}
const _up = new THREE.Vector3(0, 1, 0);
const _right = new THREE.Vector3(1, 0, 0);

// ---------------- Bot AI ----------------
class BotBrain {
  constructor(game, me, foe) {
    this.g = game;
    this.me = me;
    this.foe = foe;
    this.reset();
  }

  reset() {
    this.goal = null;
    this.goalT = 0;
    this.thinkT = 0;
    this.seeT = 0;
    this.react = this.g.diff.react;
    this.burst = 0;
    this.pauseT = 0;
    this.errNow = this.g.diff.aimErr;
    this.stuckT = 0;
    this.lastPos = this.me.pos.clone();
    this.strafeSeed = Math.random() * 10;
    this.willFinish = null;
    this.aimJitter = V();
  }

  onFoeDowned() {
    this.willFinish = Math.random() < this.g.diff.finish;
  }

  aimVector(out) {
    // aim toward foe's chest (or head sometimes), plus jitter
    const target = this.targetPoint(V());
    return out.subVectors(target, this.me.eye).normalize();
  }

  targetPoint(out) {
    const f = this.foe;
    f.updateHitboxes();
    const idx = f.state === 'alive' ? (this.headAim ? 0 : 1) : 1;
    return out.copy(f.hbPos[idx]).add(this.aimJitter);
  }

  pickGoal() {
    const g = this.g, me = this.me, foe = this.foe;
    const nav = g.arena.nav;
    if (foe.state === 'downed') {
      this.goal = foe.pos.clone();
      return;
    }
    const pref = { shotgun: 4, smg: 8, pistol: 10, rifle: 14 }[me.gun.userData.kind] || 10;
    const low = me.hp < 40 || me.reloadT > 0;
    let best = null, bestS = -Infinity;
    for (let i = 0; i < 28; i++) {
      const p = nav[(Math.random() * nav.length) | 0];
      const dm = p.distanceTo(me.pos);
      if (dm > 14) continue;
      const df = p.distanceTo(foe.pos);
      const sees = g.los(_v1.set(p.x, 1.45, p.z), foe.chest(_v2));
      let s;
      if (low) s = (sees ? -8 : 6) - dm * 0.4 + Math.min(df, 12) * 0.2;
      else s = -Math.abs(df - pref) * 0.6 - dm * 0.25 + (sees ? 4 : 0);
      s += Math.random() * 2;
      if (s > bestS) { bestS = s; best = p; }
    }
    this.goal = best ? best.clone() : null;
    this.goalT = 2.5 + Math.random() * 2;
  }

  update(dt, fighting) {
    const g = this.g, me = this.me, foe = this.foe, D = g.diff;
    if (me.state !== 'alive' || !fighting) {
      me.vel.set(0, 0, 0);
      return;
    }
    // perception
    const eye = me.eye.clone();
    const sees = foe.state !== 'dead' && g.los(eye, foe.chest(V()));
    if (sees) { this.seeT += dt; } else { this.seeT = 0; }

    // goals
    this.thinkT -= dt;
    this.goalT -= dt;
    if (!this.goal || this.goalT <= 0 || this.thinkT <= 0 && me.pos.distanceTo(this.goal) < 0.7) {
      this.pickGoal();
      this.thinkT = 0.4;
    }
    if (foe.state === 'downed') {
      if (this.willFinish === null) this.onFoeDowned();
      this.goal = foe.pos.clone();
    }

    // movement
    let tx = 0, tz = 0;
    let speed = 4.0 * me.stats.move;
    if (this.goal) {
      _v1.subVectors(this.goal, me.pos).setY(0);
      const d = _v1.length();
      const stopAt = foe.state === 'downed' ? 1.3 : 0.4;
      if (d > stopAt) {
        _v1.divideScalar(d);
        tx = _v1.x; tz = _v1.z;
      }
    }
    if (sees && foe.state === 'alive') {
      // strafe perpendicular to the foe
      _v2.subVectors(foe.pos, me.pos).setY(0).normalize();
      const s = Math.sin(g.time * 1.3 + this.strafeSeed) > 0 ? 1 : -1;
      tx += -_v2.z * s * 0.8;
      tz += _v2.x * s * 0.8;
      speed *= 0.8;
    }
    const tl = Math.hypot(tx, tz);
    if (tl > 0.01) { tx = (tx / tl) * speed; tz = (tz / tl) * speed; }
    // avoid walking into walls: probe ahead
    if (tl > 0.01 && circleBlocked(g.arena.boxes, me.pos.x + tx * 0.25, me.pos.z + tz * 0.25, RADIUS)) {
      // try rotating the direction
      for (const ang of [0.8, -0.8, 1.6, -1.6]) {
        const cs = Math.cos(ang), sn = Math.sin(ang);
        const nx = tx * cs - tz * sn, nz = tx * sn + tz * cs;
        if (!circleBlocked(g.arena.boxes, me.pos.x + nx * 0.25, me.pos.z + nz * 0.25, RADIUS)) { tx = nx; tz = nz; break; }
      }
    }
    const acc = Math.min(1, dt * 8);
    me.vel.x += (tx - me.vel.x) * acc;
    me.vel.z += (tz - me.vel.z) * acc;

    // stuck detection
    this.stuckT += dt;
    if (this.stuckT > 1) {
      if (me.pos.distanceTo(this.lastPos) < 0.3 && this.goal && me.pos.distanceTo(this.goal) > 1.5) this.goal = null;
      this.lastPos.copy(me.pos);
      this.stuckT = 0;
    }

    // aiming
    if (foe.state !== 'dead' && (sees || this.seeT === 0)) {
      if (Math.random() < dt * 0.8) this.headAim = Math.random() < (D === DIFF_HARD() ? 0.35 : 0.15);
      if (Math.random() < dt * 3) this.aimJitter.set((Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3, (Math.random() - 0.5) * 0.3);
      const tp = this.targetPoint(V());
      const to = tp.sub(eye);
      const wantYaw = Math.atan2(to.x, to.z);
      const wantPitch = Math.atan2(to.y, Math.hypot(to.x, to.z));
      let dy = wantYaw - me.yaw;
      dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      const turn = D.turn * dt;
      me.yaw += Math.max(-turn, Math.min(turn, dy));
      me.pitch += (wantPitch - me.pitch) * Math.min(1, dt * 6);
      const foeMove = Math.min(1, foe.vel.length() / 4);
      this.errNow = D.aimErr * (1 + foeMove * 0.8) + Math.abs(dy) * 0.4;
      // shooting
      this.pauseT -= dt;
      if (sees && this.seeT > this.react && Math.abs(dy) < 0.2 && this.pauseT <= 0) {
        const dist = me.pos.distanceTo(foe.pos);
        const wantShoot = foe.state === 'alive' || (foe.state === 'downed' && !this.willFinish);
        const inRange = dist < me.stats.range * 1.6;
        if (wantShoot && inRange && me.reloadT <= 0) {
          if (me.fireCD <= 0) {
            g.fire(me);
            this.burst++;
            const [b0, b1] = D.burst;
            const lim = me.stats.auto ? b0 + Math.random() * (b1 - b0) : 1;
            if (this.burst >= lim) {
              this.burst = 0;
              const [p0, p1] = D.pause;
              this.pauseT = (me.stats.auto ? 1 : 1.5) * (p0 + Math.random() * (p1 - p0));
              if (!me.stats.auto) this.pauseT = Math.max(this.pauseT, 1 / me.stats.rof);
            }
          }
        }
      }
    } else {
      // look where we're going
      if (Math.hypot(me.vel.x, me.vel.z) > 0.5) {
        const wantYaw = Math.atan2(me.vel.x, me.vel.z);
        let dy = Math.atan2(Math.sin(wantYaw - me.yaw), Math.cos(wantYaw - me.yaw));
        me.yaw += dy * Math.min(1, dt * 4);
      }
      me.pitch *= 0.9;
    }
    // reload when out of sight and low
    if (!sees && me.ammo < me.stats.mag * 0.4) g.startReload(me);

    // finisher on a downed player
    if (foe.state === 'downed' && this.willFinish && g.canFinish(me, foe) && foe.downT < DOWN_TIME - 0.8) {
      g.startFinisher(me, foe);
    }
    if (foe.state !== 'downed') this.willFinish = null;
  }
}

function DIFF_HARD() { return DIFF.hard; }
