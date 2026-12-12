// Cypher Clash — Cloudflare Worker: serves the static game and a tiny API
// for claiming a unique player tag and a wins leaderboard (Workers KV).

import FILES from './assets.gen.js';

const decoded = new Map();
function serveAsset(url) {
  let path = url.pathname;
  if (path === '/' || !FILES[path]) path = FILES[path] ? path : (path.startsWith('/assets/') ? path : '/index.html');
  const f = FILES[path];
  if (!f) return new Response('Not found', { status: 404 });
  let body = decoded.get(path);
  if (!body) {
    body = Uint8Array.from(atob(f[1]), (c) => c.charCodeAt(0));
    decoded.set(path, body);
  }
  const immutable = path.startsWith('/assets/');
  return new Response(body, {
    headers: {
      'content-type': f[0],
      'cache-control': immutable ? 'public, max-age=31536000, immutable' : 'public, max-age=0, must-revalidate',
      'x-content-type-options': 'nosniff',
    },
  });
}

const TAG_RE = /^[A-Za-z0-9_.]{3,16}$/;
const BLOCKED = ['admin', 'moderator', 'cypherclash', 'official', 'support'];

const json = (data, status = 200, extra = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...extra },
  });

async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function readJson(req) {
  if ((req.headers.get('content-length') | 0) > 2048) return null;
  try { return await req.json(); } catch { return null; }
}

async function updateLeaderboard(env, rec) {
  let lb = (await env.TAGS.get('lb', 'json')) || [];
  lb = lb.filter((r) => r.tag.toLowerCase() !== rec.tag.toLowerCase());
  lb.push({ tag: rec.tag, wins: rec.wins, kos: rec.kos, finishers: rec.finishers });
  lb.sort((a, b) => b.wins - a.wins || b.kos - a.kos || b.finishers - a.finishers);
  lb = lb.slice(0, 50);
  await env.TAGS.put('lb', JSON.stringify(lb));
}

async function api(req, env, url) {
  const path = url.pathname;
  if (path === '/api/check' && req.method === 'GET') {
    const tag = url.searchParams.get('tag') || '';
    if (!TAG_RE.test(tag)) return json({ available: false, reason: 'invalid' });
    const exists = await env.TAGS.get('tag:' + tag.toLowerCase());
    return json({ available: !exists && !BLOCKED.includes(tag.toLowerCase()) });
  }
  if (path === '/api/claim' && req.method === 'POST') {
    const body = await readJson(req);
    const tag = String(body?.tag || '');
    if (!TAG_RE.test(tag)) return json({ error: 'Tags are 3-16 letters, numbers, _ or .' }, 400);
    if (BLOCKED.includes(tag.toLowerCase())) return json({ error: 'That tag is reserved.' }, 409);
    const key = 'tag:' + tag.toLowerCase();
    if (await env.TAGS.get(key)) return json({ error: 'Taken. Try another.' }, 409);
    const secret = crypto.randomUUID() + crypto.randomUUID();
    const rec = { tag, h: await sha256(secret), wins: 0, kos: 0, finishers: 0, created: Date.now(), last: 0 };
    await env.TAGS.put(key, JSON.stringify(rec));
    return json({ tag, secret });
  }
  if (path === '/api/result' && req.method === 'POST') {
    const body = await readJson(req);
    const tag = String(body?.tag || '');
    if (!TAG_RE.test(tag) || typeof body.secret !== 'string') return json({ error: 'bad request' }, 400);
    const key = 'tag:' + tag.toLowerCase();
    const rec = await env.TAGS.get(key, 'json');
    if (!rec || rec.h !== (await sha256(body.secret))) return json({ error: 'unauthorized' }, 401);
    const now = Date.now();
    if (now - (rec.last || 0) < 45000) return json({ error: 'slow down' }, 429);
    const kos = Math.max(0, Math.min(12, body.kos | 0));
    const fin = Math.max(0, Math.min(kos, body.finishers | 0));
    rec.wins += body.win ? 1 : 0;
    rec.kos += kos;
    rec.finishers += fin;
    rec.last = now;
    await env.TAGS.put(key, JSON.stringify(rec));
    await updateLeaderboard(env, rec);
    return json({ ok: true, wins: rec.wins, kos: rec.kos, finishers: rec.finishers });
  }
  if (path === '/api/leaderboard' && req.method === 'GET') {
    const lb = (await env.TAGS.get('lb', 'json')) || [];
    return json({ top: lb }, 200, { 'cache-control': 'public, max-age=20' });
  }
  return json({ error: 'not found' }, 404);
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith('/api/')) {
      try { return await api(req, env, url); } catch (e) { return json({ error: 'server error' }, 500); }
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
    return serveAsset(url);
  },
};
