// Deck Bersama: divisions, who may edit what, and the data snapshot a request carries.
// Requests are queued in Supabase and processed by the Claude worker (scheduled task);
// the worker only sees the data attached here, already filtered for the requester.
const fs = require('fs');
const path = require('path');
const { ROOT } = require('./auth');

const DIVS = {
  'retail-specialist': { name: 'Retail Specialist', agent: 'F.R.I.D.A.Y', role: 'rs', color: 'ff6fae' },
  'trainer-area': { name: 'Trainer Area', agent: 'E.D.I.T.H', role: 'trainer', color: '4dffa6' },
  'admin-retail': { name: 'Admin Retail', agent: 'V.E.R.O.N.I.C.A', role: 'admin', color: 'b48cff' },
  'design-3d': { name: 'Design 3D', agent: 'D.U.M.-E', role: 'design', color: 'ffa040' }
};
const QUOTA = 25; // requests per person per day (WIB); Capt unlimited
const isCapt = u => u && u.role === 'superadmin';
const divOf = u => Object.keys(DIVS).find(d => DIVS[d].role === (u && u.role)) || null;
const canEdit = (u, div) => isCapt(u) || divOf(u) === div;
const canView = u => isCapt(u) || !!divOf(u);

// --- data snapshot from the dashboard's daily data blocks ------------------------------
const norm = s => String(s).toUpperCase().replace(/\s+/g, ' ').trim();
function blocks() {
  const src = fs.readFileSync(path.join(ROOT, 'app', 'dashboard.html'), 'utf8');
  const get = name => {
    const m = src.match(new RegExp('^const ' + name + '=(.*?);$', 'm'));
    return m ? Function('"use strict";return (' + m[1] + ')')() : null;
  };
  return { LIVE: get('LIVE'), AM: get('AM'), SIDAK_AM: get('SIDAK_AM'), PROD: get('PROD'), RM: get('RM') };
}
const LEGEND = {
  LIVE: 'Ringkasan harian. sidak: done/tot titik sidak Desember, kat=[Goda Store, Papan Nama, Goda Area, Service Center] sudah disidak, wil=[Jawa, Luar Jawa], aksi=hasil sidak menunggu approval. task: status tugas GOKS, alert=lewat tenggat.',
  AM: 'Lightbox per Area Manager: [nama AM, total toko, dalam pengiriman, material diterima, terpasang].',
  SIDAK_AM: 'Sidak per AM: [nama AM, target titik, sudah disidak per kategori [Goda Store, Papan Nama, Goda Area, Service Center], menunggu aksi per kategori].',
  PROD: 'GODA-PRODUCTION periode from–to bulan berjalan: komisi valid/paid/pending/invalid (Rp & jumlah), in=sell in unit, out=sell out unit, stok=unit di store, store=store aktif, stores=top store, areas=[area, store, sell out, komisi], units=top unit, gps*=validasi GPS scan.',
  RM: 'Regional Manager dari App Branding: rm=[nama RM, jumlah toko, {kode wilayah GDxx: jumlah toko}, [[nama AM, jumlah toko]]]; wil=kode wilayah GDxx → provinsi (cocokkan dengan PROD.areas untuk sell out/komisi per RM).'
};
function snapshot(user) {
  const b = blocks();
  const role = user.role;
  if (role === 'trainer' || role === 'design') {
    const allow = new Set((user.ams || []).map(norm));
    const P = b.PROD || {};
    return {
      catatan: 'Akun ini hanya boleh melihat AM di areanya sendiri, ditambah angka nasional ringkas.',
      LIVE: b.LIVE && { date: b.LIVE.date, sidak: { done: b.LIVE.sidak.done, tot: b.LIVE.sidak.tot }, task: b.LIVE.task },
      AM: (b.AM || []).filter(a => allow.has(norm(a[0]))),
      SIDAK_AM: (b.SIDAK_AM || []).filter(a => allow.has(norm(a[0]))),
      RM: b.RM && { date: b.RM.date, wil: b.RM.wil, rm: (b.RM.rm || []).map(r => [r[0], r[1], r[2], r[3].filter(a => allow.has(norm(a[0])))]).filter(r => r[3].length) },
      PROD_NASIONAL: { date: P.date, from: P.from, to: P.to, valid: P.valid, out: P.out, in: P.in, stok: P.stok, store: P.store },
      LEGEND
    };
  }
  return { ...b, LEGEND };
}

module.exports = { DIVS, QUOTA, isCapt, divOf, canEdit, canView, snapshot };
