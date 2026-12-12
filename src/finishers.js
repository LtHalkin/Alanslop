import { makePose, lerpPose, POSES } from './characters.js';

// Finisher cinematics. Frame: victim kneels at origin facing +Z; attacker
// starts in front at +Z facing the victim. Root keys: {x, y, z, ry} where ry
// is added to the base facing (attacker faces -Z, victim faces +Z).

const ready = () => makePose({
  hy: -0.05, sp: [0.12, 0, 0], nk: [-0.1, 0, 0],
  uL: [-0.55, 0, 0.3], lL: [-2.1, 0, 0], uR: [-0.55, 0, -0.3], lR: [-2.1, 0, 0],
  tL: [-0.3, 0, 0.08], sL: [0.35, 0, 0], tR: [0.18, 0, -0.08], sR: [0.3, 0, 0],
});

const P = {
  ready,
  armsOut: () => POSES.armsOut(0),
  surrender: () => POSES.surrender(0),
  dead: () => POSES.dead(),
  deadSide: () => makePose({ ...POSES.dead(), hr: [-1.5, 0, 1.2], nk: [0.2, -0.5, 0] }),
  airborne: () => makePose({
    hy: -0.2, hr: [-0.9, 0, 0], sp: [-0.3, 0, 0], nk: [-0.6, 0, 0],
    uL: [-0.6, 0, 1.6], lL: [-0.5, 0, 0], uR: [-0.6, 0, -1.6], lR: [-0.5, 0, 0],
    tL: [-0.6, 0, 0.1], sL: [1.0, 0, 0], tR: [-0.2, 0, -0.1], sR: [0.6, 0, 0],
  }),
  headSnap: () => makePose({
    ...POSES.surrender(0), sp: [-0.3, 0.6, 0.4], nk: [-0.4, 0.9, 0.3],
    uL: [0, 0, 1.0], lL: [-0.3, 0, 0], uR: [0, 0, -0.6], lR: [-0.2, 0, 0],
  }),
  kickChamber: () => makePose({
    ...ready(), sp: [-0.1, 0, 0], tR: [-1.5, 0, 0], sR: [1.7, 0, 0], tL: [0, 0, 0], sL: [0.1, 0, 0],
    uL: [-0.3, 0, 0.9], uR: [-0.3, 0, -0.9], lL: [-0.8, 0, 0], lR: [-0.8, 0, 0],
  }),
  kickOut: () => makePose({
    ...ready(), sp: [-0.3, 0, 0], tR: [-1.45, 0, 0], sR: [0.05, 0, 0], tL: [0.1, 0, 0], sL: [0.15, 0, 0],
    uL: [0.2, 0, 1.0], uR: [0.3, 0, -1.0], lL: [-0.6, 0, 0], lR: [-0.6, 0, 0],
  }),
  stompRaise: () => makePose({
    hy: 0, sp: [-0.2, 0, 0], nk: [0.5, 0, 0],
    uL: [-0.6, 0, 1.3], lL: [-0.8, 0, 0], uR: [-0.6, 0, -1.3], lR: [-0.8, 0, 0],
    tL: [0, 0, 0.05], sL: [0.05, 0, 0], tR: [-1.75, 0, 0], sR: [2.0, 0, 0],
  }),
  stompDown: () => makePose({
    hy: -0.12, sp: [0.45, 0, 0], nk: [0.4, 0, 0],
    uL: [0.4, 0, 0.7], lL: [-0.5, 0, 0], uR: [0.4, 0, -0.7], lR: [-0.5, 0, 0],
    tL: [0.15, 0, 0.05], sL: [0.35, 0, 0], tR: [-0.85, 0, 0], sR: [0.4, 0, 0],
  }),
  uppercutLoad: () => makePose({
    ...ready(), hy: -0.18, sp: [0.35, 0.4, 0], uR: [0.45, 0, -0.25], lR: [-1.7, 0, 0],
    tL: [-0.6, 0, 0.1], sL: [0.8, 0, 0], tR: [0.3, 0, -0.1], sR: [0.6, 0, 0],
  }),
  uppercutHit: () => makePose({
    ...ready(), hy: 0.04, sp: [-0.25, -0.4, 0], nk: [-0.3, 0, 0], uR: [-2.7, 0, -0.2], lR: [-0.5, 0, 0],
    tL: [-0.3, 0, 0.1], sL: [0.2, 0, 0], tR: [0.1, 0, -0.1], sR: [0.1, 0, 0],
  }),
  sideKick: () => makePose({
    hy: -0.05, hr: [0, 0, 0.35], sp: [0, 0, -0.35], nk: [0, 0, 0.3],
    uL: [-0.3, 0, 0.6], lL: [-1.4, 0, 0], uR: [-0.3, 0, -0.6], lR: [-1.4, 0, 0],
    tL: [0, 0, 0.0], sL: [0.15, 0, 0], tR: [-0.2, 0, -1.5], sR: [0.1, 0, 0],
  }),
  grabLow: () => makePose({
    hy: -0.28, sp: [0.6, 0, 0], nk: [-0.2, 0, 0],
    uL: [-1.4, 0, 0.1], lL: [-0.3, 0, 0], uR: [-1.4, 0, -0.1], lR: [-0.3, 0, 0],
    tL: [-0.7, 0, 0.1], sL: [1.0, 0, 0], tR: [-0.2, 0, -0.1], sR: [0.6, 0, 0],
  }),
  liftHigh: () => makePose({
    hy: 0, sp: [-0.2, 0, 0], nk: [-0.4, 0, 0],
    uL: [-3.0, 0, 0.25], lL: [-0.3, 0, 0], uR: [-3.0, 0, -0.25], lR: [-0.3, 0, 0],
    tL: [-0.1, 0, 0.15], sL: [0.1, 0, 0], tR: [0.1, 0, -0.15], sR: [0.1, 0, 0],
  }),
  slamDown: () => makePose({
    hy: -0.35, sp: [0.8, 0, 0], nk: [0.2, 0, 0],
    uL: [-1.1, 0, 0.2], lL: [-0.2, 0, 0], uR: [-1.1, 0, -0.2], lR: [-0.2, 0, 0],
    tL: [-0.9, 0, 0.15], sL: [1.2, 0, 0], tR: [0.0, 0, -0.15], sR: [0.8, 0, 0],
  }),
  carried: () => makePose({ ...POSES.dead(), hy: -0.94, hr: [-1.55, 0, 0], uL: [0, 0, 0.6], uR: [0, 0, -0.6] }),
  aimDown: (t) => POSES.armedIdle(t, -0.55),
  aimWalk: (t) => POSES.armedRun(t, t * 9, 1, 0, 0.6, -0.2),
};

