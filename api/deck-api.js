// Deck Bersama API: state, new AI request (queued), undo.
const { currentUser, readBody, json } = require('../lib/auth');
const store = require('../lib/store');
const { DIVS, QUOTA, isCapt, divOf, canEdit, canView, snapshot } = require('../lib/deck');
const { fetchPage, htmlToSlides, sanitize } = require('../lib/deck-import');

const SB_URL = (process.env.SUPABASE_URL || 'https://glluddcvpjwudryiglqx.supabase.co').replace(/\/+$/, '');
const SB_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const SB_PUB = process.env.SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_nmz6hLIg-qVPENQ8Fnr4mA_T11Jydqn'; // public by design
const BUCKET = 'deck-files', MAX_FILE = 35 * 1024 * 1024;
const MIME = /^(image\/(png|jpeg|webp|gif)|application\/pdf|application\/vnd\.openxmlformats-officedocument\.(presentationml\.presentation|wordprocessingml\.document|spreadsheetml\.sheet)|text\/(plain|csv|html))$/;
async function storage(path, body) {
  const headers = { apikey: SB_KEY, 'Content-Type': 'application/json' };
  if (SB_KEY.startsWith('eyJ')) headers.Authorization = `Bearer ${SB_KEY}`;
  const r = await fetch(`${SB_URL}/storage/v1/${path}`, { method: 'POST', headers, body: JSON.stringify(body || {}) });
  const t = await r.text();
  if (!r.ok) throw new Error(`storage ${r.status}: ${t.slice(0, 200)}`);
  return JSON.parse(t);
}
const enc = p => p.split('/').map(encodeURIComponent).join('/');
const fileOk = (f, div, u) => f && typeof f.p === 'string' && f.p.startsWith(`${div}/${u}/`) && !f.p.includes('..');
async function append(user, div, kind, textv, link, files, slides, reply) {
  return store.sb('rpc/deck_append', { method: 'POST', body: { p_div: div, p_u: user.u, p_kind: kind, p_text: textv, p_link: link || null, p_files: files || [], p_slides: slides, p_reply: reply } });
}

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
        store.sb(`deck_request?select=id,u,div,kind,text,link,files,status,reply,created_at,done_at&order=created_at.desc&limit=${capt ? 40 : 15}` + (capt ? '' : `&u=eq.${q(user.u)}`)),
        capt ? 0 : used(user.u)
      ]);
      return json(res, 200, {
        me: { u: user.u, name: user.greet || user.name, div: divOf(user), capt },
        divs: DIVS, sections, requests,
        quota: capt ? null : { used: n, limit: QUOTA }
      });
    }
    if (req.method === 'GET' && a === 'file') {
      const p = String(req.query.p || '');
      if (!Object.keys(DIVS).some(d => p.startsWith(d + '/')) || p.includes('..')) return json(res, 404, { error: 'File tidak ada.' });
      const r = await storage(`object/sign/${BUCKET}/${enc(p)}`, { expiresIn: 3600 });
      res.statusCode = 302; res.setHeader('Location', `${SB_URL}/storage/v1${r.signedURL}`); res.setHeader('Cache-Control', 'private, max-age=1800'); return res.end();
    }
    if (req.method !== 'POST') return json(res, 404, { error: 'Aksi tidak dikenal.' });
    const b = readBody(req);
    const div = String(b.div || '');
    if (!DIVS[div]) return json(res, 400, { error: 'Divisi tidak dikenal.' });
    if (!canEdit(user, div)) return json(res, 403, { error: 'Bagian ini hanya bisa dilihat. Kamu hanya bisa mengedit bagian divisimu.' });
    if (a === 'upload-url') {
      const size = +b.size || 0, type = String(b.type || ''), name = String(b.name || 'file').replace(/[^\w.\- ]+/g, '').slice(-80) || 'file';
      if (size <= 0 || size > MAX_FILE) return json(res, 400, { error: 'Ukuran file maksimal 35 MB.' });
      if (!MIME.test(type)) return json(res, 400, { error: 'Jenis file belum didukung. Pakai gambar (PNG/JPG/WEBP), PDF, PPTX, DOCX, XLSX atau CSV.' });
      const path = `${div}/${user.u}/${Date.now()}-${name.replace(/\s+/g, '_')}`;
      const r = await storage(`object/upload/sign/${BUCKET}/${enc(path)}`, {});
      return json(res, 200, { ok: true, path, url: `${SB_URL}/storage/v1${r.url}`, key: SB_PUB });
    }
    if (a === 'undo') {
      const v = await store.sb('rpc/deck_undo', { method: 'POST', body: { p_div: div, p_by: user.u } });
      return json(res, 200, { ok: v >= 0, version: v });
    }
    // everything below uses one request of the daily quota
    if (!isCapt(user) && await used(user.u) >= QUOTA) return json(res, 429, { error: `Kuota hari ini habis (${QUOTA} permintaan). Coba lagi besok.` });
    const files = (Array.isArray(b.files) ? b.files : []).slice(0, 10).filter(f => fileOk(f, div, user.u))
      .map(f => ({ p: f.p, name: String(f.name || '').slice(0, 120), type: String(f.type || '').slice(0, 100), size: +f.size || 0 }));
    if (a === 'request') {
      const text = String(b.text || '').trim();
      if (text.length < 3 || text.length > 600) return json(res, 400, { error: 'Tulis permintaan 3–600 karakter.' });
      const open = await store.sb(`deck_request?select=id&u=eq.${q(user.u)}&status=in.(antre,proses)`);
      if (open.length >= 5) return json(res, 429, { error: 'Masih ada 5 permintaan dalam antrean. Tunggu sampai selesai dulu.' });
      const [row] = await store.sb('deck_request', { method: 'POST', prefer: 'return=representation', body: { u: user.u, div, text, files, data: await snapshot(user) } });
      return json(res, 200, { ok: true, id: row.id, queued: true });
    }
    if (a === 'import') { // slides built in the browser (PPTX import, image slides): saved immediately
      const kind = b.kind === 'gambar' ? 'gambar' : 'impor-file';
      const slides = sanitize(b.slides, div);
      const label = String(b.label || '').slice(0, 200);
      const n = await append(user, div, kind, kind === 'gambar' ? `Slide gambar: ${label}` : `Impor file: ${label}`, null, files, slides,
        `${slides.length} slide ditambahkan langsung dengan tema GODA (isi asli tidak diubah).`);
      return json(res, 200, { ok: true, added: slides.length, from: n + 2 });
    }
    if (a === 'import-link') {
      let link = String(b.link || '').trim();
      if (!/^https?:\/\//i.test(link)) link = 'https://' + link;
      try { new URL(link); } catch { return json(res, 400, { error: 'Link tidak valid.' }); }
      let page = null, err = '';
      try { page = await fetchPage(link); } catch (e) { err = e.message; }
      const got = page ? htmlToSlides(page.html) : { slides: [] };
      if (got.slides.length) {
        const n = await append(user, div, 'impor-link', `Impor link: ${got.title}`.slice(0, 600), link, files, got.slides,
          `${got.slides.length} slide diimpor dari link dan ditata ulang dengan tema GODA (isi asli tidak diubah).`);
        return json(res, 200, { ok: true, added: got.slides.length, from: n + 2 });
      }
      // Canva and other app-rendered pages cannot be read directly: hand it to the queue.
      const [row] = await store.sb('deck_request', { method: 'POST', prefer: 'return=representation', body: {
        u: user.u, div, kind: 'impor-link', link, files, data: await snapshot(user),
        text: `Impor materi dari link ini tanpa mengubah isinya, tata ulang dengan tema GODA: ${link}`.slice(0, 600) } });
      return json(res, 200, { ok: true, queued: true, id: row.id, note: err || 'Isi link tidak bisa dibaca langsung (mis. Canva). Masuk antrean.' });
    }
    return json(res, 404, { error: 'Aksi tidak dikenal.' });
  } catch (e) {
    console.error('deck-api', e);
    if (/^(Isi impor|Jenis slide|Gambar tidak)/.test(e.message)) return json(res, 400, { error: e.message });
    return json(res, 500, { error: 'Gagal memproses. Coba lagi sebentar.' });
  }
};
