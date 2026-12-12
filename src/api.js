import { save, persist } from './save.js';

async function call(path, body) {
  const r = await fetch(path, body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  let data = {};
  try { data = await r.json(); } catch {}
  if (!r.ok) throw new Error(data.error || `Request failed (${r.status})`);
  return data;
}

export async function claimTag(tag) {
  const d = await call('/api/claim', { tag });
  save.tag = d.tag;
  save.secret = d.secret;
  persist();
  return d;
}

export async function submitResult(res) {
  if (!save.tag || !save.secret) return null;
  try {
    return await call('/api/result', { tag: save.tag, secret: save.secret, win: res.win, kos: res.kos, finishers: res.finishers });
  } catch { return null; }
}

export async function leaderboard() {
  return (await call('/api/leaderboard')).top || [];
}
