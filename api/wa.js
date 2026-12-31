// J.A.R.V.I.S · pengingat WhatsApp pribadi lewat Fonnte.
// Dipanggil jadwal Supabase (pg_cron) tiap slot. Pesan hanya terkirim bila jam WIB cocok dengan slotnya
// dan slot itu belum terkirim hari ini (tabel wa_log), jadi memanggil alamat ini di luar jadwal tidak mengirim apa-apa.
// Admin yang login bisa mengirim uji: /api/wa?test=<slot>.
// Token Fonnte dan nomor tujuan hanya ada di variabel Vercel FONNTE_TOKEN dan WA_TO.
const { currentUser, isAdmin, json } = require('../lib/auth');
const store = require('../lib/store');

const SLOT = { pagi: [7, 0], rekap: [10, 0], siang: [12, 0], balik: [13, 0], pulang: [17, 31], report: [18, 0], libur: [7, 0], tahunbaru: [0, 0] };
const ICS = 'https://calendar.google.com/calendar/ical/id.indonesian%23holiday%40group.v.calendar.google.com/public/basic.ics';
const TTD = '\n\n— J.A.R.V.I.S';

const wib = (d = new Date()) => new Date(d.getTime() + 7 * 3600e3);            // jam dinding WIB (dibaca dengan getUTC*)
const ymd = d => d.toISOString().slice(0, 10);
const pilih = (arr, d) => arr[Math.floor(d.getTime() / 864e5) % arr.length];  // ganti versi tiap hari
const rp = n => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const bil = n => Math.round(n).toLocaleString('id-ID');

// Hari peringatan nasional/internasional yang bukan tanggal merah: diselipkan di sapaan pagi (atau ucapan Minggu)
const MOMEN = {
  '01-25': '🩺 Hari Gizi Nasional: makan yang bergizi, Capt, jangan cuma kopi.',
  '02-09': '📰 Selamat Hari Pers Nasional.',
  '02-14': '💝 Happy Valentine\'s Day, Capt. Sempatkan kabar manis untuk orang tersayang.',
  '03-08': '🌷 Selamat Hari Perempuan Internasional, untuk semua rekan perempuan di tim dan area.',
  '04-21': '🌸 Selamat Hari Kartini! Terima kasih untuk para perempuan hebat di tim GODA.',
  '05-02': '📚 Selamat Hari Pendidikan Nasional. Belajar terus, Capt, tim juga ikut tumbuh.',
  '05-20': '🇮🇩 Selamat Hari Kebangkitan Nasional. Bangkit bareng, area makin kuat.',
  '06-05': '🌱 Hari Lingkungan Hidup Sedunia: kurangi kertas, rapikan toko, jaga bumi.',
  '07-23': '🧒 Selamat Hari Anak Nasional.',
  '10-01': '🦅 Selamat Hari Kesaktian Pancasila.',
  '10-02': '👕 Selamat Hari Batik Nasional! Pas buat pakai batik ke kantor, Capt.',
  '10-28': '✊ Selamat Hari Sumpah Pemuda. Satu tim, satu target.',
  '11-10': '🎖️ Selamat Hari Pahlawan. Pahlawan retail juga ada: tim lapangan yang tiap hari keliling toko.',
  '11-12': '💙 Selamat Hari Ayah Nasional. Jangan lupa kabari ayah, Capt.',
  '11-25': '🍎 Selamat Hari Guru Nasional. Terima kasih untuk para trainer dan pembimbing di tim.',
  '12-22': '💐 Selamat Hari Ibu, Capt. Sempatkan telepon ibu hari ini.',
  '12-31': '🎇 Hari terakhir tahun ini, Capt. Tutup tahun dengan rapi: report beres, tim diapresiasi.',
};
const momen = now => MOMEN[ymd(now).slice(5)] || '';
const plus = (t, now) => momen(now) ? t + '\n\n' + momen(now) : t;

let libCache = null, libAt = 0;
async function liburNasional() {                                              // { 'YYYY-MM-DD': 'Nama libur' }
  if (libCache && Date.now() - libAt < 6 * 3600e3) return libCache;
  const t = await (await fetch(ICS)).text(), out = {};
  for (const ev of t.split('BEGIN:VEVENT').slice(1)) {
    const g = k => ((ev.match(new RegExp('\\n' + k + '[^:]*:(.*)')) || [])[1] || '').trim();
    if (!/^Hari libur nasional/.test(g('DESCRIPTION'))) continue;
    const s = g('DTSTART'), e = g('DTEND') || s, nama = g('SUMMARY').replace(/\s*\(belum pasti\)/, '');
    const d0 = new Date(Date.UTC(+s.slice(0, 4), +s.slice(4, 6) - 1, +s.slice(6, 8)));
    const d1 = new Date(Date.UTC(+e.slice(0, 4), +e.slice(4, 6) - 1, +e.slice(6, 8)));
    for (let d = d0; d < d1 || +d === +d0; d = new Date(+d + 864e5)) out[ymd(d)] = out[ymd(d)] ? out[ymd(d)] + ' & ' + nama : nama;
  }
  libCache = out; libAt = Date.now();
  return out;
}

