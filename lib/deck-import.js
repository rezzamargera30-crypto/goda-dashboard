// Deck Bersama import: turn an outside presentation (HTML page / web deck) into slides in our theme
// without rewriting the wording. Also validates slides sent by the browser (PPTX import, images).
const dns = require('dns').promises;
const net = require('net');

const MAX_BYTES = 3 * 1024 * 1024, MAX_SLIDES = 30, PER = 6;

// --- safe fetch (no private / internal addresses) -------------------------------------
function privateIp(ip) {
  if (net.isIPv6(ip)) {
    const v = ip.toLowerCase();
    if (v.startsWith('::ffff:')) return privateIp(v.slice(7));
    return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe80');
  }
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}
async function checkHost(u) {
  if (!/^https?:$/.test(u.protocol)) throw new Error('Link harus diawali http:// atau https://');
  if (u.username || u.password) throw new Error('Link tidak valid.');
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = net.isIP(host) ? [host] : (await dns.lookup(host, { all: true })).map(a => a.address);
  if (!addrs.length || addrs.some(privateIp)) throw new Error('Link ini tidak bisa dibuka.');
}
async function fetchPage(link) {
  let u = new URL(link);
  for (let hop = 0; hop < 4; hop++) {
    await checkHost(u);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 9000);
    let r;
    try {
      r = await fetch(u, { redirect: 'manual', signal: ctl.signal, headers: { 'User-Agent': 'Mozilla/5.0 (GODA Deck import)', Accept: 'text/html,application/xhtml+xml' } });
    } finally { clearTimeout(t); }
    if (r.status >= 300 && r.status < 400 && r.headers.get('location')) { u = new URL(r.headers.get('location'), u); continue; }
    if (!r.ok) throw new Error(`Halaman tidak bisa dibuka (kode ${r.status}). Pastikan link bisa dilihat siapa saja.`);
    const type = r.headers.get('content-type') || '';
    if (!/html|text\/plain/.test(type)) throw new Error('Link ini bukan halaman web. Untuk file PPT, pakai Impor file.');
    const reader = r.body.getReader(); const parts = []; let n = 0;
    for (;;) { const { done, value } = await reader.read(); if (done) break; n += value.length; if (n > MAX_BYTES) { ctl.abort(); break; } parts.push(value); }
    return { url: u.toString(), html: Buffer.concat(parts.map(p => Buffer.from(p))).toString('utf8') };
  }
  throw new Error('Terlalu banyak pengalihan link.');
}

// --- HTML → slides ----------------------------------------------------------------------
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', hellip: '…', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', bull: '•' };
const text = h => h.replace(/<br\s*\/?>/gi, ' ').replace(/<[^>]+>/g, ' ')
  .replace(/&(#x?[0-9a-f]+|\w+);/gi, (m, e) => e[0] === '#' ? String.fromCodePoint(e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : +e.slice(1)) : (ENT[e.toLowerCase()] ?? m))
  .replace(/\s+/g, ' ').trim();
const clean = html => html.replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style|noscript|svg|template|iframe|head|nav|footer)\b[\s\S]*?<\/\1>/gi, '');

function tableSlides(title, tbl) {
  const rows = (tbl.match(/<tr[\s\S]*?<\/tr>/gi) || []).map(tr => (tr.match(/<t[hd][\s\S]*?<\/t[hd]>/gi) || []).map(text)).filter(r => r.some(Boolean));
  if (rows.length < 2) return [];
  const kolom = rows[0].slice(0, 5), body = rows.slice(1).map(r => r.slice(0, 5));
  const out = [];
  for (let i = 0; i < body.length; i += 8) out.push({ type: 'tabel', judul: title + (i ? ' (lanjutan)' : ''), kolom, baris: body.slice(i, i + 8) });
  return out;
}
function blockSlides(title, html) {
  const out = [];
  (html.match(/<table[\s\S]*?<\/table>/gi) || []).forEach(t => out.push(...tableSlides(title, t)));
  html = html.replace(/<table[\s\S]*?<\/table>/gi, ' ');
  const items = (html.match(/<(li|p|h[3-6]|blockquote|dd|dt)\b[^>]*>[\s\S]*?<\/\1>/gi) || []).map(text).filter(t => t.length > 1);
  let pts = [...new Set(items)];
  if (!pts.length) { const t = text(html); if (t && t !== title) pts = [t]; }
  for (let i = 0; i < pts.length; i += PER) out.push({ type: 'poin', judul: title + (i ? ' (lanjutan)' : ''), poin: pts.slice(i, i + PER) });
  return out;
}
function htmlToSlides(raw) {
  const html = clean(raw);
  const pageTitle = text((raw.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1] || '') || 'Materi impor';
  const body = (html.match(/<body[^>]*>([\s\S]*)<\/body>/i) || [])[1] || html;
  let blocks = [];
  const secs = body.match(/<section\b[\s\S]*?<\/section>/gi) || [];
  if (secs.length >= 2) {
    blocks = secs.map(s => { const h = s.match(/<h[1-3][^>]*>([\s\S]*?)<\/h[1-3]>/i); return { title: h ? text(h[1]) : '', html: h ? s.replace(h[0], ' ') : s }; });
  } else {
    const parts = body.split(/(?=<h[12]\b)/i);
    blocks = parts.map(p => { const h = p.match(/^<h[12][^>]*>([\s\S]*?)<\/h[12]>/i); return { title: h ? text(h[1]) : '', html: h ? p.slice(h[0].length) : p }; });
  }
  const slides = [];
  for (const b of blocks) {
    const t = (b.title || pageTitle).slice(0, 120);
    slides.push(...blockSlides(t, b.html));
    if (slides.length >= MAX_SLIDES) break;
  }
  const words = slides.reduce((n, s) => n + JSON.stringify(s).length, 0);
  return { title: pageTitle, slides: words < 120 ? [] : slides.slice(0, MAX_SLIDES) };
}

// --- validate slides sent by the browser ---------------------------------------------------
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
function sanitize(slides, div) {
  if (!Array.isArray(slides) || !slides.length || slides.length > MAX_SLIDES) throw new Error('Isi impor kosong atau terlalu banyak (maks 30 slide).');
  return slides.map(s => {
    if (s.type === 'poin') return { type: 'poin', judul: str(s.judul, 140), poin: (s.poin || []).slice(0, PER).map(p => str(p, 1200)), ...(s.sumber ? { sumber: str(s.sumber, 160) } : {}) };
    if (s.type === 'tabel') return { type: 'tabel', judul: str(s.judul, 140), kolom: (s.kolom || []).slice(0, 5).map(k => str(k, 80)), baris: (s.baris || []).slice(0, 8).map(r => (r || []).slice(0, 5).map(c => typeof c === 'number' ? c : str(c, 200))), ...(s.sumber ? { sumber: str(s.sumber, 160) } : {}) };
    if (s.type === 'gambar') {
      const g = (s.gambar || []).slice(0, 4).map(x => ({ p: str(x.p, 300), ket: str(x.ket, 140) }));
      if (!g.length || g.some(x => !x.p.startsWith(div + '/') || x.p.includes('..'))) throw new Error('Gambar tidak valid.');
      return { type: 'gambar', judul: str(s.judul, 140), gambar: g };
    }
    throw new Error('Jenis slide impor tidak dikenal.');
  });
}

module.exports = { fetchPage, htmlToSlides, sanitize };
