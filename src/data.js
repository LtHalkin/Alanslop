// All characters, weapons and attachments are original to Cypher Clash.

export const CHARACTERS = [
  {
    id: 'vexx', name: 'VEXX NOVA', aka: 'THE BASEMENT PROPHET', price: 0,
    finisher: { name: 'LAST VERSE', anim: 'stomp' },
    skin: '#c99a76', height: 1.0, build: 0.95, accent: '#e8e2d0',
    top: { type: 'tee', color: '#111114', print: '#cfcfcf' },
    pants: { color: '#1a1a1d', style: 'slim' }, shoes: '#e9e9e9',
    hair: { type: 'bleached', color: '#d8d1bd' }, chain: false,
  },
  {
    id: 'static', name: 'LIL STATIC', aka: 'DIAL TONE', price: 0,
    finisher: { name: 'FEEDBACK', anim: 'uppercut' },
    skin: '#7a4f36', height: 1.0, build: 1.0, accent: '#9fd3ff',
    top: { type: 'jacket', color: '#141414', color2: '#e8e6df' },
    pants: { color: '#202024', style: 'baggy' }, shoes: '#111',
    hair: { type: 'dreads', color: '#3a2b1e', tips: '#c9a46a' }, chain: true,
  },
  {
    id: 'karma', name: 'KIDD KARMA', aka: 'RETURN TO SENDER', price: 0,
    finisher: { name: 'RETURN TO SENDER', anim: 'spinkick' },
    skin: '#8a5a3c', height: 1.02, build: 0.92, accent: '#ffcf6b',
    top: { type: 'shirtless', color: '#8a5a3c' },
    pants: { color: '#111113', style: 'slim' }, shoes: '#222',
    hair: { type: 'dreads', color: '#1d1510' }, chain: true, tattoos: true,
  },
  {
    id: 'obit', name: 'YUNG OBITUARY', aka: 'FRONT PAGE', price: 500,
    finisher: { name: 'REST EASY', anim: 'execution' },
    skin: '#a06e4c', height: 1.0, build: 1.0, accent: '#ff4d4d',
    top: { type: 'hoodie', color: '#2a2a2e' },
    pants: { color: '#8c8c90', style: 'baggy' }, shoes: '#f2f2f2',
    hair: { type: 'none' }, mask: 'ski', maskColor: '#0d0d0f', chain: false,
  },
  {
    id: 'deacon', name: 'DRIP DEACON', aka: 'SUNDAY BEST', price: 750,
    finisher: { name: 'BAPTISM', anim: 'slam' },
    skin: '#5e3b27', height: 1.03, build: 1.05, accent: '#ffffff',
    top: { type: 'tracksuit', color: '#efefef', color2: '#121212' },
    pants: { color: '#efefef', style: 'baggy', stripe: '#121212' }, shoes: '#efefef',
    hair: { type: 'twists', color: '#141010' }, shades: true, chain: true,
  },
  {
    id: 'hex', name: 'HEX HOLLOW', aka: 'THE WITCHING HOUR', price: 750,
    finisher: { name: 'HEX KICK', anim: 'spinkick' },
    skin: '#d1a688', height: 0.95, build: 0.85, accent: '#c58bff', female: true,
    top: { type: 'bomber', color: '#1b1b1f', color2: '#efefef' },
    pants: { color: '#121214', style: 'slim' }, shoes: '#efefef',
    hair: { type: 'long', color: '#121010' }, chain: false,
  },
  {
    id: 'billy', name: 'BLUE TAPE BILLY', aka: 'THE MIXTAPE MENACE', price: 1000,
    finisher: { name: 'REWIND', anim: 'uppercut' },
    skin: '#e0b896', height: 0.98, build: 0.95, accent: '#5aa9ff',
    top: { type: 'hoodie', color: '#24406e' },
    pants: { color: '#cfcfcf', style: 'baggy' }, shoes: '#1a1a1a',
    hair: { type: 'buzz', color: '#5a4030' }, hat: 'beanie', hatColor: '#0f0f10', chain: false,
  },
  {
    id: 'oddz', name: 'ODDZ', aka: 'COIN FLIP KID', price: 1200,
    finisher: { name: 'COIN FLIP', anim: 'execution' },
    skin: '#9b6646', height: 1.0, build: 1.0, accent: '#7dff9a',
    top: { type: 'jacket', color: '#1a1a1a', color2: '#5b6b4a' },
    pants: { color: '#2b2b2e', style: 'baggy' }, shoes: '#e0e0e0',
    hair: { type: 'none' }, mask: 'ski', maskColor: '#2f3a28', chain: true,
  },
  {
    id: 'sirene', name: 'SAINT SIRENE', aka: 'THE CHOIR GIRL', price: 1500,
    finisher: { name: 'HYMN', anim: 'slam' }, female: true,
    skin: '#c58d68', height: 0.96, build: 0.84, accent: '#ffd6f0',
    top: { type: 'bomber', color: '#e7e3da', color2: '#1a1a1a' },
    pants: { color: '#e7e3da', style: 'slim' }, shoes: '#111',
    hair: { type: 'bob', color: '#e9e2cf' }, shades: true, chain: true,
  },
  {
    id: 'gravel', name: 'GRAVEL', aka: 'CONCRETE SHOES', price: 2000,
    finisher: { name: 'CONCRETE SHOES', anim: 'stomp' },
    skin: '#4f3222', height: 1.06, build: 1.25, accent: '#ffb35a',
    top: { type: 'tee', color: '#3b3b3f', print: '#ffb35a' },
    pants: { color: '#1b1b1e', style: 'baggy' }, shoes: '#2a2a2a',
    hair: { type: 'buzz', color: '#111' }, hat: 'beanie', hatColor: '#b0782f', chain: true,
  },
  {
    id: 'phantom', name: 'PHANTOM 404', aka: 'PAGE NOT FOUND', price: 3000,
    finisher: { name: 'NOT FOUND', anim: 'execution' },
    skin: '#2a2a2a', height: 1.01, build: 1.0, accent: '#ff2bd6',
    top: { type: 'hoodie', color: '#09090b' },
    pants: { color: '#09090b', style: 'slim' }, shoes: '#09090b',
    hair: { type: 'none' }, mask: 'visor', maskColor: '#0b0b0d', visor: '#ff2bd6', chain: false,
  },
];