const UCAPAN = [
  [/Tahun Baru Imlek/i, '🧧 Gong Xi Fa Cai, Capt! Selamat Tahun Baru Imlek. Semoga rezeki dan kesehatan makin berlimpah tahun ini.'],
  [/Tahun Baru Hijriah|Satu Muharam/i, '🌙 Selamat Tahun Baru Hijriah, Capt. Semoga tahun yang baru membawa berkah dan semangat baru.'],
  [/Hari Tahun Baru/i, '🎆 Selamat Tahun Baru, Capt! Semoga semua target tahun ini tembus. Hari ini libur, isi ulang tenaga dulu ya.'],
  [/Idul Fitri|Lebaran/i, '🌙 Selamat Hari Raya Idul Fitri, Capt. Mohon maaf lahir dan batin. Nikmati waktu bersama keluarga.'],
  [/Idul Adha/i, '🐄 Selamat Hari Raya Idul Adha, Capt. Semoga berkah dan penuh kebersamaan bersama keluarga.'],
  [/Kemerdekaan/i, '🇮🇩 Dirgahayu Republik Indonesia, Capt! Merdeka! Hari ini libur, selamat menikmati.'],
  [/Natal/i, '🎄 Selamat Hari Natal, Capt. Semoga damai dan sukacita menyertai Capt dan keluarga.'],
  [/Nyepi/i, '🕯️ Selamat Hari Raya Nyepi, Capt. Hari yang hening untuk istirahat dan menenangkan pikiran.'],
  [/Waisak/i, '🪷 Selamat Hari Raya Waisak, Capt. Semoga damai dan bahagia selalu.'],
  [/Paskah|Wafat|Good Friday/i, '✝️ Selamat memperingati hari raya Paskah, Capt. Semoga liburnya membawa damai.'],
  [/Isra/i, '🌙 Selamat memperingati Isra Mikraj, Capt. Semoga liburnya penuh makna.'],
  [/Maulid/i, '🌙 Selamat memperingati Maulid Nabi, Capt. Semoga liburnya penuh berkah.'],
  [/Kenaikan/i, '☁️ Selamat memperingati Kenaikan, Capt. Selamat menikmati hari libur.'],
  [/Pancasila/i, '🦅 Selamat Hari Lahir Pancasila, Capt. Selamat menikmati hari libur.'],
  [/Buruh|Pekerja/i, '🛠️ Selamat Hari Buruh, Capt! Hari ini untuk para pekerja keras seperti Capt. Selamat istirahat.']
];
function pesanLibur(nama) {
  if (!nama) return plus(pilih(['🌿 Selamat hari Minggu, Capt! Hari ini libur, tidak ada pengingat kerja. Isi ulang tenaga, kumpul keluarga, nikmati harinya. Senin kita gas lagi.',
    '☕ Minggu santai, Capt. Laptop boleh istirahat, Capt juga. Sampai jumpa Senin pagi.',
    '🌤️ Happy Sunday, Capt! Tidak ada absen, tidak ada sidak hari ini. Selamat menikmati libur.'], wib()), wib());
  const u = UCAPAN.find(([re]) => re.test(nama));
  return (u ? u[1] : `🎉 Selamat libur ${nama}, Capt! Hari ini tanggal merah, tidak ada pengingat kerja. Selamat beristirahat.`) +
    (/Cuti Bersama/i.test(nama) ? '\n\n(Hari ini cuti bersama: ' + nama + '.)' : '');
}

