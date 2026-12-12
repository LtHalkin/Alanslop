import '@fontsource/oswald/400.css';
import '@fontsource/oswald/500.css';
import '@fontsource/oswald/600.css';
import '@fontsource/oswald/700.css';
import '@fontsource/inter/400.css';
import './style.css';
import * as THREE from 'three';
import { CHARACTERS, WEAPONS, SLOTS, ATTACHMENTS, findAtt, weaponStats } from './data.js';
import { save, persist, ownsAttachment, grantAttachment } from './save.js';
import { Stage, renderThumbnails } from './stage.js';
import { Match } from './game.js';
import { MAPS } from './arena.js';
import { Input, isTouch } from './input.js';
import { initAudio, sfx, startMusic, setMusicIntensity, applySettings } from './audio.js';
import { claimTag, submitResult, leaderboard } from './api.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
if (isTouch) document.body.classList.add('touch');

// ---------- renderer ----------
const canvas = $('#gl');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: !isTouch, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, isTouch ? 1.5 : 2));
renderer.setSize(innerWidth, innerHeight, false);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.outputColorSpace = THREE.SRGBColorSpace;

const stage = new Stage(renderer);
const input = new Input(canvas, $('#touch'));
let match = null;
let thumbs = {};
let screen = 'title';
const history = [];

const hud = {
  root: $('#hud'), timer: $('#h-timer'), pkos: $('#h-pkos'), bkos: $('#h-bkos'), pname: $('#h-pname'), bname: $('#h-bname'),
  ppips: $('#h-ppips'), bpips: $('#h-bpips'), hp: $('#h-hp'), ehp: $('#h-ehp'), ammo: $('#h-ammo'), mag: $('#h-mag'),
  wname: $('#h-wname'), reload: $('#h-reload'), cross: $('#h-cross'), hit: $('#h-hit'), prompt: $('#h-prompt'),
  banner: $('#h-banner'), feed: $('#h-feed'), vig: $('#h-vig'), lb: $('#h-lb'), fin: $('#h-fin'), scope: $('#h-scope'),
  touchFinish: $('.t-finish'),
};

// ---------- helpers ----------
const charById = (id) => CHARACTERS.find((c) => c.id === id) || CHARACTERS[0];
const weaponById = (id) => WEAPONS.find((w) => w.id === id) || WEAPONS[0];
const money = (n) => '$' + Math.round(n).toLocaleString('en-US');

function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => t.classList.remove('show'), 1800);
}

function refreshTop() {
  $('#cash').textContent = money(save.cash);
  $('#tagtxt').textContent = save.tag ? '@' + save.tag : 'CLAIM YOUR TAG';
  $('#tagchip').classList.toggle('claimed', !!save.tag);
}

function openModal(id) { $(id).classList.remove('hidden'); sfx.ui(); }
function closeModal(el) { el.closest('.modal').classList.add('hidden'); }
$$('.modal').forEach((m) => {
  m.addEventListener('click', (e) => { if (e.target === m && m.id !== 'm-pause') m.classList.add('hidden'); });
  m.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => closeModal(b)));
});

function confirmBuy(title, body, price, onYes) {
  $('#cf-title').textContent = title;
  $('#cf-body').textContent = body;
  const yes = $('#cf-yes');
  const afford = save.cash >= price;
  yes.textContent = afford ? `BUY ${money(price)}` : `NEED ${money(price - save.cash)} MORE`;
  yes.disabled = !afford;
  yes.onclick = () => {
    if (save.cash < price) return;
    save.cash -= price;
    onYes();
    persist();
    refreshTop();
    sfx.buy();
    $('#m-confirm').classList.add('hidden');
  };
  openModal('#m-confirm');
}

// ---------- screens ----------
function go(name, push = true) {
  initAudio();
  startMusic(0);
  setMusicIntensity(0);
  if (push && screen !== name) history.push(screen);
  screen = name;
  $$('.screen').forEach((s) => s.classList.toggle('on', s.id === 's-' + name));
  $('#topbar').classList.toggle('hidden', name === 'title' && false);
  $('#back').classList.toggle('hidden', name === 'title');
  if (name === 'title') { history.length = 0; showTitle(); }
  if (name === 'select') showSelect();
  if (name === 'crew') showCrew();
  if (name === 'armory') showArmory();
  refreshTop();
}