// Each key: [time, poseName | fn(t), root]
export const FINISHERS = {
  stomp: {
    dur: 2.7, gun: 'back',
    A: [
      [0, 'ready', { z: 1.25 }],
      [0.32, 'kickChamber', { z: 1.15 }],
      [0.48, 'kickOut', { z: 1.0 }],
      [0.75, 'ready', { z: 1.05 }],
      [1.15, 'ready', { x: 0.45, z: 0.15, ry: 0.5 }],
      [1.45, 'stompRaise', { x: 0.45, z: -0.05, ry: 0.5 }],
      [1.62, 'stompDown', { x: 0.45, z: -0.1, ry: 0.5 }],
      [2.1, 'stompDown', { x: 0.45, z: -0.1, ry: 0.5 }],
      [2.7, 'armsOut', { x: 0.45, z: 0.1, ry: 0.5 }],
    ],
    V: [
      [0, 'surrender', {}],
      [0.48, 'surrender', {}],
      [0.62, 'airborne', { z: -0.3, y: 0.15 }],
      [0.85, 'dead', { z: -0.45 }],
      [1.62, 'dead', { z: -0.45 }],
      [1.68, 'dead', { z: -0.45, y: -0.05 }],
      [2.7, 'dead', { z: -0.45 }],
    ],
    events: [[0.3, 'whoosh'], [0.48, 'hit'], [1.4, 'whoosh'], [1.62, 'hitBig']],
  },
  uppercut: {
    dur: 2.6, gun: 'back',
    A: [
      [0, 'ready', { z: 1.4 }],
      [0.3, 'uppercutLoad', { z: 0.62 }],
      [0.48, 'uppercutHit', { z: 0.55 }],
      [0.9, 'uppercutHit', { z: 0.55 }],
      [1.3, 'ready', { z: 0.6 }],
      [2.0, 'armsOut', { z: 0.6 }],
      [2.6, 'armsOut', { z: 0.6 }],
    ],
    V: [
      [0, 'surrender', {}],
      [0.48, 'surrender', {}],
      [0.7, 'airborne', { y: 0.9, z: -0.5 }],
      [1.05, 'airborne', { y: 0.4, z: -1.2 }],
      [1.2, 'dead', { z: -1.6 }],
      [1.3, 'dead', { z: -1.65, y: 0.04 }],
      [2.6, 'dead', { z: -1.7 }],
    ],
    events: [[0.25, 'whoosh'], [0.48, 'hitBig'], [1.2, 'thud']],
  },
  spinkick: {
    dur: 2.5, gun: 'back',
    A: [
      [0, 'ready', { z: 1.35 }],
      [0.3, 'ready', { z: 1.0, ry: 0 }],
      [0.45, 'sideKick', { z: 0.9, ry: Math.PI * 0.9 }],
      [0.62, 'sideKick', { z: 0.85, ry: Math.PI * 1.55 }],
      [0.85, 'ready', { z: 0.85, ry: Math.PI * 2 }],
      [1.6, 'armsOut', { z: 0.85, ry: Math.PI * 2 }],
      [2.5, 'armsOut', { z: 0.85, ry: Math.PI * 2 }],
    ],
    V: [
      [0, 'surrender', {}],
      [0.56, 'surrender', {}],
      [0.68, 'headSnap', { ry: 0.6 }],
      [1.0, 'deadSide', { x: 0.5, ry: 1.2 }],
      [1.1, 'deadSide', { x: 0.55, ry: 1.25, y: 0.04 }],
      [2.5, 'deadSide', { x: 0.55, ry: 1.25 }],
    ],
    events: [[0.35, 'whoosh'], [0.58, 'hitBig'], [1.0, 'thud']],
  },
  execution: {
    dur: 2.9, gun: 'hold',
    A: [
      [0, 'aimWalk', { z: 2.3 }],
      [0.8, 'aimWalk', { z: 1.25 }],
      [1.0, 'aimDown', { z: 1.15 }],
      [2.2, 'aimDown', { z: 1.15 }],
      [2.9, 'aimDown', { z: 1.15 }],
    ],
    V: [
      [0, 'surrender', {}],
      [1.25, 'surrender', {}],
      [1.45, 'airborne', { z: -0.3, y: 0.05 }],
      [1.7, 'dead', { z: -0.5 }],
      [2.9, 'dead', { z: -0.5 }],
    ],
    events: [[1.25, 'shot'], [1.5, 'shot'], [1.75, 'shot'], [1.3, 'hit']],
  },
  slam: {
    dur: 2.8, gun: 'back',
    A: [
      [0, 'ready', { z: 1.3 }],
      [0.4, 'grabLow', { z: 0.62 }],
      [0.95, 'liftHigh', { z: 0.55 }],
      [1.15, 'liftHigh', { z: 0.55 }],
      [1.38, 'slamDown', { z: 0.55 }],
      [1.9, 'slamDown', { z: 0.55 }],
      [2.8, 'armsOut', { z: 0.55 }],
    ],
    V: [
      [0, 'surrender', {}],
      [0.45, 'surrender', {}],
      [0.95, 'carried', { y: 1.95, z: 0.4, ry: Math.PI / 2, x: -0.45 }],
      [1.15, 'carried', { y: 2.0, z: 0.4, ry: Math.PI / 2, x: -0.45 }],
      [1.38, 'carried', { y: 0.1, z: -0.15, ry: Math.PI / 2, x: -0.45 }],
      [1.48, 'carried', { y: 0.22, z: -0.2, ry: Math.PI / 2, x: -0.45 }],
      [1.6, 'carried', { y: 0.12, z: -0.25, ry: Math.PI / 2, x: -0.45 }],
      [2.8, 'carried', { y: 0.12, z: -0.25, ry: Math.PI / 2, x: -0.45 }],
    ],
    events: [[0.5, 'whoosh'], [1.0, 'whoosh'], [1.38, 'hitBig']],
  },
};

function poseAt(k, t) {
  const p = P[k[1]] || k[1];
  return typeof p === 'function' ? p(t) : p;
}

const ease = (x) => x * x * (3 - 2 * x);

function sampleTrack(track, t) {
  if (t <= track[0][0]) return { pose: poseAt(track[0], t), root: fill(track[0][2]) };
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i], b = track[i + 1];
    if (t <= b[0]) {
      const u = ease((t - a[0]) / Math.max(1e-4, b[0] - a[0]));
      const ra = fill(a[2]), rb = fill(b[2]);
      return {
        pose: lerpPose(poseAt(a, t), poseAt(b, t), u),
        root: { x: ra.x + (rb.x - ra.x) * u, y: ra.y + (rb.y - ra.y) * u, z: ra.z + (rb.z - ra.z) * u, ry: ra.ry + (rb.ry - ra.ry) * u },
      };
    }
  }
  const last = track[track.length - 1];
  return { pose: poseAt(last, t), root: fill(last[2]) };
}

function fill(r) { return { x: r.x || 0, y: r.y || 0, z: r.z || 0, ry: r.ry || 0 }; }

export function sampleFinisher(fin, t) {
  return { A: sampleTrack(fin.A, t), V: sampleTrack(fin.V, t) };
}
