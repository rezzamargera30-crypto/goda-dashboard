// Report Gebyar Akhir Tahun: jumlah pendaftaran masuk / approve / reject per tipe GODA.
// Data asli ada di Supabase Gebyar (tabel `peserta`, hanya admin yang boleh baca).
// Server ini masuk sebagai salah satu admin Gebyar, mengambil kolom jenis_unit & status saja,
// lalu mengirim angka rekap. Nama, WA, foto, dll. tidak pernah keluar dari sini.
//
// Env di Vercel (pilih salah satu):
//   GEBYAR_SERVICE_KEY                     -> service_role / secret key project Gebyar
//   GEBYAR_EMAIL + GEBYAR_PASSWORD         -> akun admin Gebyar (yang dipakai login di admin.html)
const { currentUser, isAdmin, json } = require('../lib/auth');
const store = require('../lib/store');

// Cadangan tanpa akun di Vercel: angka total yang dikirim laptop (Chrome GODA yang sudah login
// di admin Gebyar) ke Supabase dashboard, blok GEBYAR. Hanya total, tanpa rincian per tipe.
async function dariLaptop() {
  if (!store.sb) return null;
  const [row] = await store.sb('dash_block?select=data,updated_at&name=eq.GEBYAR');
  if (!row || !row.data || !row.data.total) return null;
  return { tipe: row.data.tipe || [], per: row.data.per || {}, total: row.data.total, diambil: row.data.diambil || row.updated_at, sumber: 'laptop' };
}

const URL_ = 'https://pkhvjmsivrxmjkblylbw.supabase.co';
const KUNCI = 'sb_publishable_HjzhGZdHkXuwi86vlhXPgw_hEpQFivV';
// Sama dengan dropdown formulir pendaftaran Gebyar. Tipe baru di formulir -> tambahkan juga di sini.
const TIPE = ['G10 Oberon', 'G11 Obelisk', 'G16 Sunray', 'G17 Altair', 'G18 Centurion', 'GD003 Luna', 'GD199 Mecha Kingkong', '118s Apollo', '005s Try', '007 Sky', '008 Aura', '001 Lemon', '002X Garuda X', 'Tipe lain'];

let token = null, tokenSampai = 0, simpan = null, simpanAt = 0;

async function aksesToken() {
  if (process.env.GEBYAR_SERVICE_KEY) return process.env.GEBYAR_SERVICE_KEY;
  if (token && Date.now() < tokenSampai) return token;
  const { GEBYAR_EMAIL: email, GEBYAR_PASSWORD: password } = process.env;
  if (!email || !password) { const e = Error('Akun Gebyar belum diatur di Vercel (GEBYAR_EMAIL & GEBYAR_PASSWORD).'); e.kode = 'setup'; throw e; }
  const r = await fetch(`${URL_}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: KUNCI, 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Error(r.status === 400 ? 'Login Gebyar ditolak. Cek GEBYAR_EMAIL / GEBYAR_PASSWORD di Vercel.' : 'Gagal masuk ke Gebyar (' + r.status + ').');
  token = j.access_token; tokenSampai = Date.now() + Math.max(60, (j.expires_in || 3600) - 120) * 1000;
  return token;
}

async function ambil() {
  const t = await aksesToken(), semua = [];
  for (let i = 0; ; i += 1000) {
    const r = await fetch(`${URL_}/rest/v1/peserta?select=jenis_unit,status&order=id&limit=1000&offset=${i}`, { headers: { apikey: process.env.GEBYAR_SERVICE_KEY || KUNCI, Authorization: `Bearer ${t}` } });
    if (r.status === 401) { token = null; throw Error('Sesi Gebyar habis, coba muat ulang.'); }
    if (!r.ok) throw Error('Data Gebyar gagal diambil (' + r.status + ').');
    const p = await r.json(); semua.push(...p); if (p.length < 1000) break;
  }
  return semua;
}

function rekap(data) {
  const tipeDari = p => TIPE.includes(p.jenis_unit) ? p.jenis_unit : 'Tipe lain';
  const kosong = () => ({ masuk: 0, valid: 0, ditolak: 0, menunggu: 0 });
  const total = kosong(), per = Object.fromEntries(TIPE.map(t => [t, kosong()]));
  for (const p of data) for (const x of [total, per[tipeDari(p)]]) { x.masuk++; if (p.status in x) x[p.status]++; }
  return { tipe: TIPE, total, per, diambil: new Date().toISOString() };
}

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return json(res, 401, { error: 'login' });
  if (!isAdmin(user)) return json(res, 403, { error: 'Khusus admin.' });
  res.setHeader('Cache-Control', 'private, no-store');
  try {
    // Simpan 60 detik supaya banyak tab terbuka tidak membebani Supabase Gebyar.
    if (!simpan || Date.now() - simpanAt > 60000) { simpan = rekap(await ambil()); simpanAt = Date.now(); }
    json(res, 200, simpan);
  } catch (e) {
    if (e.kode === 'setup') { try { const d = await dariLaptop(); if (d) return json(res, 200, d); } catch (x) { /* lanjut ke pesan setup */ } }
    json(res, e.kode === 'setup' ? 503 : 502, { error: e.message, setup: e.kode === 'setup' });
  }
};