$('#back').addEventListener('click', () => {
  sfx.ui();
  const prev = history.pop() || 'title';
  go(prev === 'results' ? 'title' : prev, false);
});

$$('[data-go]').forEach((b) => b.addEventListener('click', () => {
  const t = b.dataset.go;
  sfx.ui();
  if (t === 'leaderboard') return showLeaderboard();
  if (t === 'settings') return showSettings();
  go(t);
}));

function showTitle() {
  const owned = save.ownedChars.map(charById);
  const sel = charById(save.selected);
  const others = owned.filter((c) => c.id !== sel.id);
  stage.showTitle([others[0] || sel, sel, others[1] || others[0] || sel], save.weapon);
}

// ----- select -----
let selIndex = 0;
function ownedList() { return CHARACTERS.filter((c) => save.ownedChars.includes(c.id)); }
function showSelect() {
  const list = ownedList();
  selIndex = Math.max(0, list.findIndex((c) => c.id === save.selected));
  renderSelect(true);
}
function renderSelect(rebuild = true) {
  const list = ownedList();
  const c = list[selIndex];
  save.selected = c.id;
  persist();
  $('#sel-count').textContent = `${String(selIndex + 1).padStart(2, '0')} / ${String(list.length).padStart(2, '0')}`;
  $('#sel-name').textContent = c.name;
  $('#sel-meta').innerHTML = '';
  const meta = $('#sel-meta');
  meta.append(`AKA ${c.aka}  ·  FINISHER  ·  `);
  const b = document.createElement('b');
  b.textContent = c.finisher.name;
  meta.append(b);
  document.documentElement.style.setProperty('--accent', c.accent);
  const w = weaponById(save.weapon);
  $('#sel-weapon').textContent = `${w.name} ▸`;
  $$('#sel-diff button').forEach((x) => x.classList.toggle('on', x.dataset.d === save.settings.difficulty));
  const mp = MAPS.find((m) => m.id === save.settings.map);
  $('#sel-map-name').textContent = mp ? mp.name : 'RANDOM MAP';
  if (rebuild) stage.showSelect(c, save.weapon, save.guns[save.weapon]);
}
$('#sel-prev').onclick = () => { const n = ownedList().length; selIndex = (selIndex - 1 + n) % n; sfx.ui(); renderSelect(); };
$('#sel-next').onclick = () => { const n = ownedList().length; selIndex = (selIndex + 1) % n; sfx.ui(); renderSelect(); };
$('#sel-random').onclick = () => {
  const n = ownedList().length;
  if (n > 1) { let k; do { k = (Math.random() * n) | 0; } while (k === selIndex); selIndex = k; }
  sfx.whoosh();
  renderSelect();
};
$('#sel-weapon').onclick = () => { sfx.ui(); go('armory'); };
$$('#sel-diff button').forEach((b) => b.addEventListener('click', () => {
  save.settings.difficulty = b.dataset.d; persist(); sfx.ui(); renderSelect(false);
}));
$('#sel-fight').onclick = () => startMatch();
$('#sel-map').onclick = () => {
  const ids = [...MAPS.map((m) => m.id), 'random'];
  save.settings.map = ids[(ids.indexOf(save.settings.map) + 1) % ids.length];
  persist(); sfx.ui(); renderSelect(false);
};

addEventListener('keydown', (e) => {
  if (screen === 'select' && !match) {
    if (e.code === 'ArrowLeft') $('#sel-prev').click();
    if (e.code === 'ArrowRight') $('#sel-next').click();
    if (e.code === 'Enter') startMatch();
  }
});

