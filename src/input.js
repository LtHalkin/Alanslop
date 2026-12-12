// Keyboard/mouse with pointer lock, plus touch controls (joystick, look pad, buttons).

export const isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;

export class Input {
  constructor(canvas, touchRoot) {
    this.canvas = canvas;
    this.keys = new Set();
    this.mouse = { dx: 0, dy: 0, fire: false, ads: false };
    this.pressed = new Set(); // one-shot actions this frame
    this.touch = { move: { x: 0, y: 0 }, fire: false, ads: false };
    this.enabled = false;
    this.locked = false;
    this.onUnlock = null;

    this._kd = (e) => {
      if (!this.enabled) return;
      if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
    };
    this._ku = (e) => this.keys.delete(e.code);
    this._mm = (e) => {
      if (!this.enabled || !this.locked) return;
      this.mouse.dx += e.movementX;
      this.mouse.dy += e.movementY;
    };
    this._md = (e) => {
      if (!this.enabled) return;
      if (!this.locked && !isTouch) { this.lock(); return; }
      if (e.button === 0) { this.mouse.fire = true; this.pressed.add('Fire'); }
      if (e.button === 2) this.mouse.ads = true;
    };
    this._mu = (e) => {
      if (e.button === 0) this.mouse.fire = false;
      if (e.button === 2) this.mouse.ads = false;
    };
    this._plc = () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === this.canvas;
      if (was && !this.locked && this.enabled && this.onUnlock) this.onUnlock();
    };
    this._ctx = (e) => e.preventDefault();
    this._blur = () => { this.keys.clear(); this.mouse.fire = false; this.mouse.ads = false; };
    addEventListener('keydown', this._kd);
    addEventListener('keyup', this._ku);
    addEventListener('mousemove', this._mm);
    canvas.addEventListener('mousedown', this._md);
    addEventListener('mouseup', this._mu);
    document.addEventListener('pointerlockchange', this._plc);
    canvas.addEventListener('contextmenu', this._ctx);
    addEventListener('blur', this._blur);

    if (touchRoot) this.setupTouch(touchRoot);
  }

  lock() {
    if (isTouch) return;
    try {
      const p = this.canvas.requestPointerLock({ unadjustedMovement: true });
      if (p && p.catch) p.catch(() => this.canvas.requestPointerLock());
    } catch { this.canvas.requestPointerLock(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }

  setupTouch(root) {
    const stick = root.querySelector('.t-stick');
    const knob = root.querySelector('.t-knob');
    const look = root.querySelector('.t-look');
    let stickId = null, lookId = null, sx = 0, sy = 0, lx = 0, ly = 0;
    const R = 55;
    stick.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      stickId = t.identifier;
      const r = stick.getBoundingClientRect();
      sx = r.left + r.width / 2; sy = r.top + r.height / 2;
      move(t);
      e.preventDefault();
    }, { passive: false });
    const move = (t) => {
      let dx = t.clientX - sx, dy = t.clientY - sy;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      knob.style.transform = `translate(${dx}px, ${dy}px)`;
      this.touch.move.x = dx / R;
      this.touch.move.y = -dy / R;
    };
    look.addEventListener('touchstart', (e) => {
      const t = e.changedTouches[0];
      lookId = t.identifier; lx = t.clientX; ly = t.clientY;
      e.preventDefault();
    }, { passive: false });
    root.addEventListener('touchmove', (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) move(t);
        if (t.identifier === lookId) {
          this.mouse.dx += (t.clientX - lx) * 2.2;
          this.mouse.dy += (t.clientY - ly) * 2.2;
          lx = t.clientX; ly = t.clientY;
        }
      }
      e.preventDefault();
    }, { passive: false });
    const end = (e) => {
      for (const t of e.changedTouches) {
        if (t.identifier === stickId) {
          stickId = null; knob.style.transform = ''; this.touch.move.x = 0; this.touch.move.y = 0;
        }
        if (t.identifier === lookId) lookId = null;
      }
    };
    root.addEventListener('touchend', end);
    root.addEventListener('touchcancel', end);

    const btn = (sel, down, up) => {
      const el = root.querySelector(sel);
      if (!el) return;
      el.addEventListener('touchstart', (e) => {
        down(); el.classList.add('on');
        // a fire button also acts as a look pad
        const t = e.changedTouches[0];
        if (sel === '.t-fire' && lookId === null) { lookId = t.identifier; lx = t.clientX; ly = t.clientY; }
        e.preventDefault(); e.stopPropagation();
      }, { passive: false });
      el.addEventListener('touchend', (e) => { up && up(); el.classList.remove('on'); e.preventDefault(); });
      el.addEventListener('touchcancel', () => { up && up(); el.classList.remove('on'); });
    };
    btn('.t-fire', () => { this.touch.fire = true; this.pressed.add('Fire'); }, () => { this.touch.fire = false; });
    btn('.t-ads', () => { this.touch.ads = !this.touch.ads; });
    btn('.t-reload', () => this.pressed.add('KeyR'));
    btn('.t-finish', () => this.pressed.add('KeyF'));
    btn('.t-pause', () => this.pressed.add('Escape'));
  }

  get moveX() {
    let x = (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0);
    return Math.abs(this.touch.move.x) > 0.15 ? this.touch.move.x : x;
  }
  get moveY() {
    let y = (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    return Math.abs(this.touch.move.y) > 0.15 ? this.touch.move.y : y;
  }
  get sprint() {
    return this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || Math.hypot(this.touch.move.x, this.touch.move.y) > 0.95;
  }
  get fire() { return this.mouse.fire || this.touch.fire; }
  get ads() { return this.mouse.ads || this.touch.ads; }
  was(code) { return this.pressed.has(code); }

  endFrame() {
    this.mouse.dx = 0;
    this.mouse.dy = 0;
    this.pressed.clear();
  }

  reset() {
    this.keys.clear();
    this.mouse.fire = this.mouse.ads = false;
    this.touch.fire = this.touch.ads = false;
    this.touch.move.x = this.touch.move.y = 0;
    this.pressed.clear();
  }
}
