/**
 * EARTH-828 · penghubung Spreadsheet "Dashboard Retail 2027" -> dashboard J.A.R.V.I.S
 * Pasang: Extensions > Apps Script > tempel file ini > Save > jalankan pasangPemicu (sekali) >
 *         Deploy > New deployment (atau Manage deployments > New version) >
 *         Type: Web app · Execute as: Me · Who has access: Anyone.
 * Membaca semua sheet. Menulis HANYA sel checkbox (slicer) yang diklik dari dashboard.
 * Tanpa kunci yang benar, tidak ada yang dibaca atau diubah.
 */
const KUNCI = 'GANTI_DENGAN_KUNCI_RAHASIA';   // samakan dengan U828_KEY di Vercel
const SHEETS = ['DASHBOARD', '1 FLAGSHIP', '2 SERVICE CENTER', '3 BRANDING', '4 VENDOR', '5 SELL IN-OUT',
  '6 MAN POWER', '7 LEASING', '8 MANDIRI', '9 ASURANSI', '10 POSM POP', '11 TRADE-IN'];
const TTL_DATA = 900, TTL_LAYOUT = 21600;

function doGet(e) {
  const p = (e && e.parameter) || {};
  if (p.key !== KUNCI) return out({ error: 'akses ditolak' });
  if (p.act === 'set') return out(setSlicer(p.sheet, +p.r, +p.c, p.v === 'true'));
  const txt = (!p.fresh && cacheGet('u828')) || segarkan();
  return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON);
}

// Data semua sheet (nilai + gaya), tata letak dari cache 6 jam. Dipanggil pemicu tiap 10 menit.
function segarkan() {
  const ss = SpreadsheetApp.getActive(), L = layout(ss);
  const data = { title: ss.getName(), url: ss.getUrl(), at: new Date().toISOString(), sheets: [] };
  SHEETS.forEach(n => { const sh = ss.getSheetByName(n); if (sh) data.sheets.push(baca(sh, L[n] || { w: [], merges: [] })); });
  const txt = JSON.stringify(data);
  cachePut('u828', txt, TTL_DATA);
  return txt;
}

// Klik slicer: ubah satu checkbox, lalu kirim ulang semua sheet (rumus ikut terhitung).
function setSlicer(name, r, c, v) {
  const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(name);
  if (!sh || SHEETS.indexOf(name) < 0 || !(r >= 0) || !(c >= 0)) return { error: 'sel tidak dikenal' };
  const cell = sh.getRange(r + 1, c + 1), dv = cell.getDataValidation();
  if (!dv || dv.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.CHECKBOX) return { error: 'bukan slicer' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try { cell.setValue(!!v); SpreadsheetApp.flush(); return JSON.parse(segarkan()); }
  finally { lock.releaseLock(); }
}

function layout(ss, paksa) {
  const hit = !paksa && cacheGet('u828_layout');
  if (hit) return JSON.parse(hit);
  const L = {};
  SHEETS.forEach(n => {
    const sh = ss.getSheetByName(n); if (!sh) return;
    const nc = sh.getLastColumn(), w = [];
    for (let c = 1; c <= nc; c++) w.push(sh.isColumnHiddenByUser(c) ? 0 : sh.getColumnWidth(c));
    const merges = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), Math.max(nc, 1)).getMergedRanges()
      .map(x => [x.getRow() - 1, x.getColumn() - 1, x.getNumRows(), x.getNumColumns()]);
    L[n] = { w, merges };
  });
  cachePut('u828_layout', JSON.stringify(L), TTL_LAYOUT);
  return L;
}

function baca(sh, m) {
  const nr = sh.getLastRow(), nc = sh.getLastColumn();
  const r = sh.getRange(1, 1, Math.max(nr, 1), Math.max(nc, 1));
  const v = r.getDisplayValues(), bg = r.getBackgrounds(), fc = r.getFontColors(), fw = r.getFontWeights(),
    fs = r.getFontSizes(), ha = r.getHorizontalAlignments();
  const gaya = [], idx = {};
  const st = v.map((row, i) => row.map((_, j) => {
    const k = [bg[i][j], fc[i][j], fw[i][j] === 'bold' ? 1 : 0, fs[i][j], ha[i][j]].join('|');
    if (!(k in idx)) { idx[k] = gaya.length; gaya.push(k.split('|')); }
    return idx[k];
  }));
  const w = (m.w || []).slice(0, nc); while (w.length < nc) w.push(100);
  const merges = (m.merges || []).filter(x => x[0] < nr && x[1] < nc);
  return { name: sh.getName(), gid: sh.getSheetId(), w, h: [], v, st, gaya, merges };
}

// Pemicu: data tiap 10 menit, tata letak dibaca ulang tiap 5 jam.
function pasangPemicu() {
  ScriptApp.getProjectTriggers().forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('segarkan').timeBased().everyMinutes(10).create();
  ScriptApp.newTrigger('segarkanLayout').timeBased().everyHours(5).create();
  segarkanLayout();
}
function segarkanLayout() { layout(SpreadsheetApp.getActive(), true); segarkan(); }

// Cache dipotong per 90 KB (batas CacheService 100 KB per nilai).
function cachePut(key, txt, ttl) {
  const parts = {}, N = 90000, n = Math.ceil(txt.length / N);
  for (let i = 0; i < n; i++) parts[key + '_' + i] = txt.substr(i * N, N);
  parts[key + '_n'] = String(n);
  try { CacheService.getScriptCache().putAll(parts, ttl); } catch (x) { /* terlalu besar: tanpa cache */ }
}
function cacheGet(key) {
  const c = CacheService.getScriptCache(), n = +c.get(key + '_n');
  if (!n) return null;
  const keys = []; for (let i = 0; i < n; i++) keys.push(key + '_' + i);
  const got = c.getAll(keys); let txt = '';
  for (const k of keys) { if (got[k] == null) return null; txt += got[k]; }
  return txt;
}

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