// ----- crew -----
function showCrew() {
  stage.showEmpty();
  const grid = $('#crew-grid');
  grid.innerHTML = '';
  for (const c of CHARACTERS) {
    const owned = save.ownedChars.includes(c.id);
    const card = document.createElement('div');
    card.className = 'card-c' + (owned ? '' : ' locked') + (save.selected === c.id ? ' sel' : '');
    const img = document.createElement('img');
    img.alt = c.name;
    img.src = thumbs[c.id] || '';
    const nm = document.createElement('div'); nm.className = 'nm'; nm.textContent = c.name;
    const fn = document.createElement('div'); fn.className = 'fn'; fn.textContent = `FINISHER · ${c.finisher.name}`;
    const st = document.createElement('div');
    if (owned) {
      st.className = 'st';
      st.textContent = '✓ IN YOUR CREW';
      const own = document.createElement('div'); own.className = 'own'; own.textContent = 'OWNED';
      card.append(own);
    } else {
      st.className = 'st ' + (save.cash >= c.price ? 'buy' : 'poor');
      st.textContent = money(c.price);
    }
    card.append(img, nm, fn, st);
    card.onclick = () => {
      if (owned) {
        save.selected = c.id; persist(); sfx.ui(); go('select');
      } else {
        confirmBuy(c.name, `AKA ${c.aka}. Finisher: ${c.finisher.name}. They join your crew for good.`, c.price, () => {
          save.ownedChars.push(c.id);
          save.selected = c.id;
          toast(`${c.name} JOINED YOUR CREW`);
          showCrew();
        });
      }
    };
    grid.append(card);
  }
}

// ----- armory -----
let armWeapon = save.weapon;
let armSlot = 'muzzle';
function showArmory() {
  armWeapon = armWeapon || save.weapon;
  renderArmory();
}
function renderArmory() {
  const w = weaponById(armWeapon);
  const ownedW = save.ownedGuns.includes(w.id);
  const lo = save.guns[w.id];
  $('#arm-type').textContent = w.type;
  $('#arm-name').textContent = w.name;
  stage.showGun(w.id, lo);
  // stats
  const s = weaponStats(w.id, lo);
  const base = weaponStats(w.id, {});
  const rows = [
    ['DAMAGE', (x) => (x.dmg * x.pellets) / 100],
    ['FIRE RATE', (x) => x.rof / 13],
    ['ACCURACY', (x) => 1 - Math.min(1, x.spread * x.hipMul / 0.12)],
    ['RECOIL CONTROL', (x) => 1 - Math.min(1, x.recoil / 0.06)],
    ['MAGAZINE', (x) => x.mag / 75],
    ['MOBILITY', (x) => (x.move - 0.8) / 0.35],
    ['RELOAD SPEED', (x) => 1 - x.reload / 3.5],
  ];
  const st = $('#arm-stats');
  st.innerHTML = '';
  for (const [label, f] of rows) {
    const v = Math.max(0.03, Math.min(1, f(s))), b0 = Math.max(0.03, Math.min(1, f(base)));
    const el = document.createElement('div');
    el.className = 'stat';
    el.innerHTML = `${label}<div class="b"><i class="${v > b0 + 0.005 ? 'up' : ''}" style="width:${v * 100}%"></i></div>`;
    st.append(el);
  }
  // tabs
  const tabs = $('#arm-tabs');
  tabs.innerHTML = '';
  for (const slot of SLOTS) {
    const b = document.createElement('button');
    b.textContent = slot.toUpperCase();
    b.classList.toggle('on', slot === armSlot);
    b.onclick = () => { armSlot = slot; sfx.ui(); renderArmory(); };
    tabs.append(b);
  }
  // options
  const opts = $('#arm-opts');
  opts.innerHTML = '';
  if (!ownedW) {
    const o = document.createElement('div');
    o.className = 'opt on';
    o.innerHTML = `<span class="n">LOCKED</span><span class="p">${money(w.price)}</span><span class="d">Buy this weapon to customize and equip it.</span>`;
    opts.append(o);
  } else {
    for (const a of ATTACHMENTS[armSlot]) {
      const owns = ownsAttachment(w.id, armSlot, a.id);
      const on = (lo[armSlot] || (armSlot === 'wrap' ? 'factory' : 'none')) === a.id;
      const b = document.createElement('button');
      b.className = 'opt' + (on ? ' on' : '');
      const n = document.createElement('span');
      n.className = 'n';
      if (armSlot === 'wrap') {
        const sw = document.createElement('span');
        sw.className = 'sw';
        sw.style.background = `linear-gradient(135deg, ${a.base} 50%, ${a.c2 || a.furn} 50%)`;
        n.append(sw);
      }
      n.append(a.name);
      const p = document.createElement('span');
      p.className = 'p';
      p.textContent = on ? 'EQUIPPED' : owns ? 'OWNED' : money(a.price);
      const d = document.createElement('span');
      d.className = 'd';
      d.textContent = a.desc || (armSlot === 'wrap' ? 'Cosmetic finish.' : '');
      b.append(n, p, d);
      b.onclick = () => {
        if (owns) {
          lo[armSlot] = a.id; persist(); sfx.ui(); renderArmory();
        } else {
          confirmBuy(a.name, `${a.desc || 'Cosmetic wrap'} — for ${w.name}.`, a.price, () => {
            grantAttachment(w.id, armSlot, a.id);
            lo[armSlot] = a.id;
            renderArmory();
          });
        }
      };
      opts.append(b);
    }
  }
  const eq = $('#arm-equip');
  if (!ownedW) {
    eq.textContent = `BUY ${money(w.price)}`;
    eq.disabled = false;
    eq.onclick = () => confirmBuy(w.name, `A ${w.type.toLowerCase()} for your loadout.`, w.price, () => {
      save.ownedGuns.push(w.id);
      save.weapon = w.id;
      toast(`${w.name} UNLOCKED`);
      renderArmory();
    });
  } else if (save.weapon === w.id) {
    eq.textContent = '✓ EQUIPPED';
    eq.disabled = true;
  } else {
    eq.textContent = 'EQUIP';
    eq.disabled = false;
    eq.onclick = () => { save.weapon = w.id; persist(); sfx.buy(); renderArmory(); };
  }
}
function cycleWeapon(d) {
  const i = WEAPONS.findIndex((w) => w.id === armWeapon);
  armWeapon = WEAPONS[(i + d + WEAPONS.length) % WEAPONS.length].id;
  sfx.ui();
  renderArmory();
}
$('#arm-prev').onclick = () => cycleWeapon(-1);
$('#arm-next').onclick = () => cycleWeapon(1);

