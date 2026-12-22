// EARTH-828: data Project Budget hingga Profit dari Spreadsheet "Dashboard Retail 2027".
// Sumber: Apps Script web app milik pemilik spreadsheet (hanya baca), alamat & kunci di env Vercel
// (U828_URL, U828_KEY). Hasil terakhir disimpan di Supabase sebagai cadangan.
const { currentUser, isAdmin, json } = require('../lib/auth');
const store = require('../lib/store');

const TTL = 5 * 60 * 1000;
let mem = null, memAt = 0, jalan = null;

async function ambil() {
  const url = process.env.U828_URL, key = process.env.U828_KEY;
  if (!url || !key) { const e = Error('Penghubung spreadsheet belum dipasang (U828_URL & U828_KEY di Vercel).'); e.kode = 'setup'; throw e; }
  const r = await fetch(url + (url.includes('?') ? '&' : '?') + 'key=' + encodeURIComponent(key), { redirect: 'follow' });
  const d = await r.json().catch(() => null);
  if (!r.ok || !d || d.error || !Array.isArray(d.sheets)) throw Error((d && d.error) || 'Spreadsheet tidak menjawab (' + r.status + ')');
  mem = d; memAt = Date.now();
  if (store.sb) store.sb('dash_block', { method: 'POST', body: [{ name: 'U828', data: d, updated_at: new Date().toISOString() }], prefer: 'resolution=merge-duplicates' }).catch(() => {});
  return d;
}

async function cadangan() {
  if (!store.sb) return null;
  const [row] = await store.sb('dash_block?select=data&name=eq.U828').catch(() => []);
  return row && row.data;
}

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return json(res, 401, { error: 'login' });
  if (!isAdmin(user)) return json(res, 403, { error: 'Khusus admin' });
  res.setHeader('Cache-Control', 'private, no-store');
  const segar = /[?&]fresh=1/.test(req.url || '');
  if (mem && !segar && Date.now() - memAt < TTL) return json(res, 200, mem);
  try {
    jalan = jalan || ambil().finally(() => { jalan = null; });
    return json(res, 200, await jalan);
  } catch (e) {
    const c = mem || await cadangan();
    if (c) return json(res, 200, Object.assign({}, c, { basi: e.message }));
    return json(res, e.kode === 'setup' ? 503 : 502, { error: e.message, setup: e.kode === 'setup' });
  }
};