export const WEAPONS = [
  { id: 'stick', name: 'THE STICK', type: 'SMG', price: 0, model: 'smg',
    dmg: 13, rof: 12, auto: true, mag: 30, reload: 1.7, spread: 0.028, range: 30, recoil: 0.010, pellets: 1, move: 1.0 },
  { id: 'strap', name: 'THE STRAP', type: 'PISTOL', price: 0, model: 'pistol',
    dmg: 24, rof: 5.5, auto: false, mag: 12, reload: 1.2, spread: 0.012, range: 40, recoil: 0.022, pellets: 1, move: 1.08 },
  { id: 'choppa', name: 'THE CHOPPA', type: 'RIFLE', price: 600, model: 'rifle',
    dmg: 19, rof: 9, auto: true, mag: 30, reload: 2.1, spread: 0.018, range: 60, recoil: 0.016, pellets: 1, move: 0.93 },
  { id: 'pump', name: 'THE PUMP', type: 'SHOTGUN', price: 900, model: 'shotgun',
    dmg: 10, rof: 1.3, auto: false, mag: 6, reload: 2.4, spread: 0.075, range: 18, recoil: 0.05, pellets: 9, move: 0.95 },
];

// Each slot: list of options. Stat mods are additive fractions (0.2 = +20%).
export const SLOTS = ['muzzle', 'mag', 'sight', 'stock', 'under', 'laser', 'wrap'];

