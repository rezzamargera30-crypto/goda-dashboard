// DAILY-BUGLE: berita kompetitor. Isi & data diambil langsung dari GODA Daily (radar-kompetitor),
// halaman HTML-nya dibaca ulang tiap 5 menit lalu diberi kepala koran klasik "Daily-Bugle".
// app.js, app.css, data/*.json dan api/board diteruskan apa adanya lewat rewrite di vercel.json.
const SRC = 'https://radar-kompetitor-goda.vercel.app/';
const TTL = 5 * 60 * 1000;
let cache = null, at = 0;

const STAR = '<svg class="star" viewBox="0 0 100 100" aria-hidden="true"><path d="M50 0 L57 43 L100 50 L57 57 L50 100 L43 57 L0 50 L43 43 Z" fill="#F26B1D"/></svg>';
const MAST = `<header class="mast bugle">
    <div class="bg-ear l"><span>Edisi harian</span><b>EARTH-616</b></div>
    <a href="#ringkasan" class="logo bg-name" aria-label="Daily-Bugle, ke beranda">Daily${STAR}Bugle</a>
    <div class="bg-ear r"><span>Berita kompetitor</span><b>GODA Retail</b></div>
    <p class="motto">Membaca pasar. Menemukan cerita. Menggerakkan GODA.</p>
  </header>`;

function ubah(html) {
  const v = Date.now().toString(36);
  return html
    .replace('<head>', '<head>\n<base href="/daily-bugle/">')
    .replace(/<title>[^<]*<\/title>/, '<title>Daily-Bugle | GODA Retail</title>')
    .replace(/(<meta name="(?:application-name|apple-mobile-web-app-title)" content=")[^"]*/g, '$1Daily-Bugle')
    .replace(/<link rel="manifest"[^>]*>/, '')
    .replace('</head>', '<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=UnifrakturMaguntia&display=swap">\n<link rel="stylesheet" href="/daily-bugle-skin.css?v=' + v + '">\n</head>')
    .replace(/<header class="mast">[\s\S]*?<\/header>/, MAST)
    .replace('<div class="dateline">', '<div class="bg-back"><a href="/">← J.A.R.V.I.S · EARTH-616</a><a href="/earth-828">EARTH-828 →</a></div>\n  <div class="dateline">')
    .replace(/GODA Daily · /g, 'Daily-Bugle · sumber GODA Daily · ');
}

async function halaman() {
  if (cache && Date.now() - at < TTL) return cache;
  try {
    const r = await fetch(SRC, { cache: 'no-store' });
    if (!r.ok) throw Error('status ' + r.status);
    const t = await r.text();
    if (!/<header class="mast">/.test(t)) throw Error('format GODA Daily berubah');
    cache = ubah(t); at = Date.now();
  } catch (e) {
    if (!cache) cache = `<!doctype html><meta charset="utf-8"><title>Daily-Bugle</title><body style="font:16px Georgia,serif;padding:40px;background:#f4efe3">` +
      `<h1>Daily-Bugle</h1><p>Mesin cetak sedang berhenti: GODA Daily belum bisa dibaca (${String(e.message).replace(/[<&]/g, '')}). Coba muat ulang sebentar lagi.</p><p><a href="/">← Kembali ke J.A.R.V.I.S</a></p>`;
  }
  return cache;
}

module.exports = { halaman };