async function blok(name) {
  const [row] = await store.sb(`dash_block?select=data,updated_at&name=eq.${name}`);
  return row || null;
}
async function rekap(now) {
  const kemarin = ymd(new Date(now - 864e5)), hariIni = ymd(now), segar = d => d === hariIni || d === kemarin;
  const [live, prod, calc] = await Promise.all([blok('LIVE'), blok('PROD'), blok('U828C')]).catch(() => [null, null, null]);
  const L = live && live.data, P = prod && prod.data;
  let t = 'Capt, rekap singkat 📋\n\n🌐 *Earth-616* (data harian)';
  if (L && segar(L.date) && L.sidak) {
    const s = L.sidak;
    t += `\n• Sidak belum selesai: ${bil(s.tot - s.done)} dari ${bil(s.tot)} toko` + (s.telat ? ` (telat ${bil(s.telat)})` : '');
    if (L.task) t += `\n• Task alert: ${bil(L.task.alert)} · to-do ${bil(L.task.todo)}`;
  } else t += '\n• Sidak: belum diperbarui';
  if (P && segar(P.date)) t += `\n• Produksi ${P.from}–${P.to} bulan ini: komisi ${rp(P.valid || 0)} · Sell Out ${bil(P.out || 0)} · Stok ${bil(P.stok || 0)}`;
  else t += '\n• Produksi: belum diperbarui';
  t += '\n\n🌐 *Earth-828* (project & budget)';
  const C = calc && calc.data;
  if (C && C.rows && Date.now() - Date.parse(calc.updated_at) < 3 * 864e5) {
    const k = C.kolom, ix = n => k.indexOf(n), th = now.getUTCFullYear();
    let rows = C.rows.filter(r => r[ix('tahun')] === th);
    if (!rows.length) rows = C.rows.filter(r => r[ix('tahun')] === th - 1);
    const P2 = rows.filter(r => r[ix('jenis')] === 'Project'), B2 = rows.filter(r => r[ix('jenis')] === 'Biaya');
    const sum = (a, f) => a.reduce((x, r) => x + (+r[ix(f)] || 0), 0), st = s => sum(P2.filter(r => r[ix('status')] === s), 'n');
    const bb = sum(P2, 'bobot'), pct = bb ? Math.round(sum(P2, 'bxp') / bb * 100) : 0;
    if (P2.length) t += `\n• Project stuck: ${bil(st('Stuck'))} · open belum mulai: ${bil(st('Open'))}\n• Progress: ${pct}% selesai · sisa budget ${rp(sum(P2, 'budget') - sum(B2, 'nilai'))}`;
    else t += '\n• Belum ada data project';
  } else t += '\n• Belum diperbarui (buka EARTH-828 sekali untuk memuat ulang)';
  return t + '\n\nJangan lupa cek *approval OA di DingTalk & WeChat* yang menumpuk. Satu-satu, Capt, pasti beres.';
}

async function pesan(slot, now) {
  switch (slot) {
    case 'pagi': {
      const d = now.getUTCDay();
      const t = d === 6 ? pilih(['Selamat pagi, Capt ☀️ Sabtu sudah datang, weekend tinggal sebentar lagi. Tetap *absen IN* dulu ya, selesaikan yang penting lalu nikmati akhir pekan.',
        'Happy Saturday, Capt 😎 Hari terakhir sebelum libur. Jangan lupa *absen IN*, rapikan report minggu ini, besok santai.'], now)
        : d === 5 ? pilih(['Jumat berkah, Capt 🤲 Selamat pagi. Jangan lupa *absen IN*, dan sempatkan Jumatan nanti siang.',
          'Selamat pagi, Capt 🌤️ Sudah Jumat, satu hari lagi menuju weekend. *Absen IN* dulu, gas sampai sore.'], now)
        : d === 1 ? pilih(['Selamat pagi, Capt ☀️ Senin, awal minggu baru. *Absen IN* dulu, lalu susun prioritas minggu ini.',
          'Semangat Senin, Capt 💪 Minggu baru, target baru. Jangan lupa *absen IN* begitu sampai.'], now)
        : pilih(['Selamat pagi, Capt ☀️ Waktunya siap-siap berangkat. Jangan lupa *absen IN* begitu sampai, ya. Semoga harinya lancar, area aman, angka naik.',
      'Pagi, Capt! 🌅 Bangun, ngopi, berangkat. Sampai kantor langsung *absen IN* dulu sebelum yang lain.',
      'Selamat pagi, Capt 💪 Hari baru, target baru. Ingat *absen IN* ya, jangan sampai kelewat.'], now);
      return plus(t, now);
    }
    case 'rekap': return rekap(now);
    case 'tahunbaru': return `🎆 Selamat Tahun Baru ${now.getUTCFullYear()}, Capt! 🎉\n\nTerima kasih untuk kerja keras sepanjang ${now.getUTCFullYear() - 1}: sidak, toko, tim, semua jalan karena Capt. Semoga tahun ini target tembus, area makin kuat, dan Capt sehat selalu bersama keluarga.\n\nSekarang istirahat dulu, besok pagi saya sapa lagi. 🥂`;
    case 'siang': return pilih(['Jam 12.00, Capt ☕ Saatnya istirahat dan coffee time. Lepas layar sebentar, makan yang benar. Dunia retail bisa menunggu 60 menit.',
      'Coffee time, Capt ☕ Istirahat dulu, isi perut dan isi tenaga.',
      'Jam istirahat, Capt 🍱 Makan siang dulu, urusan area lanjut nanti.'], now);
    case 'balik': return pilih(['Jam 13.00, Capt. Istirahat selesai, saatnya lanjut babak kedua 💪 Cek lagi to-do siang ini.',
      'Back to work, Capt 🚀 Babak kedua dimulai. Apa prioritas sore ini?'], now);
    case 'pulang': return pilih(['Jam 17.31, Capt 🏁 Jangan lupa *absen OUT* sebelum pulang. Ingat, lupa absen = *denda Rp 50.000*. Sayang uang kopinya. Hati-hati di jalan.',
      '🏁 Waktunya pulang, Capt. *Absen OUT* dulu ya, denda Rp 50.000 kalau lupa. Hati-hati di jalan.'], now);
    case 'report': return pilih(['⏰ Alarm 18.00, Capt. Ada tanggungan *report* yang belum dikirim hari ini? Kalau sudah aman semua, selamat istirahat.',
      '⏰ 18.00, Capt. Cek sekali lagi: report hari ini sudah terkirim semua? Kalau sudah, waktunya istirahat.'], now);
    default: return null;
  }
}

