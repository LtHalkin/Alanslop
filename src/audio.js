// All sound is synthesized with WebAudio — no external audio assets.
import { save } from './save.js';

let ctx = null, master, sfxBus, musicBus, noiseBuf;
let beat = null;

export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.8;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -12;
  comp.ratio.value = 6;
  master.connect(comp).connect(ctx.destination);
  sfxBus = ctx.createGain();
  musicBus = ctx.createGain();
  sfxBus.connect(master);
  musicBus.connect(master);
  applySettings();
  noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate);
  const d = noiseBuf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
}

export function applySettings() {
  if (!ctx) return;
  sfxBus.gain.value = save.settings.sfx ? 0.9 : 0;
  musicBus.gain.value = save.settings.music ? 0.45 : 0;
}

function noise(t, dur, { type = 'lowpass', freq = 2000, q = 1, gain = 0.5, attack = 0.002, sweep = null, bus = sfxBus } = {}) {
  const src = ctx.createBufferSource();
  src.buffer = noiseBuf;
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.setValueAtTime(freq, t);
  if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
  f.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(bus);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.05);
}

function tone(t, dur, { freq = 100, end = null, type = 'sine', gain = 0.5, attack = 0.002, bus = sfxBus } = {}) {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  if (end) o.frequency.exponentialRampToValueAtTime(end, t + dur);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(bus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sfx = {
  shot(kind, quiet = false, vol = 1) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const v = vol * (quiet ? 0.35 : 1);
    if (quiet) {
      noise(t, 0.09, { type: 'bandpass', freq: 1800, q: 0.8, gain: 0.5 * v });
      tone(t, 0.05, { freq: 300, end: 120, type: 'triangle', gain: 0.3 * v });
      return;
    }
    const big = kind === 'shotgun' ? 1.6 : kind === 'rifle' ? 1.2 : kind === 'pistol' ? 0.9 : 0.8;
    noise(t, 0.12 * big, { type: 'lowpass', freq: 5000, sweep: 600, gain: 0.9 * v });
    noise(t, 0.25 * big, { type: 'lowpass', freq: 900, sweep: 120, gain: 0.6 * v });
    tone(t, 0.12 * big, { freq: 140 * (kind === 'pistol' ? 1.4 : 1), end: 45, type: 'sine', gain: 0.8 * v });
  },
  dry() { if (!ctx) return; tone(ctx.currentTime, 0.04, { freq: 1600, type: 'square', gain: 0.1 }); },
  reload() {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, 0.05, { type: 'highpass', freq: 3000, gain: 0.3 });
    noise(t + 0.35, 0.06, { type: 'bandpass', freq: 1500, q: 4, gain: 0.4 });
    noise(t + 0.5, 0.04, { type: 'highpass', freq: 4000, gain: 0.35 });
  },
  hit(head) {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(t, 0.06, { freq: head ? 1900 : 1200, type: 'square', gain: 0.12 });
    if (head) tone(t + 0.03, 0.08, { freq: 2600, type: 'square', gain: 0.1 });
  },
  hurt() {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, 0.12, { type: 'lowpass', freq: 400, gain: 0.5 });
    tone(t, 0.15, { freq: 90, end: 50, gain: 0.4 });
  },
  impact() {
    if (!ctx) return;
    const t = ctx.currentTime;
    noise(t, 0.05, { type: 'bandpass', freq: 2500, q: 2, gain: 0.08 });
  },
  punch() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(t, 0.18, { freq: 120, end: 40, gain: 0.9 });
    noise(t, 0.12, { type: 'lowpass', freq: 1200, sweep: 200, gain: 0.8 });
  },
  ko() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(t, 0.9, { freq: 110, end: 35, type: 'sawtooth', gain: 0.35 });
    tone(t, 1.2, { freq: 55, end: 30, gain: 0.8 });
    noise(t, 0.6, { type: 'lowpass', freq: 3000, sweep: 100, gain: 0.5 });
  },
  whoosh() {
    if (!ctx) return;
    noise(ctx.currentTime, 0.3, { type: 'bandpass', freq: 400, sweep: 2500, q: 2, gain: 0.35, attack: 0.1 });
  },
  ui() { if (!ctx) return; tone(ctx.currentTime, 0.05, { freq: 900, type: 'triangle', gain: 0.12 }); },
  buy() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [880, 1320, 1760].forEach((f, i) => tone(t + i * 0.07, 0.12, { freq: f, type: 'triangle', gain: 0.15 }));
  },
  bell() {
    if (!ctx) return;
    const t = ctx.currentTime;
    [523, 784, 1046].forEach((f) => tone(t, 1.4, { freq: f, type: 'sine', gain: 0.18, attack: 0.005 }));
  },
  horn() {
    if (!ctx) return;
    const t = ctx.currentTime;
    tone(t, 0.6, { freq: 220, type: 'sawtooth', gain: 0.2, attack: 0.02 });
    tone(t, 0.6, { freq: 277, type: 'sawtooth', gain: 0.15, attack: 0.02 });
  },
};

