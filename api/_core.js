// Saves and loads the portal's progress for the signed-in ID.
// Every save is written as a new file named after its time (state/<time>.json),
// so a read never sees an old cached copy, and the last 150 saves are kept as backups.

const COOKIE = 'ar_auth';
const PREFIX = 'state/';
const KEEP = 150;

async function token(user, pw) {
  const data = new TextEncoder().encode('active-recall|' + String(user).trim().toLowerCase() + '|' + pw);
  const buf = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function readCookie(req, name) {
  const h = req.headers.get('cookie') || '';
  const m = h.split(/;\s*/).find(p => p.startsWith(name + '='));
  return m ? decodeURIComponent(m.slice(name.length + 1)) : '';
}
function json(obj, status = 200) {
  return new Response(JSON.stringify(obj), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
}
async function signedIn(req, env) {
  if (!env.APP_USER || !env.APP_PASSWORD) return false;
  return readCookie(req, COOKIE) === (await token(env.APP_USER, env.APP_PASSWORD));
}
async function saves(blob) {
  const out = [];
  let cursor;
  do {
    const r = await blob.list({ prefix: PREFIX, cursor, limit: 1000 });
    out.push(...r.blobs);
    cursor = r.hasMore ? r.cursor : undefined;
  } while (cursor);
  return out.sort((a, b) => (a.pathname < b.pathname ? 1 : -1)); // newest first
}
const stamp = p => Number((p.match(/state\/(\d+)/) || [])[1] || 0);

export async function handle(req, blob, env) {
  if (!(await signedIn(req, env))) return json({ error: 'Sign-in required' }, 401);

  if (req.method === 'GET' && new URL(req.url).searchParams.get('stars')) {
    // Starred cards found in any kept backup – used to recover stars lost when one device overwrote another.
    const all = await saves(blob), ids = new Set();
    for (const b of all) {
      try {
        const r = await blob.get(b.pathname, { access: 'private' });
        const d = JSON.parse(await new Response(r.stream).text()).db;
        (d.cards || []).forEach(c => { if ((c.tags || []).includes('Marked')) ids.add(c.id); });
      } catch {}
    }
    return json({ ids: [...ids], saves: all.length, oldest: all.length ? stamp(all[all.length - 1].pathname) : 0 });
  }

  if (req.method === 'GET') {
    const all = await saves(blob);
    if (!all.length) return json({ updatedAt: 0, db: null });
    const r = await blob.get(all[0].pathname, { access: 'private' });
    const text = await new Response(r.stream).text();
    return new Response(text, { headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
  }

  if (req.method === 'PUT' || req.method === 'POST') {
    const text = await req.text();
    let body;
    try { body = JSON.parse(text); } catch { return json({ error: 'Bad data' }, 400); }
    const t = Number(body.updatedAt);
    if (!t || !body.db || !Array.isArray(body.db.cards)) return json({ error: 'Bad data' }, 400);
    const all = await saves(blob);
    const latest = all.length ? stamp(all[0].pathname) : 0;
    // Another device saved since this device's last agreed copy: the client merges and sends again.
    const conflict = typeof body.baseAt === 'number' ? (latest && latest !== body.baseAt && latest !== t) : latest > t;
    if (conflict && !body.force) return json({ error: 'conflict', updatedAt: latest }, 409);
    if (latest === t) return json({ ok: true, updatedAt: t });
    await blob.put(PREFIX + String(t).padStart(15, '0') + '.json', text, {
      access: 'private', contentType: 'application/json', addRandomSuffix: false, allowOverwrite: true,
    });
    const old = all.slice(KEEP - 1).map(b => b.url);
    if (old.length) { try { await blob.del(old); } catch {} }
    return json({ ok: true, updatedAt: t });
  }

  return json({ error: 'Method not allowed' }, 405);
}
