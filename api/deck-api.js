// Deck Bersama API: state, new AI request (queued), undo.
const { currentUser, readBody, json } = require('../lib/auth');
const store = require('../lib/store');
const { DIVS, QUOTA, isCapt, divOf, canEdit, canView, snapshot } = require('../lib/deck');

const q = encodeURIComponent;
// start of today in WIB (UTC+7), as ISO
const todayWIB = () => { const n = new Date(Date.now() + 7 * 3600e3); n.setUTCHours(0, 0, 0, 0); return new Date(n - 7 * 3600e3).toISOString(); };

async function used(u) {
  const rows = await store.sb(`deck_request?select=id&u=eq.${q(u)}&created_at=gte.${q(todayWIB())}`);
  return rows.length;
}

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return json(res, 401, { error: 'Sesi habis, silakan login lagi.' });
  if (!canView(user)) return json(res, 403, { error: 'Akun ini belum punya akses Deck.' });
  if (!store.sb || !store.enabled()) return json(res, 503, { error: 'Penyimpanan Deck belum aktif.' });
  const a = (req.query && req.query.a) || 'state';
  try {
    if (req.method === 'GET' && a === 'state') {
      const capt = isCapt(user);
      const [sections, requests, n] = await Promise.all([
        store.sb('deck_section?select=div,slides,version,updated_by,updated_at'),
        store.sb(`deck_request?select=id,u,div,text,status,reply,created_at,done_at&order=created_at.desc&limit=${capt ? 40 : 15}` + (capt ? '' : `&u=eq.${q(user.u)}`)),
        capt ? 0 : used(user.u)
      ]);
      return json(res, 200, {
        me: { u: user.u, name: user.greet || user.name, div: divOf(user), capt },
        divs: DIVS, sections, requests,
        quota: capt ? null : { used: n, limit: QUOTA }
      });
    }
    if (req.method === 'POST' && a === 'request') {
      const b = readBody(req);
      const div = String(b.div || ''), text = String(b.text || '').trim();
      if (!DIVS[div]) return json(res, 400, { error: 'Divisi tidak dikenal.' });
      if (!canEdit(user, div)) return json(res, 403, { error: 'Bagian ini hanya bisa dilihat. Kamu hanya bisa mengedit bagian divisimu.' });
      if (text.length < 3 || text.length > 600) return json(res, 400, { error: 'Tulis permintaan 3–600 karakter.' });
      if (!isCapt(user) && await used(user.u) >= QUOTA) return json(res, 429, { error: `Kuota hari ini habis (${QUOTA} permintaan). Coba lagi besok.` });
      const open = await store.sb(`deck_request?select=id&u=eq.${q(user.u)}&status=in.(antre,proses)`);
      if (open.length >= 5) return json(res, 429, { error: 'Masih ada 5 permintaan dalam antrean. Tunggu sampai selesai dulu.' });
      const [row] = await store.sb('deck_request', { method: 'POST', prefer: 'return=representation', body: { u: user.u, div, text, data: snapshot(user) } });
      return json(res, 200, { ok: true, id: row.id });
    }
    if (req.method === 'POST' && a === 'undo') {
      const div = String(readBody(req).div || '');
      if (!DIVS[div] || !canEdit(user, div)) return json(res, 403, { error: 'Tidak bisa membatalkan bagian ini.' });
      const v = await store.sb('rpc/deck_undo', { method: 'POST', body: { p_div: div, p_by: user.u } });
      return json(res, 200, { ok: v >= 0, version: v });
    }
    return json(res, 404, { error: 'Aksi tidak dikenal.' });
  } catch (e) {
    console.error('deck-api', e);
    return json(res, 500, { error: 'Gagal memproses. Coba lagi sebentar.' });
  }
};
