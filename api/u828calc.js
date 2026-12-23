// EARTH-828 · data CALC untuk filter dashboard (hanya baca).
// Dibaca langsung dari ekspor CSV Google Sheets (spreadsheet dibagikan lewat tautan), disimpan 5 menit,
// cadangan terakhir di Supabase (dash_block U828C). Spreadsheet tidak pernah diubah dari sini.
const { currentUser, isAdmin, json } = require('../lib/auth');
const store = require('../lib/store');

const ID = '1POjmBbGbn4L6DOMGuDpWrby1OiTv2aQnsCwtopcUzvA';
const SRC = `https://docs.google.com/spreadsheets/d/${ID}/gviz/tq?tqx=out:csv&sheet=CALC&range=A1:AY5000`;
// kolom yang dipakai (huruf kolom CALC -> nama singkat)
const KOL = { A: 'jenis', B: 'divisi', C: 'pic', D: 'project', E: 'area', F: 'titik', G: 'item', H: 'grade', J: 'tahun', K: 'bulan',
  P: 'nilai', U: 'budget', AA: 'status', AD: 'selesai', AE: 'bpb', AF: 'bxp', AG: 'bobot', AH: 'id', AO: 'n', AW: 'am', AX: 'rm', AY: 'sd' };
const idx = k => k.split('').reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1;
const ANGKA = new Set(['tahun', 'bulan', 'nilai', 'budget', 'selesai', 'bpb', 'bxp', 'bobot', 'n']);
const TTL = 5 * 60 * 1000;
let mem = null, memAt = 0;

function csv(t) {                       // pengurai CSV sederhana (tanda kutip ganda)
  const out = []; let row = [], cur = '', q = false;
  for (let i = 0; i < t.length; i++) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); out.push(row); row = []; cur = ''; } else if (ch !== '\r') cur += ch; }
  if (cur || row.length) { row.push(cur); out.push(row); }
  return out;
}
// angka dari ekspor CSV memakai format Indonesia: koma = desimal, titik = ribuan
const num = s => { s = String(s || '').trim(); if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.'); const n = +s; return s && isFinite(n) ? n : 0; };

async function ambil() {
  const r = await fetch(SRC, { redirect: 'follow' });
  const t = await r.text();
  if (!r.ok || !/^"Jenis"/.test(t)) throw Error(r.status === 401 || r.status === 403 ? 'spreadsheet tidak dibagikan lewat tautan' : 'CALC tidak terbaca (' + r.status + ')');
  const R = csv(t), cols = Object.keys(KOL), ix = cols.map(idx), names = cols.map(k => KOL[k]);
  const rows = [];
  for (const x of R.slice(1)) { if (!(x[0] || '').trim()) continue;
    rows.push(ix.map((i, j) => ANGKA.has(names[j]) ? num(x[i]) : String(x[i] || '').trim())); }
  const d = { at: new Date().toISOString(), kolom: names, rows };
  mem = d; memAt = Date.now();
  // ditunggu, karena fungsi Vercel bisa berhenti begitu jawaban terkirim
  if (store.sb) await store.sb('dash_block', { method: 'POST', body: [{ name: 'U828C', data: d, updated_at: d.at }], prefer: 'resolution=merge-duplicates' }).catch(e => console.error('U828C', e.message));
  return d;
}

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return json(res, 401, { error: 'login' });
  if (!isAdmin(user)) return json(res, 403, { error: 'Khusus admin' });
  res.setHeader('Cache-Control', 'private, no-store');
  if (mem && Date.now() - memAt < TTL && !/[?&]fresh=1/.test(req.url || '')) return json(res, 200, mem);
  try { return json(res, 200, await ambil()); }
  catch (e) {
    let c = mem;
    if (!c && store.sb) { const [row] = await store.sb('dash_block?select=data&name=eq.U828C').catch(() => []); c = row && row.data; }
    if (c) return json(res, 200, Object.assign({}, c, { basi: e.message }));
    return json(res, 502, { error: e.message });
  }
};
