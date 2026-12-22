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

// Klik slicer: ubah satu checkbox, lalu kirim ulang sheet itu (rumus ikut terhitung).
function setSlicer(name, r, c, v) {
  const ss = SpreadsheetApp.getActive(), sh = ss.getSheetByName(name);
  if (!sh || SHEETS.indexOf(name) < 0 || !(r >= 0) || !(c >= 0)) return { error: 'sel tidak dikenal' };
  const cell = sh.getRange(r + 1, c + 1), dv = cell.getDataValidation();
  if (!dv || dv.getCriteriaType() !== SpreadsheetApp.DataValidationCriteria.CHECKBOX) return { error: 'bukan slicer' };
  const lock = LockService.getScriptLock(); lock.waitLock(20000);
  try {
    cell.setValue(!!v); SpreadsheetApp.flush();
    // cepat: baca ulang sheet yang diklik saja, sisipkan ke data tersimpan (sheet lain ikut segar lewat pemicu 10 menit)
    const lama = cacheGet('u828');
    if (!lama) return JSON.parse(segarkan());
    const data = JSON.parse(lama), L = layout(ss), baru = baca(sh, L[name] || { w: [], merges: [] });
    const i = data.sheets.findIndex(x => x.name === name);
    if (i >= 0) data.sheets[i] = baru; else data.sheets.push(baru);
    data.at = new Date().toISOString();
    cachePut('u828', JSON.stringify(data), TTL_DATA);
    return data;
  }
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
    fs = r.getFontSizes(), ha = r.getHorizontalAlignments(), fm = r.getFormulas(), raw = r.getValues();
  const gaya = [], idx = {};
  const st = v.map((row, i) => row.map((_, j) => {
    const k = [bg[i][j], fc[i][j], fw[i][j] === 'bold' ? 1 : 0, fs[i][j], ha[i][j]].join('|');
    if (!(k in idx)) { idx[k] = gaya.length; gaya.push(k.split('|')); }
    return idx[k];
  }));
  const w = (m.w || []).slice(0, nc); while (w.length < nc) w.push(100);
  const merges = (m.merges || []).filter(x => x[0] < nr && x[1] < nc);
  let spark = [], charts = [];
  try { spark = sparks(sh, fm, raw); } catch (e) {}
  try { charts = grafik(sh); } catch (e) {}
  return { name: sh.getName(), gid: sh.getSheetId(), w, h: [], v, st, gaya, merges, spark, charts };
}

// ---- Grafik bawaan sheet: posisi + rentang data (isi angkanya diambil dari sel oleh dashboard) ----
function grafik(sh) {
  return sh.getCharts().map(ch => {
    const ci = ch.getContainerInfo(), rg = ch.getRanges(), o = ch.getOptions();
    if (!rg.length) return null;
    const d = rg[0], ser = rg.slice(1).map(x => [x.getColumn() - 1, 0]);
    if (rg.length === 1 && d.getNumColumns() > 1) for (let k = 1; k < d.getNumColumns(); k++) ser.push([d.getColumn() - 1 + k, 0]);
    const get = k => { try { return o.get(k); } catch (e) { return null; } };
    return [ci.getAnchorRow() - 1, ci.getAnchorColumn() - 1, ci.getOffsetX(), ci.getOffsetY(), get('width') || 600, get('height') || 300,
      String(get('title') || ''), d.getColumn() - 1, d.getRow() - 1, d.getLastRow(), ser];
  }).filter(Boolean);
}