// ----- leaderboard / tag / settings -----
async function showLeaderboard() {
  openModal('#m-leaderboard');
  const list = $('#lb-list');
  list.innerHTML = '<li class="muted">Loading…</li>';
  try {
    const top = await leaderboard();
    list.innerHTML = '';
    if (!top.length) list.innerHTML = '<li class="muted">Nobody yet. Claim your tag and win a match to be first.</li>';
    top.forEach((r, i) => {
      const li = document.createElement('li');
      if (save.tag && r.tag.toLowerCase() === save.tag.toLowerCase()) li.className = 'me';
      const rank = document.createElement('span'); rank.className = 'r'; rank.textContent = String(i + 1).padStart(2, '0');
      const tag = document.createElement('span'); tag.textContent = '@' + r.tag;
      const w = document.createElement('span'); w.className = 'w'; w.textContent = `${r.wins} W`;
      const k = document.createElement('span'); k.className = 'k'; k.textContent = `${r.kos} KO · ${r.finishers} FIN`;
      li.append(rank, tag, w, k);
      list.append(li);
    });
  } catch {
    list.innerHTML = '<li class="muted">Leaderboard is offline right now.</li>';
  }
}

$('#tagchip').onclick = () => {
  if (save.tag) { toast(`YOU ARE @${save.tag}`); return; }
  $('#claim-err').textContent = '';
  openModal('#m-claim');
  setTimeout(() => $('#claim-input').focus(), 50);
};
$('#claim-go').onclick = async () => {
  const v = $('#claim-input').value.trim();
  const err = $('#claim-err');
  if (!/^[A-Za-z0-9_.]{3,16}$/.test(v)) { err.textContent = 'Use 3–16 letters, numbers, _ or .'; return; }
  $('#claim-go').disabled = true;
  err.textContent = '';
  try {
    await claimTag(v);
    $('#m-claim').classList.add('hidden');
    sfx.buy();
    toast(`@${v} IS YOURS`);
    refreshTop();
  } catch (e) {
    err.textContent = e.message || 'Could not claim that tag.';
  } finally {
    $('#claim-go').disabled = false;
  }
};
$('#claim-input').addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#claim-go').click(); });

