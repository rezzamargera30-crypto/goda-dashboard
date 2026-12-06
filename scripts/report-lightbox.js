// Daily lightbox installation report as an HD PNG, in the layout of the
// "Dashboard Pemasangan" sheet (Data Lightbox spreadsheet).
//
//   node scripts/report-lightbox.js <rows.json> <out.png> [YYYY-MM-DD]
//
// rows.json: the sheet's values from 'Dashboard Pemasangan'!A1:J40 as returned by
// the Sheets API ({"values":[...]}) or a plain array of rows. Only AM rows are used;
// totals are recomputed and checked against the sheet's TOTAL row.
// Prints a JSON summary (totals, top/bottom AMs) to stdout for the WA notes.
const fs = require('fs');
const { chromium } = require('playwright');

const [, , inFile, outFile, dateArg] = process.argv;
if (!inFile || !outFile) { console.error('usage: node scripts/report-lightbox.js rows.json out.png [YYYY-MM-DD]'); process.exit(1); }

const raw = JSON.parse(fs.readFileSync(inFile, 'utf8'));
const values = Array.isArray(raw) ? raw : raw.values;
const num = v => Number(String(v ?? '').replace(/[^\d-]/g, '')) || 0;
const rows = values.filter(r => /^\d+$/.test(String(r[0] || '').trim()) && r[1])
  .map(r => ({ n: String(r[1]).trim(), tot: num(r[2]), kirim: num(r[3]), terima: num(r[4]), pasang: num(r[5]) }))
  .map(r => ({ ...r, belum: r.tot - r.pasang, pct: r.tot ? r.pasang / r.tot : 0 }))
  .sort((a, b) => b.pct - a.pct || a.n.localeCompare(b.n));
if (!rows.length) { console.error('no AM rows found'); process.exit(1); }

const T = rows.reduce((t, r) => ({ tot: t.tot + r.tot, kirim: t.kirim + r.kirim, terima: t.terima + r.terima, pasang: t.pasang + r.pasang }), { tot: 0, kirim: 0, terima: 0, pasang: 0 });
T.belum = T.tot - T.pasang; T.pct = T.tot ? T.pasang / T.tot : 0;
const sheetTotal = values.find(r => String(r[0] || '').trim().toUpperCase() === 'TOTAL');
const mismatch = sheetTotal && (num(sheetTotal[2]) !== T.tot || num(sheetTotal[5]) !== T.pasang);

// date in WIB
const d = dateArg ? new Date(dateArg + 'T12:00:00+07:00') : new Date(Date.now() + 7 * 3600e3);
const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
const dd = dateArg ? d.getDate() : d.getUTCDate(), mm = dateArg ? d.getMonth() : d.getUTCMonth(), yy = dateArg ? d.getFullYear() : d.getUTCFullYear();
const dateLong = `${dd} ${BLN[mm]} ${yy}`;

const pctID = v => (v * 100).toFixed(2).replace('.', ',') + '%';
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
// Excel-style 3-colour scale: red -> yellow -> green
const scale = t => { t = Math.max(0, Math.min(1, t)); const c1 = [248, 105, 107], c2 = [255, 235, 132], c3 = [99, 190, 123];
  const [a, b, u] = t < .5 ? [c1, c2, t * 2] : [c2, c3, (t - .5) * 2]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * u)).join(',')})`; };
// like Excel conditional formatting: scaled between the lowest and highest value
const pmin = Math.min(...rows.map(r => r.pct)), pmax = Math.max(...rows.map(r => r.pct));
const rel = v => pmax > pmin ? (v - pmin) / (pmax - pmin) : 1;
const ink = t => t < .2 ? '#9c0006' : t < .6 ? '#7a4a00' : '#7a4a00';

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
*{box-sizing:border-box;margin:0}
body{background:#fff;font-family:"Open Sans","Segoe UI",Arial,sans-serif;color:#1f2a44;width:1300px}
.h{background:#1f3557;color:#fff;text-align:center;font-weight:800;font-size:30px;letter-spacing:.2px;padding:8px 0 9px}
.s{background:#fdeee0;text-align:center;font-weight:800;font-size:15.5px;padding:6px 0;border-bottom:2px solid #f08a24;letter-spacing:.2px}
.s i{font-style:normal;margin:0 22px}
table{width:100%;border-collapse:collapse;font-size:14.5px}
th{background:#f08a24;color:#fff;font-weight:800;padding:6px 6px;border-right:1px solid #f6b26b}
td{padding:5px 8px;border-right:1px solid #e3e6ec;border-bottom:1px solid #e3e6ec;text-align:center;font-variant-numeric:tabular-nums}
td.nm{text-align:left;font-weight:600;padding-left:8px}
tr:nth-child(even) td{background:#f3f6fb}
td.p{font-weight:800}
tr.t td{background:#f7a128!important;font-weight:800;color:#1f2a44;border-color:#f7a128;padding:7px 8px}
</style></head><body>
<div class="h">DASHBOARD PEMASANGAN LIGHTBOX (${esc(dateLong)})</div>
<div class="s">TOTAL: ${T.tot} STORE<i>|</i>SUDAH PASANG: ${T.pasang}<i>|</i>BELUM PASANG: ${T.belum}<i>|</i>CAPAIAN: ${pctID(T.pct)}</div>
<table><colgroup><col style="width:46px"><col style="width:270px"><col><col><col><col><col><col style="width:200px"></colgroup>
<tr><th>No.</th><th>Nama AM</th><th>Jumlah Goda Store</th><th>Dikirim</th><th>Diterima</th><th>Sudah Pasang</th><th>Belum Pasang</th><th>Persentase</th></tr>
${rows.map((r, i) => `<tr><td>${i + 1}</td><td class="nm">${esc(r.n)}</td><td>${r.tot}</td><td>${r.kirim}</td><td>${r.terima}</td><td>${r.pasang}</td><td>${r.belum}</td><td class="p" style="background:${scale(rel(r.pct))};color:${ink(r.pct)}">${pctID(r.pct)}</td></tr>`).join('')}
<tr class="t"><td colspan="2">TOTAL</td><td>${T.tot}</td><td>${T.kirim}</td><td>${T.terima}</td><td>${T.pasang}</td><td>${T.belum}</td><td>${pctID(T.pct)}</td></tr>
</table></body></html>`;

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1300, height: 600 }, deviceScaleFactor: 2 });
  await p.setContent(html, { waitUntil: 'load' });
  await p.screenshot({ path: outFile, fullPage: true });
  await b.close();
  const top = rows.slice(0, 3), zero = rows.filter(r => r.pasang === 0), low = rows.filter(r => r.pasang > 0).slice(-3).reverse();
  const backlog = [...rows].sort((a, b) => b.belum - a.belum).slice(0, 3);
  console.log(JSON.stringify({ date: dateLong, total: T, pctText: pctID(T.pct), mismatch: !!mismatch, top, zero, low, backlog,
    inTransit: rows.filter(r => r.kirim > 0).map(r => ({ n: r.n, kirim: r.kirim })) }, null, 1));
})();
