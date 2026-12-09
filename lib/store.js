// Account store on Supabase (Postgres, Singapore) over its REST API, no SDK needed.
// Holds the passwords people set themselves and admin resets; users.json stays read-only.
// Server-only: uses the project's secret key, which must never reach the browser.
//
// Moving off Upstash Redis: while the old KV_* variables are still set, an account that
// is not in Supabase yet is read from Upstash once and copied over, so nobody has to
// set their password again. Remove the KV_* variables once every account shows up in
// Supabase.
const SB_URL = (process.env.SUPABASE_URL || 'https://glluddcvpjwudryiglqx.supabase.co').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const KV_URL = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const KV_TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const enabled = () => !!(SB_URL && SB_KEY);
const FAIL_MAX = 8, FAIL_TTL = 900; // lock for 15 minutes after 8 misses

async function sb(path, { method = 'GET', body, prefer } = {}) {
  if (!enabled()) throw new Error('store not configured');
  const headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SB_KEY}`; // legacy service_role JWT
  if (prefer) headers.Prefer = prefer;
  const r = await fetch(`${SB_URL}/rest/v1/${path}`, { method, headers, body: body && JSON.stringify(body) });
  const text = await r.text();
  if (!r.ok) throw new Error(`store error ${r.status}: ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}
const q = s => encodeURIComponent(s);
const inList = us => `(${us.map(u => `"${String(u).replace(/["\\]/g, '')}"`).join(',')})`;
const toAcct = row => row && { mode: row.mode, salt: row.salt, hash: row.hash, by: row.by_user || undefined, at: Date.parse(row.updated_at) };

// --- one-time copy from Upstash -------------------------------------------------
async function kv(...args) {
  const r = await fetch(KV_URL, { method: 'POST', headers: { Authorization: `Bearer ${KV_TOKEN}`, 'Content-Type': 'application/json' }, body: JSON.stringify(args.map(String)) });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error('kv error: ' + (j.error || r.status));
  return j.result;
}
async function fromUpstash(us) {
  if (!KV_URL || !KV_TOKEN || !us.length) return {};
  let vals;
  try { vals = await kv('MGET', ...us.map(u => 'acct:' + u)); } catch (_) { return {}; }
  const out = {};
  for (let i = 0; i < us.length; i++) {
    if (!vals[i]) continue;
    const a = JSON.parse(vals[i]);
    out[us[i]] = a;
    await sb('accounts', { method: 'POST', prefer: 'resolution=ignore-duplicates', body: {
      u: us[i], mode: a.mode, salt: a.salt, hash: a.hash, by_user: a.by || null, updated_at: new Date(a.at || Date.now()).toISOString() } });
  }
  return out;
}

// --- accounts: {mode:'pw'|'code', salt, hash, by?, at} ----------------------------
async function getAccts(us) {
  if (!enabled() || !us.length) return us.map(() => null);
  const rows = await sb(`accounts?select=*&u=in.${q(inList(us))}`);
  const map = Object.fromEntries(rows.map(r => [r.u, toAcct(r)]));
  Object.assign(map, await fromUpstash(us.filter(u => !map[u])));
  return us.map(u => map[u] || null);
}
async function getAcct(u) { return (await getAccts([u]))[0]; }
async function setAcct(u, a) {
  await sb('accounts?on_conflict=u', { method: 'POST', prefer: 'resolution=merge-duplicates', body: {
    u, mode: a.mode, salt: a.salt, hash: a.hash, by_user: a.by || null, updated_at: new Date().toISOString() } });
}

// --- failed logins ------------------------------------------------------------------
async function failures(u) {
  if (!enabled()) return 0;
  const rows = await sb(`login_failures?select=n&u=eq.${q(u)}&expires_at=gt.${q(new Date().toISOString())}`);
  return rows.length ? rows[0].n : 0;
}
async function addFailure(u) { if (enabled()) await sb('rpc/add_login_failure', { method: 'POST', body: { p_u: u, p_ttl: FAIL_TTL } }); }
async function clearFailures(u) { if (enabled()) await sb(`login_failures?u=eq.${q(u)}`, { method: 'DELETE' }); }

// Until the Supabase variables are set, keep running on Upstash exactly as before.
const kvOn = () => !!(KV_URL && KV_TOKEN);
const upstash = {
  enabled: kvOn,
  async getAcct(u) { if (!kvOn()) return null; const v = await kv('GET', 'acct:' + u); return v ? JSON.parse(v) : null; },
  async getAccts(us) { if (!kvOn() || !us.length) return us.map(() => null); return (await kv('MGET', ...us.map(u => 'acct:' + u))).map(x => (x ? JSON.parse(x) : null)); },
  setAcct: (u, a) => kv('SET', 'acct:' + u, JSON.stringify({ ...a, at: Date.now() })),
  async failures(u) { return kvOn() ? Number((await kv('GET', 'fail:' + u)) || 0) : 0; },
  async addFailure(u) { if (!kvOn()) return; if (Number(await kv('INCR', 'fail:' + u)) === 1) await kv('EXPIRE', 'fail:' + u, FAIL_TTL); },
  async clearFailures(u) { if (kvOn()) await kv('DEL', 'fail:' + u); },
  FAIL_MAX, backend: 'upstash'
};
const supabase = { sb, enabled, getAcct, getAccts, setAcct, failures, addFailure, clearFailures, FAIL_MAX, backend: 'supabase' };

module.exports = enabled() || !kvOn() ? supabase : upstash;
