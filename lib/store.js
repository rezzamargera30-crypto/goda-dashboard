// Tiny Upstash Redis client over its REST API (no SDK needed).
// Holds the passwords people set themselves and admin resets; users.json stays read-only.
const URL_ = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
const TOKEN = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;

const enabled = () => !!(URL_ && TOKEN);

async function cmd(...args) {
  if (!enabled()) throw new Error('store not configured');
  const r = await fetch(URL_, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args.map(String))
  });
  const j = await r.json();
  if (!r.ok || j.error) throw new Error('store error: ' + (j.error || r.status));
  return j.result;
}

// acct:<u> = {mode:'pw'|'code', salt, hash, at}
async function getAcct(u) {
  if (!enabled()) return null;
  const v = await cmd('GET', 'acct:' + u);
  return v ? JSON.parse(v) : null;
}
async function getAccts(us) {
  if (!enabled() || !us.length) return us.map(() => null);
  const v = await cmd('MGET', ...us.map(u => 'acct:' + u));
  return v.map(x => (x ? JSON.parse(x) : null));
}
const setAcct = (u, a) => cmd('SET', 'acct:' + u, JSON.stringify({ ...a, at: Date.now() }));

// Failed logins per username: lock for 15 minutes after 8 misses.
const FAIL_MAX = 8, FAIL_TTL = 900;
async function failures(u) { return enabled() ? Number((await cmd('GET', 'fail:' + u)) || 0) : 0; }
async function addFailure(u) {
  if (!enabled()) return;
  const n = await cmd('INCR', 'fail:' + u);
  if (Number(n) === 1) await cmd('EXPIRE', 'fail:' + u, FAIL_TTL);
}
async function clearFailures(u) { if (enabled()) await cmd('DEL', 'fail:' + u); }

module.exports = { enabled, getAcct, getAccts, setAcct, failures, addFailure, clearFailures, FAIL_MAX };