async function kirim(text) {
  const token = process.env.FONNTE_TOKEN, to = process.env.WA_TO;
  if (!token || !to) throw Error('FONNTE_TOKEN atau WA_TO belum diisi di Vercel');
  const body = new URLSearchParams({ target: to, message: text + TTD, countryCode: '62' });
  const r = await fetch('https://api.fonnte.com/send', { method: 'POST', headers: { Authorization: token }, body });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.status === false) throw Error('Fonnte: ' + (j.reason || j.detail || r.status));
  return j;
}

module.exports = async (req, res) => {
  const q = new URL(req.url, 'http://x').searchParams, now = wib(), hari = ymd(now);
  try {
    const lib = await liburNasional().catch(() => ({})), libur = lib[hari], minggu = now.getUTCDay() === 0;
    // uji coba oleh admin: kirim langsung tanpa cek jam
    if (q.get('test')) {
      const user = await currentUser(req);
      if (!user || !isAdmin(user)) return json(res, 403, { error: 'Khusus admin' });
      const slot = q.get('test');
      const text = slot === 'libur' ? pesanLibur(q.get('nama') || libur) : await pesan(slot, now);
      if (!text) return json(res, 400, { error: 'slot tidak dikenal' });
      await kirim('[UJI] ' + text);
      return json(res, 200, { ok: true, slot });
    }
    const slot = q.get('slot');
    if (!SLOT[slot]) return json(res, 400, { error: 'slot tidak dikenal' });
    const libHari = minggu || !!libur;
    if (slot === 'tahunbaru' && hari.slice(5) !== '01-01') return json(res, 200, { ok: true, skip: 'bukan harinya' });
    if (slot !== 'tahunbaru' && (slot === 'libur' ? !libHari : libHari)) return json(res, 200, { ok: true, skip: 'bukan harinya' });
    const [h, m] = SLOT[slot], menit = now.getUTCHours() * 60 + now.getUTCMinutes() - (h * 60 + m);
    if (menit < -2 || menit > 20) return json(res, 200, { ok: true, skip: 'bukan jamnya' });
    // tandai dulu supaya tidak terkirim dua kali
    const ins = await store.sb('wa_log?on_conflict=day,slot', { method: 'POST', body: [{ day: hari, slot }], prefer: 'resolution=ignore-duplicates,return=representation' });
    if (!ins || !ins.length) return json(res, 200, { ok: true, skip: 'sudah terkirim' });
    const text = slot === 'libur' ? pesanLibur(libur) : await pesan(slot, now);
    try { await kirim(text); }
    catch (e) { await store.sb(`wa_log?day=eq.${hari}&slot=eq.${slot}`, { method: 'DELETE' }).catch(() => {}); throw e; }   // boleh dicoba lagi
    return json(res, 200, { ok: true, slot });
  } catch (e) {
    console.error('wa', e.message);
    return json(res, 500, { error: e.message });
  }
};
module.exports.kirim = kirim;
module.exports.pesan = pesan;
