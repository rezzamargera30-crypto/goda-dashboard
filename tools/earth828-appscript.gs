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
  const cache = CacheService.getScriptCache();
  const hit = cache.get('u828');
  if (hit && !e.parameter.fresh) return ContentService.createTextOutput(hit).setMimeType(ContentService.MimeType.JSON);
  const ss = SpreadsheetApp.getActive();
  const data = { title: ss.getName(), url: ss.getUrl(), at: new Date().toISOString(), sheets: [] };
  SHEETS.forEach(n => { const sh = ss.getSheetByName(n); if (sh) data.sheets.push(baca(sh)); });
  const txt = JSON.stringify(data);
  if (txt.length < 95000) cache.put('u828', txt, 300);
  return ContentService.createTextOutput(txt).setMimeType(ContentService.MimeType.JSON);
}

function baca(sh) {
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
  const w = []; for (let c = 1; c <= nc; c++) w.push(sh.isColumnHiddenByUser(c) ? 0 : sh.getColumnWidth(c));
  const h = []; for (let i = 1; i <= nr; i++) h.push(sh.isRowHiddenByUser(i) ? 0 : sh.getRowHeight(i));
  const merges = r.getMergedRanges().map(m => [m.getRow() - 1, m.getColumn() - 1, m.getNumRows(), m.getNumColumns()]);
  return { name: sh.getName(), gid: sh.getSheetId(), w, h, v, st, gaya, merges };
}

const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