function showSettings() {
  $('#set-sens').value = save.settings.sens;
  $('#sens-val').textContent = (+save.settings.sens).toFixed(1);
  $('#set-music').checked = save.settings.music;
  $('#set-sfx').checked = save.settings.sfx;
  openModal('#m-settings');
}
$('#set-sens').oninput = (e) => { save.settings.sens = +e.target.value; $('#sens-val').textContent = (+e.target.value).toFixed(1); persist(); };
$('#p-sens').oninput = (e) => { save.settings.sens = +e.target.value; $('#psens-val').textContent = (+e.target.value).toFixed(1); persist(); };
$('#set-music').onchange = (e) => { save.settings.music = e.target.checked; persist(); applySettings(); };
$('#set-sfx').onchange = (e) => { save.settings.sfx = e.target.checked; persist(); applySettings(); };

// ---------- match ----------
let lastMatchCfg = null;

function startMatch(cfg) {
  initAudio();
  const me = charById(save.selected);
  if (!cfg) {
    const pool = CHARACTERS.filter((c) => c.id !== me.id);
    const bot = pool[(Math.random() * pool.length) | 0];
    const bw = WEAPONS[(Math.random() * WEAPONS.length) | 0].id;
    const randOf = (slot) => ATTACHMENTS[slot][(Math.random() * ATTACHMENTS[slot].length) | 0].id;
    const botLoadout = Object.fromEntries(SLOTS.map((s) => [s, randOf(s)]));
    const mapPick = save.settings.map === 'random' || !MAPS.some((m) => m.id === save.settings.map)
      ? MAPS[(Math.random() * MAPS.length) | 0].id : save.settings.map;
    cfg = { bot, botWeapon: bw, botLoadout, map: mapPick };
  }
  lastMatchCfg = cfg;
  if (match) { match.dispose(); match = null; }
  $$('.screen').forEach((s) => s.classList.remove('on'));
  $('#topbar').classList.add('hidden');
  hud.root.classList.remove('hidden');
  $('#touch').classList.toggle('hidden', !isTouch);
  hud.feed.innerHTML = '';
  match = new Match({
    renderer, input, hud,
    playerDef: me, playerWeapon: save.weapon, playerLoadout: save.guns[save.weapon],
    botDef: cfg.bot, botWeapon: cfg.botWeapon, botLoadout: cfg.botLoadout,
    difficulty: save.settings.difficulty,
    map: cfg.map,
    onEnd: endMatch,
    onPause: pause,
  });
  match.resize(innerWidth, innerHeight);
  input.enabled = true;
  input.reset();
  input.onUnlock = () => { if (match && !match.paused && match.phase !== 'over') pause(); };
  input.lock();
  screen = 'match';
}

function pause() {
  if (!match || match.paused) return;
  match.paused = true;
  input.reset();
  input.unlock();
  $('#p-sens').value = save.settings.sens;
  $('#psens-val').textContent = (+save.settings.sens).toFixed(1);
  $('#m-pause').classList.remove('hidden');
}
function resume() {
  $('#m-pause').classList.add('hidden');
  if (!match) return;
  match.paused = false;
  input.reset();
  input.lock();
}
$('#p-resume').onclick = resume;
$('#h-pause').onclick = pause;
$('#p-quit').onclick = () => {
  $('#m-pause').classList.add('hidden');
  quitMatch();
  go('select');
};
addEventListener('keydown', (e) => {
  if (e.code === 'KeyP' && match && !match.paused && match.phase !== 'over') pause();
  else if ((e.code === 'Escape' || e.code === 'KeyP') && match && match.paused) resume();
});

function quitMatch() {
  input.enabled = false;
  input.unlock();
  if (match) { match.dispose(); match = null; }
  hud.root.classList.add('hidden');
}

