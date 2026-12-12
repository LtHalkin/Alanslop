import { WEAPONS, SLOTS } from './data.js';

const KEY = 'cypherclash.save.v1';

function defaults() {
  const guns = {};
  const ownedAtt = {};
  for (const w of WEAPONS) {
    guns[w.id] = Object.fromEntries(SLOTS.map((s) => [s, s === 'wrap' ? 'factory' : 'none']));
    ownedAtt[w.id] = {};
  }
  return {
    tag: null, secret: null,
    cash: 500,
    ownedChars: ['vexx', 'static', 'karma'],
    selected: 'vexx',
    ownedGuns: ['stick', 'strap'],
    weapon: 'stick',
    guns, ownedAtt,
    stats: { wins: 0, losses: 0, kos: 0, finishers: 0 },
    settings: { sens: 1, music: true, sfx: true, difficulty: 'normal', map: 'station' },
  };
}

export const save = load();

function load() {
  const d = defaults();
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (!raw) return d;
    // Merge to survive schema additions.
    const s = { ...d, ...raw };
    s.guns = { ...d.guns, ...(raw.guns || {}) };
    s.ownedAtt = { ...d.ownedAtt, ...(raw.ownedAtt || {}) };
    s.stats = { ...d.stats, ...(raw.stats || {}) };
    s.settings = { ...d.settings, ...(raw.settings || {}) };
    return s;
  } catch {
    return d;
  }
}

export function persist() {
  try { localStorage.setItem(KEY, JSON.stringify(save)); } catch {}
}

export function ownsAttachment(weaponId, slot, attId) {
  if (attId === 'none' || attId === 'factory') return true;
  return !!save.ownedAtt[weaponId]?.[`${slot}:${attId}`];
}

export function grantAttachment(weaponId, slot, attId) {
  save.ownedAtt[weaponId] = save.ownedAtt[weaponId] || {};
  save.ownedAtt[weaponId][`${slot}:${attId}`] = true;
}