// ---- music: a dark minor trap loop at 140 BPM, scheduled ahead of time ----
const BPM = 142;
const STEP = 60 / BPM / 4;
const ROOT = 43.65; // F1
const SCALE = [0, 3, 5, 7, 8, 10];
const BASS = [0, -1, -1, 0, -1, -1, 5, -1, 3, -1, -1, -1, 0, -1, 2, -1];
const KICK = [1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0];
const SNARE = [0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0];
const MEL = [12, -1, 15, -1, 13, -1, 12, -1, 8, -1, -1, 7, 8, -1, -1, -1];

export function startMusic(intensity = 0) {
  if (!ctx) return;
  if (beat) { beat.intensity = intensity; return; }
  beat = { step: 0, next: ctx.currentTime + 0.1, intensity, bar: 0 };
  beat.timer = setInterval(schedule, 25);
}

export function setMusicIntensity(i) { if (beat) beat.intensity = i; }

export function stopMusic() {
  if (!beat) return;
  clearInterval(beat.timer);
  beat = null;
}

function note(semi) { return ROOT * Math.pow(2, semi / 12); }

function schedule() {
  if (!ctx || !beat) return;
  while (beat.next < ctx.currentTime + 0.12) {
    const s = beat.step % 16;
    const t = beat.next;
    const full = beat.intensity >= 1;
    if (KICK[s] || (full && s === 14 && beat.bar % 2)) tone(t, 0.12, { freq: 150, end: 45, gain: 0.7, bus: musicBus });
    if (BASS[s] >= 0) {
      const n = note(BASS[s] + (beat.bar % 4 === 3 ? -2 : 0));
      tone(t, STEP * 5, { freq: n * 2, end: n * 1.98, gain: 0.55, attack: 0.005, bus: musicBus });
    }
    if (SNARE[s]) {
      noise(t, 0.16, { type: 'bandpass', freq: 1800, q: 0.7, gain: 0.35, bus: musicBus });
      tone(t, 0.08, { freq: 220, end: 160, type: 'triangle', gain: 0.2, bus: musicBus });
    }
    // hats: 8ths, with 16th/32nd rolls at the end of bars
    const roll = full && s >= 12 && beat.bar % 2 === 1;
    if (s % 2 === 0 || roll) {
      noise(t, 0.03, { type: 'highpass', freq: 7000, gain: s % 4 === 0 ? 0.13 : 0.08, bus: musicBus });
      if (roll) noise(t + STEP / 2, 0.02, { type: 'highpass', freq: 8000, gain: 0.06, bus: musicBus });
    }
    // eerie bell melody
    if (MEL[s] >= 0 && beat.bar % 2 === 0) {
      const f = note(MEL[s] + 36);
      tone(t, 0.7, { freq: f, type: 'sine', gain: 0.07, attack: 0.003, bus: musicBus });
      tone(t, 0.4, { freq: f * 2.01, type: 'sine', gain: 0.025, attack: 0.003, bus: musicBus });
    }
    beat.next += STEP;
    beat.step++;
    if (beat.step % 16 === 0) beat.bar++;
  }
}

void SCALE;