export const ATTACHMENTS = {
  muzzle: [
    { id: 'none', name: 'FACTORY BARREL', price: 0, desc: 'No changes.' },
    { id: 'comp', name: 'COMPENSATOR', price: 150, mods: { recoil: -0.3 }, desc: '-30% recoil' },
    { id: 'supp', name: 'SUPPRESSOR', price: 250, mods: { recoil: -0.1, dmg: -0.08, quiet: 1 }, desc: 'Quiet shots, -10% recoil, -8% damage' },
    { id: 'brake', name: 'MUZZLE BRAKE', price: 200, mods: { recoil: -0.45, spread: 0.12 }, desc: '-45% recoil, +12% spread' },
  ],
  mag: [
    { id: 'none', name: 'STANDARD MAG', price: 0, desc: 'No changes.' },
    { id: 'ext', name: 'EXTENDED MAG', price: 200, mods: { mag: 0.5, reload: 0.1 }, desc: '+50% ammo, +10% reload time' },
    { id: 'drum', name: 'DRUM MAG', price: 400, mods: { mag: 1.5, reload: 0.35, move: -0.06 }, desc: '+150% ammo, slower reload and movement' },
    { id: 'fast', name: 'FAST MAG', price: 250, mods: { reload: -0.35 }, desc: '-35% reload time' },
  ],
  sight: [
    { id: 'none', name: 'IRON SIGHTS', price: 0, zoom: 1.25, desc: '1.25x zoom' },
    { id: 'dot', name: 'RED DOT', price: 150, zoom: 1.45, mods: { adsSpread: -0.25 }, desc: '1.45x zoom, tighter aim' },
    { id: 'holo', name: 'HOLO', price: 200, zoom: 1.6, mods: { adsSpread: -0.3 }, desc: '1.6x zoom, tighter aim' },
    { id: 'scope', name: 'SCOPE 4X', price: 350, zoom: 2.8, mods: { adsSpread: -0.5, move: -0.04 }, desc: '2.8x zoom, very tight aim' },
  ],
  stock: [
    { id: 'none', name: 'FACTORY STOCK', price: 0, desc: 'No changes.' },
    { id: 'fold', name: 'FOLDING STOCK', price: 150, mods: { move: 0.06, recoil: 0.12 }, desc: '+6% move speed, +12% recoil' },
    { id: 'heavy', name: 'HEAVY STOCK', price: 200, mods: { recoil: -0.25, move: -0.04 }, desc: '-25% recoil, slower movement' },
  ],
  under: [
    { id: 'none', name: 'NOTHING', price: 0, desc: 'No changes.' },
    { id: 'grip', name: 'VERTICAL GRIP', price: 150, mods: { spread: -0.18 }, desc: '-18% spread' },
    { id: 'angled', name: 'ANGLED GRIP', price: 150, mods: { recoil: -0.15, spread: -0.06 }, desc: '-15% recoil, -6% spread' },
  ],
  laser: [
    { id: 'none', name: 'NO LASER', price: 0, desc: 'No changes.' },
    { id: 'red', name: 'RED LASER', price: 150, color: '#ff2a2a', mods: { hipSpread: -0.3 }, desc: '-30% hip-fire spread' },
    { id: 'green', name: 'GREEN LASER', price: 175, color: '#3dff6a', mods: { hipSpread: -0.3 }, desc: '-30% hip-fire spread' },
    { id: 'purple', name: 'PURPLE LASER', price: 200, color: '#b95cff', mods: { hipSpread: -0.3 }, desc: '-30% hip-fire spread' },
  ],
  wrap: [
    { id: 'factory', name: 'FACTORY', price: 0, body: 'solid', base: '#2a2a2d', furn: '#1a1a1c' },
    { id: 'woodland', name: 'WOODLAND', price: 150, body: 'camo', base: '#6b6a4e', c2: '#3d3a28', c3: '#a39f80', furn: '#3a2e20' },
    { id: 'grape', name: 'GRAPE CAMO', price: 300, body: 'camo', base: '#8d8a78', c2: '#4b4a3f', c3: '#d8d4c2', furn: '#9b5cff' },
    { id: 'digital', name: 'URBAN DIGITAL', price: 250, body: 'digital', base: '#7a7d82', c2: '#3a3c40', c3: '#c4c7cc', furn: '#222' },
    { id: 'zebra', name: 'ZEBRA', price: 300, body: 'stripes', base: '#efefef', c2: '#111', furn: '#111' },
    { id: 'ice', name: 'ICED OUT', price: 450, body: 'ice', base: '#bfe7ff', c2: '#ffffff', furn: '#e8f6ff', metal: 0.6 },
    { id: 'gold', name: 'SOLID GOLD', price: 800, body: 'gold', base: '#d4a63a', c2: '#fff0b0', furn: '#1a1a1a', metal: 0.9 },
    { id: 'pink', name: 'BUBBLEGUM', price: 300, body: 'solid', base: '#ff8fcf', furn: '#ffffff' },
  ],
};

export function findAtt(slot, id) {
  return ATTACHMENTS[slot].find((a) => a.id === id) || ATTACHMENTS[slot][0];
}

// Combine base weapon stats with its attachment loadout.
export function weaponStats(weaponId, loadout) {
  const w = WEAPONS.find((x) => x.id === weaponId) || WEAPONS[0];
  const m = { recoil: 0, dmg: 0, spread: 0, mag: 0, reload: 0, move: 0, adsSpread: 0, hipSpread: 0, quiet: 0 };
  for (const slot of SLOTS) {
    const a = findAtt(slot, loadout?.[slot]);
    if (a.mods) for (const k in a.mods) m[k] += a.mods[k];
  }
  const sight = findAtt('sight', loadout?.sight);
  const laser = findAtt('laser', loadout?.laser);
  return {
    ...w,
    dmg: w.dmg * (1 + m.dmg),
    recoil: w.recoil * Math.max(0.2, 1 + m.recoil),
    spread: w.spread * Math.max(0.3, 1 + m.spread),
    hipMul: Math.max(0.4, 1.6 + m.hipSpread * 1.6),
    adsMul: Math.max(0.15, 0.45 + m.adsSpread * 0.45),
    mag: Math.round(w.mag * (1 + m.mag)),
    reload: w.reload * Math.max(0.4, 1 + m.reload),
    move: w.move * (1 + m.move),
    quiet: m.quiet > 0,
    zoom: sight.zoom || 1.25,
    laserColor: laser.color || null,
  };
}

export const ARENAS = [{ id: 'station', name: 'DEAD END STATION' }];
