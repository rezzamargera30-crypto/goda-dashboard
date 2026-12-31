// J.A.R.V.I.S · balasan WA dua arah (gratis, tanpa AI) lewat webhook Fonnte.
// Fonnte memanggil alamat ini untuk setiap pesan masuk ke nomor device JARVIS.
// Hanya pesan dari nomor Capt (WA_TO) yang diawali kata "jarvis" yang dijawab,
// dan jawaban selalu dikirim ke WA_TO, jadi data tidak pernah keluar ke nomor lain.
const { getBlocks } = require('../lib/live');
const { kirim, pesan } = require('./wa');
const store = require('../lib/store');
// catatan diagnosa sementara: tanpa isi nomor lengkap, hanya 4 digit akhir
const catat = info => store.sb('wa_in_log', { method: 'POST', body: [{ info }] }).catch(() => {});

const bil = n => Math.round(+n || 0).toLocaleString('id-ID');
const rp = n => 'Rp ' + bil(n);
const d1 = v => (Math.round(v * 10) / 10).toLocaleString('id-ID');
const tc = s => String(s || '').toLowerCase().replace(/(^|[\s.'])\S/g, m => m.toUpperCase());
const norm = s => String(s || '').toUpperCase().replace(/[^A-Z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
const digits = s => { let d = String(s || '').replace(/\D/g, ''); if (d.startsWith('0')) d = '62' + d.slice(1); return d; };
const WAKE = /^\s*j\s*a?\s*r\s*[iy]?\s*v\s*[iy]?\s*s\b[\s,.:!-]*/i;   // jarvis, jarivis, jarvs, jarvys ...

const MENU = `Siap, Capt 🫡 Ketik *jarvis* lalu salah satu:

• *rekap* · ringkasan hari ini
• *sidak* · progres sidak & approval
• *toko* · aktif, stuck, pasif, tutup
• *rm* · semua RM · *rm aman* · detail satu RM
• *am prendi* · detail satu AM
• *stuck* · toko stok ada tapi belum laku (bisa *stuck kadek*)
• *task* · task GOKS tim Terminal
• *komisi* · komisi valid, pending, invalid

Contoh: _jarvis rm kadek_`;

const st = r => !r[9] ? 't' : r[6] > 0 ? 'a' : r[7] > 0 ? 's' : 'p';
function agg(rows) {
  const o = { n: rows.length, si: 0, so: 0, a: 0, s: 0, p: 0, t: 0 };
  for (const r of rows) { o.si += +r[5] || 0; o.so += +r[6] || 0; o[st(r)]++; }
  o.buka = o.n - o.t; o.prod = o.buka ? o.so / o.buka : 0;
  return o;
}
const line = o => `${bil(o.n)} toko · SI ${bil(o.si)} · SO ${bil(o.so)} · ${d1(o.prod)}/toko\n   ✅ ${o.a} aktif · 🟡 ${o.s} stuck · ⚪ ${o.p} pasif · 🔴 ${o.t} tutup`;

function cari(list, q) {
  const Q = norm(q); if (!Q) return null;
  return list.find(n => norm(n) === Q) || list.find(n => norm(n).startsWith(Q)) || list.find(n => norm(n).split(' ').includes(Q)) || list.find(n => norm(n).includes(Q));
}

async function jawab(cmd) {
  const B = await getBlocks();
  const L = B.LIVE || {}, sd = L.sidak || {}, tk = L.task || {}, P = B.PROD || {};
  const S = (B.RMP && B.RMP.stores) || [];
  const BLN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const tg = x => { const [, m, d] = String(x || '').split('-'); return m ? [+d, BLN[+m - 1]] : null; };
  const a0 = B.RMP && tg(B.RMP.from), a1 = B.RMP && tg(B.RMP.to || B.RMP.date);
  const per = a0 && a1 ? `(${a0[0]}${a0[1] === a1[1] ? '' : ' ' + a0[1]}–${a1[0]} ${a1[1]})` : '';
  const [kata, ...rest] = cmd.trim().split(/\s+/), arg = rest.join(' '), k = (kata || '').toLowerCase();
  const rms = [...new Set(S.map(r => r[2]).filter(x => x && x !== '-'))];
  const ams = [...new Set(S.map(r => r[3]).filter(x => x && x !== '-'))];

  if (!k || /^(bitte|menu|help|halo|hai|hi|tolong|please|bantuan)$/.test(k)) return MENU;

  if (k === 'rekap') return await pesan('rekap', new Date(Date.now() + 7 * 3600e3));

  if (k === 'sidak') {
    if (!sd.tot) return 'Data sidak belum ada, Capt. Tunggu update laptop berikutnya.';
    const top = (sd.aksiAM || []).slice(0, 7).map(r => `   • ${tc(r[0])}: ${r[1]}`).join('\n');
    return `📍 *Sidak* (${L.date || ''})\nSelesai ${bil(sd.done)}/${bil(sd.tot)} (${Math.round(sd.done / sd.tot * 100)}%) · sisa ${bil(sd.tot - sd.done)}` +
      (sd.telat ? ` · telat ${bil(sd.telat)}` : '') +
      (sd.aksi != null ? `\nMenunggu approve: *${bil(sd.aksi)}* hasil sidak` : '') + (top ? `\n${top}` : '');
  }

  if (k === 'toko' || k === 'store') {
    if (!S.length) return 'Data toko belum ada, Capt.';
    return `🏪 *Toko* ${per}\n${line(agg(S))}`;
  }

  if (k === 'rm') {
    if (!S.length) return 'Data RM belum ada, Capt.';
    if (!arg) {
      const rows = rms.map(n => [n, agg(S.filter(r => r[2] === n))]).sort((a, b) => b[1].so - a[1].so);
      return `👔 *RM* ${per}\n` + rows.map(([n, o]) => `\n*${tc(n)}*\n   ${line(o)}`).join('\n');
    }
    const n = cari(rms, arg);
    if (!n) return `RM "${arg}" tidak ketemu, Capt. Pilihan: ${rms.map(tc).join(', ')}.`;
    const mine = S.filter(r => r[2] === n);
    const perAM = [...new Set(mine.map(r => r[3]).filter(x => x && x !== '-'))].map(a => [a, agg(mine.filter(r => r[3] === a))]).sort((a, b) => b[1].so - a[1].so);
    const perArea = [...new Set(mine.map(r => r[4]))].map(a => [a, agg(mine.filter(r => r[4] === a))]).sort((a, b) => b[1].n - a[1].n);
    return `👔 *RM ${tc(n)}* ${per}\n${line(agg(mine))}\n\n*Per AM*` + perAM.map(([a, o]) => `\n• ${tc(a)}: ${o.n} toko · SO ${bil(o.so)} · ${d1(o.prod)}/toko · stuck ${o.s}`).join('') +
      `\n\n*Per area*` + perArea.map(([a, o]) => `\n• ${a}: ${o.n} toko · SO ${bil(o.so)} · stuck ${o.s}`).join('');
  }

  if (k === 'am') {
    if (!arg) return 'Sebut nama AM-nya, Capt. Contoh: _jarvis am prendi_';
    const n = cari(ams, arg);
    if (!n) return `AM "${arg}" tidak ketemu, Capt.`;
    const mine = S.filter(r => r[3] === n), o = agg(mine);
    const stuck = mine.filter(r => st(r) === 's').sort((a, b) => b[7] - a[7]).slice(0, 10).map(r => `   • ${tc(r[1])} (stok ${bil(r[7])})`).join('\n');
    return `🧑‍💼 *AM ${tc(n)}* · RM ${tc(mine[0][2])} ${per}\n${line(o)}` + (stuck ? `\n\n*Toko stuck teratas*\n${stuck}` : '');
  }

  if (k === 'stuck') {
    let rows = S.filter(r => st(r) === 's'), ket = 'semua RM';
    if (arg) {
      const n = cari(rms, arg) || cari(ams, arg);
      if (!n) return `"${arg}" tidak ketemu sebagai RM atau AM, Capt.`;
      rows = rows.filter(r => r[2] === n || r[3] === n); ket = tc(n);
    }
    const top = rows.sort((a, b) => b[7] - a[7]).slice(0, 15).map(r => `• ${tc(r[1])} · ${tc(r[3]).split(' ')[0]} · stok ${bil(r[7])}`).join('\n');
    return `🟡 *${rows.length} toko stuck* (${ket}) ${per}\nStok ada tapi belum ada sell out.\n\n${top || '-'}` + (rows.length > 15 ? `\n…dan ${rows.length - 15} lainnya` : '');
  }

  if (k === 'task' || k === 'tugas') {
    if (tk.alert == null) return 'Data task GOKS belum ada, Capt.';
    const nick = n => ({ 'Rezza Margera': 'Capt', 'Just Raka': 'Raka', 'Mufid H': 'Mufid' })[n] || String(n).split(' ')[0];
    const open = (tk.open || []).slice(0, 10).map(r => `• ${r[0]} · ${nick(r[1])} · ${r[2]}${r[4] ? ' ⚠️' : ''}`).join('\n');
    return `🗂️ *Task GOKS*\n🔴 Alert ${bil(tk.alert)} · To do ${bil(tk.todo)} · Berjalan ${bil(tk.jalan)} · Review ${bil(tk.review)}` + (open ? `\n\n*Belum selesai*\n${open}` : '');
  }

  if (k === 'komisi') {
    if (P.valid == null) return 'Data komisi belum ada, Capt.';
    return `💰 *Komisi* ${P.from || ''}–${P.to || ''} bulan ini\nValid ${rp(P.valid)} · dibayar ${rp(P.paid)}\nPending ${bil(P.pending)} · invalid ${bil(P.invalid)}`;
  }

  return `Maaf Capt, perintah "${kata}" belum saya kenal.\n\n` + MENU;
}

module.exports = async (req, res) => {
  const ok = () => { res.statusCode = 200; res.setHeader('Content-Type', 'application/json'); res.end('{"ok":true}'); };
  const info = { m: req.method, ct: req.headers['content-type'] || '' };
  try {
    if (req.method !== 'POST') { await catat(info); return ok(); }   // Fonnte kadang cek alamat dengan GET
    let b = req.body;
    if (typeof b === 'string') { try { b = JSON.parse(b); } catch { b = Object.fromEntries(new URLSearchParams(b)); } }
    if (Buffer.isBuffer(b)) { const t = b.toString(); try { b = JSON.parse(t); } catch { b = Object.fromEntries(new URLSearchParams(t)); } }
    b = b || {};
    const msg = String(b.message || b.text || '');
    const to = String(process.env.WA_TO || '').split(/[,;\s]+/).map(digits).filter(Boolean);
    Object.assign(info, { keys: Object.keys(b).slice(0, 20), s4: digits(b.sender).slice(-4), to4: to.map(x => x.slice(-4)), head: msg.slice(0, 24) });
    info.okSender = to.includes(digits(b.sender)); info.okWake = WAKE.test(msg);
    if (!info.okSender || !info.okWake) { await catat(info); return ok(); }
    const text = await jawab(msg.replace(WAKE, ''));
    await kirim(text);
    info.sent = true; await catat(info);
    return ok();
  } catch (e) {
    info.err = e.message; await catat(info);
    console.error('wa-in', e.message);
    return ok();                                               // jangan sampai Fonnte mengulang terus
  }
};
module.exports.jawab = jawab;