// ---- SPARKLINE: hitung panjang bar dari rumusnya (hanya baca, tidak menulis apa pun) ----
function sparks(sh, fm, raw) {
  const out = [], memo = {};
  const ss = sh.getParent();
  function ref(txt) {                       // 'Sheet'!$A$1:$B$2 -> array 2D angka
    let m = txt.match(/^(?:'((?:[^']|'')+)'|([A-Za-z0-9_]+))!(.+)$/), nama = null, a1 = txt;
    if (m) { nama = (m[1] || m[2]).replace(/''/g, "'"); a1 = m[3]; }
    a1 = a1.replace(/\$/g, '');
    if (!nama) {
      const mm = a1.match(/^([A-Z]+)(\d+)(?::([A-Z]+)(\d+))?$/); if (!mm) throw 'ref';
      const col = s => s.split('').reduce((n, ch) => n * 26 + ch.charCodeAt(0) - 64, 0) - 1;
      const r0 = +mm[2] - 1, c0 = col(mm[1]), r1 = mm[3] ? +mm[4] - 1 : r0, c1 = mm[3] ? col(mm[3]) : c0, res = [];
      for (let i = r0; i <= r1; i++) { const row = []; for (let j = c0; j <= c1; j++) row.push(raw[i] ? raw[i][j] : ''); res.push(row); }
      return res;
    }
    const k = nama + '!' + a1; if (!(k in memo)) memo[k] = ss.getSheetByName(nama).getRange(a1).getValues(); return memo[k];
  }
  function tokens(t) {
    const re = /\s*(?:("(?:[^"]|"")*")|((?:'(?:[^']|'')+'|[A-Za-z0-9_]+)![$A-Z]+[$0-9]+(?::[$A-Z]+[$0-9]+)?|\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?)|(\d+(?:\.\d+)?)|([A-Za-z_][A-Za-z0-9_.]*)\s*\(|(<=|>=|<>|[-+*\/^&=<>(){};\\]))/y;
    const out = []; let m; re.lastIndex = 0;
    while (re.lastIndex < t.length) { const i = re.lastIndex; m = re.exec(t); if (!m) { if (/^\s*$/.test(t.slice(i))) break; throw 'tok'; }
      if (m[1]) out.push(['s', m[1].slice(1, -1).replace(/""/g, '"')]); else if (m[2]) out.push(['r', m[2]]);
      else if (m[3]) out.push(['n', +m[3]]); else if (m[4]) out.push(['f', m[4].toUpperCase()]); else out.push(['o', m[5]]); }
    return out;
  }
  const flat = x => Array.isArray(x) ? x.reduce((a, b) => a.concat(flat(b)), []) : [x];
  const num = x => { x = Array.isArray(x) ? flat(x)[0] : x; return typeof x === 'number' ? x : (typeof x === 'boolean' ? +x : (x === '' || x == null ? 0 : (isNaN(+x) ? NaN : +x))); };
  const F = {
    N: a => { const x = Array.isArray(a[0]) ? flat(a[0])[0] : a[0]; return typeof x === 'number' ? x : 0; },
    MIN: a => Math.min.apply(null, flat(a).filter(x => typeof x === 'number')),
    MAX: a => Math.max.apply(null, flat(a).filter(x => typeof x === 'number')),
    SUM: a => flat(a).filter(x => typeof x === 'number').reduce((p, q) => p + q, 0),
    ABS: a => Math.abs(num(a[0])),
    IFERROR: a => (a[0] instanceof Error || !isFinite(num(a[0]))) ? a[1] : a[0],
    IF: a => (num(a[0]) ? a[1] : (a.length > 2 ? a[2] : false))
  };
  function parse(tk) {                      // recursive descent; returns value
    let i = 0;
    const peek = () => tk[i], eat = v => { if (!tk[i] || tk[i][1] !== v) throw 'exp ' + v; i++; };
    function prim() {
      const t = tk[i++]; if (!t) throw 'eof';
      if (t[0] === 'n' || t[0] === 's') return t[1];
      if (t[0] === 'r') return ref(t[1]);
      if (t[0] === 'f') { const f = F[t[1]]; if (!f) throw 'fn ' + t[1]; const args = [];
        if (!(peek() && peek()[1] === ')')) { args.push(cmp()); while (peek() && peek()[1] === ';') { i++; args.push(cmp()); } }
        eat(')'); return f(args); }
      if (t[1] === '(') { const v = cmp(); eat(')'); return v; }
      if (t[1] === '-') return -num(pow());
      if (t[1] === '+') return num(pow());
      if (t[1] === '{') { const rows = [[]]; if (!(peek() && peek()[1] === '}')) for (;;) { rows[rows.length - 1].push(cmp()); const o = tk[i++];
          if (!o) throw 'eof'; if (o[1] === '}') break; if (o[1] === ';') rows.push([]); else if (o[1] !== '\\') throw 'arr'; } else i++;
        return rows; }
      throw 'tok ' + t[1];
    }
    function pow() { let v = prim(); while (peek() && peek()[1] === '^') { i++; v = Math.pow(num(v), num(prim())); } return v; }
    function mul() { let v = pow(); while (peek() && /^[*\/]$/.test(peek()[1])) { const o = tk[i++][1], b = num(pow()); v = o === '*' ? num(v) * b : num(v) / b; } return v; }
    function add() { let v = mul(); while (peek() && /^[-+]$/.test(peek()[1])) { const o = tk[i++][1], b = num(mul()); v = o === '+' ? num(v) + b : num(v) - b; } return v; }
    function cmp() { let v = add(); while (peek() && /^(<=|>=|<>|=|<|>)$/.test(peek()[1])) { const o = tk[i++][1], b = add(), x = Array.isArray(v) ? flat(v)[0] : v, y = Array.isArray(b) ? flat(b)[0] : b;
        v = o === '=' ? x === y : o === '<>' ? x !== y : o === '<' ? num(x) < num(y) : o === '>' ? num(x) > num(y) : o === '<=' ? num(x) <= num(y) : num(x) >= num(y); } return v; }
    const v = cmp(); return v;
  }
  function argsOf(f) {                     // isi SPARKLINE( ... ) dipisah ';' tingkat atas
    const k = f.toUpperCase().indexOf('SPARKLINE('); if (k < 0) return null;
    let d = 0, q = false, cur = '', out = [];
    for (let j = k + 10; j < f.length; j++) { const ch = f[j];
      if (ch === '"') q = !q;
      if (!q && (ch === '(' || ch === '{')) d++;
      if (!q && (ch === ')' || ch === '}')) { if (d === 0) { out.push(cur); return out; } d--; }
      if (!q && d === 0 && ch === ';') { out.push(cur); cur = ''; continue; }
      cur += ch; }
    return null;
  }
  for (let r = 0; r < fm.length; r++) for (let c = 0; c < fm[r].length; c++) {
    const f = fm[r][c]; if (!f || f.toUpperCase().indexOf('SPARKLINE(') < 0) continue;
    try {
      const a = argsOf(f); if (!a) continue;
      const opt = {}; if (a[1]) { const o = parse(tokens(a[1])); (o || []).forEach(row => { if (row.length >= 2) opt[String(row[0]).toLowerCase()] = row[1]; }); }
      const typ = String(opt.charttype || 'line').toLowerCase(), data = parse(tokens(a[0]));
      if (typ === 'bar') {
        const xs = flat(data).map(num), mx = opt.max != null ? num(opt.max) : xs.reduce((p, q) => p + q, 0) || 1;
        out.push([r, c, 'bar', Math.max(0, Math.min(1, xs[0] / mx)), String(opt.color1 || '#EE6A1F'), String(opt.color2 || '')]);
      } else if (typ === 'line' && Array.isArray(data) && data.length === 2 && data[0].length === 2) {
        const x0 = num(opt.xmin != null ? opt.xmin : 0), x1 = num(opt.xmax), x = num(data[1][0]);
        if (raw[r][c] === '' && /^=\s*IF\(/i.test(f) && !(x > 0)) continue;
        if (isFinite(x1) && x1 > x0) out.push([r, c, 'line', Math.max(0, Math.min(1, (x - x0) / (x1 - x0))), String(opt.color || '#EE6A1F'), '']);
      }
    } catch (e) {}
  }
  return out;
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
