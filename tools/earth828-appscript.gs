/**
 * EARTH-828 · penghubung Spreadsheet "Dashboard Retail 2027" -> dashboard J.A.R.V.I.S
 * Pasang: Extensions > Apps Script > tempel file ini > Deploy > New deployment >
 *         Type: Web app · Execute as: Me · Who has access: Anyone > Deploy.
 * Hanya MEMBACA sheet. Tanpa kunci yang benar, tidak ada data yang dikirim.
 */
const KUNCI = 'GANTI_DENGAN_KUNCI_RAHASIA';   // samakan dengan U828_KEY di Vercel
const SHEETS = ['DASHBOARD', '1 FLAGSHIP', '2 SERVICE CENTER', '3 BRANDING', '4 VENDOR', '5 SELL IN-OUT',
  '6 MAN POWER', '7 LEASING', '8 MANDIRI', '9 ASURANSI', '10 POSM POP', '11 TRADE-IN'];

function doGet(e) {
  if (!e || !e.parameter || e.parameter.key !== KUNCI) return out({ error: 'akses ditolak' });
  const hit = !e.parameter.fresh && ambilCache();
  const txt = hit || segarkan();
  return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON);
}

// Bangun data semua sheet lalu simpan di cache 15 menit (dipotong per 90 KB).
function segarkan() {
  const ss = SpreadsheetApp.getActive();
  const meta = ukuran(ss);
  const data = { title: ss.getName(), url: ss.getUrl(), at: new Date().toISOString(), meta: meta._err || 'ok', sheets: [] };
  SHEETS.forEach(n => { const sh = ss.getSheetByName(n); if (sh) data.sheets.push(baca(sh, meta[n] || {})); });
  const txt = JSON.stringify(data);
  const parts = {}, N = 90000, n = Math.ceil(txt.length / N);
  for (let i = 0; i < n; i++) parts['u828_' + i] = txt.substr(i * N, N);
  parts.u828_n = String(n);
  try { CacheService.getScriptCache().putAll(parts, 900); } catch (x) { /* terlalu besar: tanpa cache */ }
  return txt;
}

function ambilCache() {
  const c = CacheService.getScriptCache(), n = +c.get('u828_n');
  if (!n) return null;
  const keys = []; for (let i = 0; i < n; i++) keys.push('u828_' + i);
  const got = c.getAll(keys); let txt = '';
  for (const k of keys) { if (got[k] == null) return null; txt += got[k]; }
  return txt;
}

// Lebar/tinggi kolom-baris, yang disembunyikan, dan sel gabungan: satu panggilan Sheets API.
function ukuran(ss) {
  const f = 'sheets(properties(title),merges,data(rowMetadata(pixelSize,hiddenByUser),columnMetadata(pixelSize,hiddenByUser)))';
  const q = SHEETS.map(n => 'ranges=' + encodeURIComponent("'" + n + "'")).join('&');
  const r = UrlFetchApp.fetch('https://sheets.googleapis.com/v4/spreadsheets/' + ss.getId() + '?fields=' + encodeURIComponent(f) + '&' + q,
    { headers: { Authorization: 'Bearer ' + ScriptApp.getOAuthToken() }, muteHttpExceptions: true });
  const out = {};
  if (r.getResponseCode() !== 200) { out._err = r.getResponseCode() + ' ' + r.getContentText().slice(0, 160); return out; }
  JSON.parse(r.getContentText()).sheets.forEach(s => {
    const d = (s.data && s.data[0]) || {};
    out[s.properties.title] = {
      w: (d.columnMetadata || []).map(m => m.hiddenByUser ? 0 : (m.pixelSize || 100)),
      h: (d.rowMetadata || []).map(m => m.hiddenByUser ? 0 : (m.pixelSize || 21)),
      merges: (s.merges || []).map(m => [m.startRowIndex, m.startColumnIndex, m.endRowIndex - m.startRowIndex, m.endColumnIndex - m.startColumnIndex])
    };
  });
  return out;
}

// Jalankan sekali dari editor (pilih fungsi ini > Run) agar data disegarkan otomatis tiap 10 menit.
function pasangPemicu() {
  ScriptApp.getProjectTriggers().forEach(t => { if (t.getHandlerFunction() === 'segarkan') ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('segarkan').timeBased().everyMinutes(10).create();
  segarkan();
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
  let w = (m.w || []).slice(0, nc), h = (m.h || []).slice(0, nr), merges;
  if (w.length) merges = (m.merges || []).filter(x => x[0] < nr && x[1] < nc);
  else {  // cadangan bila Sheets API tidak bisa dipakai: lebar kolom & sel gabungan lewat SpreadsheetApp
    for (let c = 1; c <= nc; c++) w.push(sh.isColumnHiddenByUser(c) ? 0 : sh.getColumnWidth(c));
    merges = r.getMergedRanges().map(x => [x.getRow() - 1, x.getColumn() - 1, x.getNumRows(), x.getNumColumns()]);
    h = [];
  }
  while (w.length < nc) w.push(100);
  return { name: sh.getName(), gid: sh.getSheetId(), w, h, v, st, gaya, merges };
}

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