async function endMatch(res) {
  setTimeout(async () => {
    quitMatch();
    save.cash += res.cash;
    save.stats.kos += res.kos;
    save.stats.finishers += res.finishers;
    if (res.win) save.stats.wins++; else save.stats.losses++;
    persist();
    screen = 'results';
    $$('.screen').forEach((s) => s.classList.toggle('on', s.id === 's-results'));
    $('#topbar').classList.remove('hidden');
    $('#back').classList.add('hidden');
    const winner = res.win ? res.player : res.bot;
    $('#res-kicker').textContent = res.win ? 'VICTORY' : 'DEFEAT';
    $('#res-title').textContent = `${winner.name} WINS`;
    const r = res.win ? res.rounds : res.roundsLost;
    $('#res-sub').textContent = `TOOK THE MATCH · ${r} ROUNDS · ${res.win ? res.kos : res.deaths} KOS`;
    $('#res-cash').textContent = `+${money(res.cash)}`;
    $('#res-note').textContent = save.tag ? 'Posting to the leaderboard…' : 'Claim your tag to get on the leaderboard.';
    stage.showResults(winner, res.win ? res.bot : res.player);
    refreshTop();
    setMusicIntensity(0);
    if (save.tag) {
      const r2 = await submitResult(res);
      $('#res-note').textContent = r2 ? `@${save.tag}: ${r2.wins} wins · ${r2.kos} KOs on the board` : 'Leaderboard unavailable — result saved locally.';
    }
  }, 600);
}
$('#res-menu').onclick = () => { sfx.ui(); go('title'); };
$('#res-again').onclick = () => startMatch(lastMatchCfg);

// ---------- loop ----------
let last = performance.now();
// Dynamic resolution: drop the pixel ratio when frames run long, recover when there's headroom.
const DPR_MAX = Math.min(devicePixelRatio, isTouch ? 1.5 : 2);
const DPR_MIN = Math.min(DPR_MAX, isTouch ? 0.7 : 1);
let dpr = DPR_MAX, dprCap = DPR_MAX, ftSum = 0, ftN = 0, goodSecs = 0, raisedAt = -1e9;
function adaptResolution(rawMs, now) {
  ftSum += rawMs; ftN++;
  if (ftSum < 1000) return;
  const avg = ftSum / ftN;
  ftSum = 0; ftN = 0;
  let next = dpr;
  if (avg > 21 && dpr > DPR_MIN) {
    next = Math.max(DPR_MIN, dpr - 0.25);
    if (now - raisedAt < 6000) dprCap = Math.max(DPR_MIN, dpr - 0.25); // the last raise didn't stick
    goodSecs = 0;
  } else if (avg < 17.5) {
    if (++goodSecs >= 4 && dpr < dprCap) { next = Math.min(dprCap, dpr + 0.25); raisedAt = now; goodSecs = 0; }
  } else goodSecs = 0;
  if (next !== dpr) { dpr = next; renderer.setPixelRatio(dpr); }
}
window.__dpr = () => dpr;
function frame(now) {
  requestAnimationFrame(frame);
  const raw = now - last;
  const dt = Math.min(0.1, raw / 1000);
  last = now;
  if (match && !match.paused && raw < 250) adaptResolution(raw, now);
  if (match) {
    match.update(dt);
    if (match) match.render();
  } else {
    stage.update(dt);
    stage.render();
  }
}

function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  stage.resize(innerWidth, innerHeight);
  if (match) match.resize(innerWidth, innerHeight);
  else if (screen === 'title') showTitle();
  else if (screen === 'select') renderSelect(true);
}
addEventListener('resize', resize);
document.addEventListener('visibilitychange', () => { if (document.hidden && match && !match.paused) pause(); });

// first user gesture starts audio
addEventListener('pointerdown', () => { initAudio(); startMusic(0); }, { once: true });

// ---------- boot ----------
async function boot() {
  try { await document.fonts.ready; } catch {}
  thumbs = renderThumbnails();
  go('title', false);
  $('#topbar').classList.remove('hidden');
  requestAnimationFrame(frame);
  setTimeout(() => $('#loading').classList.add('done'), 150);
  window.__ready = true;
}
boot();

// expose for automated checks
window.__cc = { get match() { return match; }, save, startMatch, go };
