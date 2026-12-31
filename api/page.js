// Serves the dashboard only to a logged-in user.
// Admins (superadmin, admin) get the full dashboard; everyone else gets the team view
// built from the same data, filtered to the AMs listed on their account.
const fs = require('fs');
const path = require('path');
const { ROOT, currentUser, isAdmin, loadUsers } = require('../lib/auth');
const { AGENTS, BY_ROLE, agentFor, theme } = require('../lib/agents');
const { canView } = require('../lib/deck');
const { getBlocks, inject } = require('../lib/live');

const read = f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8');
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).toUpperCase().replace(/\s+/g, ' ').trim();

function send(res, html) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  res.end(html);
}

// "i'm <agent>" block: name, description and management components
const agentBlock = (a, sectionIds) => `<div class="iam">i'm <b>${esc(a.name)}</b></div><p class="adesc">${esc(a.desc)}</p>` +
  `<div class="acomp"><span class="k">Komponen</span>` + a.comps.map(([t, h]) =>
    h && sectionIds.includes(h.slice(1)) ? `<a href="${h}">${esc(t)}</a>` : `<span title="Modul sedang disiapkan">${esc(t)}</span>`).join('') + `</div>`;

// J.A.R.V.I.S only: the network of sub-agents and who each one serves
function agentNet() {
  const users = loadUsers();
  const cards = Object.entries(AGENTS).filter(([id]) => id !== 'jarvis').map(([id, a]) => {
    const who = users.filter(x => BY_ROLE[x.role] === id).map(x => x.greet || x.name).join(', ');
    return `<div class="ag" style="--c:#${a.color}"><h3>${esc(a.name)}</h3><div class="r"><i></i>Online · ${esc(a.role)}</div>` +
      `<p>${esc(a.desc)}</p><ul>${a.comps.map(c => `<li>${esc(c[0])}</li>`).join('')}</ul>` +
      (who ? `<span class="who">Melayani: ${esc(who)}</span>` : '') + `</div>`;
  }).join('');
  return `<section class="card" id="agents"><div class="ch"><h2>Jaringan agen J.A.R.V.I.S</h2><span class="lab">4 sub-agen aktif · satu pusat kendali</span></div><div class="anet">${cards}</div></section>`;
}

// put the agent's name on the page chrome
const brand = (html, a) => a.id === 'jarvis' ? html : html
  .replace('<title>J.A.R.V.I.S |', `<title>${esc(a.name)} |`)
  .replace('<span class="lt">J.A.R.V.I.S<small>', `<span class="lt"${a.name.length > 12 ? ' style="letter-spacing:.12em"' : ''}>${esc(a.name)}<small>`)
  .replace('<small>J.A.R.V.I.S · ONLINE</small>', `<small>${esc(a.name)} · ONLINE · SUB-AGEN J.A.R.V.I.S</small>`)
  .replace('J.A.R.V.I.S online · Retail Management GODA', `${esc(a.name)} online · ${esc(a.role)} GODA`);

// ---------- /widget: tugas tim Terminal untuk jendela melayang di Mac ----------
function widget(B) {
  const f = n => Number(n || 0).toLocaleString('id-ID');
  const L = B.LIVE || {}, sd = L.sidak || {}, tk = L.task || {}, P = B.PROD || {};
  const nick = n => ({ 'Rezza Margera': 'Capt', 'Just Raka': 'Raka', 'Mufid H': 'Mufid' })[n] || String(n).split(' ')[0];
    const open = (tk.open || []).slice(0, 8).map(r =>
    `<li class="${r[4] ? 'late' : ''}"><span class="tt">${esc(r[0])}</span><span class="mt">${esc(nick(r[1]))} · ${esc(r[3] === 'In Progress' ? 'berjalan' : r[3] === 'To Do' ? 'to do' : 'review')} · ${esc(r[2])}${r[4] ? ' · lewat' : ''}</span></li>`).join('');
  const aksi = sd.aksi != null ? +sd.aksi : (sd.aksiAM || []).reduce((t, r) => t + (+r[1] || 0), 0);
  const tim = (tk.tim || []).slice().sort((a, b) => b[1] - a[1]);
  const mx = Math.max(1, ...tim.map(r => r[1]));
  const timH = tim.map(r => `<div class="pr"><span>${esc(nick(r[0]))}</span><i><b style="width:${Math.round(r[1] / mx * 100)}%"></b></i><em>${f(r[1])}</em></div>`).join('');
  const upd = B.v && !String(B.v).startsWith('f:') ? new Date(B.v).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) : '';
  const ap = [
    aksi ? `<div><b>${f(aksi)}</b><small>hasil sidak<br>tunggu approve</small></div>` : '',
    P.pending != null ? `<div><b>${f(P.pending)}</b><small>komisi<br>pending</small></div>` : '',
    P.dok != null ? `<div><b>${f(P.dok)}</b><small>dokumentasi<br>pending</small></div>` : '',
  ].join('');
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>J.A.R.V.I.S · Tugas Terminal</title><meta http-equiv="refresh" content="300">
<style>
:root{color-scheme:dark}*{box-sizing:border-box}html,body{margin:0;background:transparent}
body{font:12.5px/1.4 -apple-system,"SF Pro Text",Manrope,sans-serif;color:#e8f6ff;-webkit-user-select:none;user-select:none}
.w{padding:12px 14px;border-radius:16px;background:linear-gradient(180deg,#0a1a31ee,#040b16f2);border:1px solid #38d6ff55;box-shadow:0 0 22px #38d6ff22 inset}
.h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.h b{font-family:Orbitron,"SF Pro Display",sans-serif;letter-spacing:.18em;font-size:12px;color:#38d6ff;text-shadow:0 0 8px #38d6ff88}
.h span{color:#7d9ab8;font-size:11px}
h3{margin:10px 0 6px;font-size:10.5px;letter-spacing:.12em;text-transform:uppercase;color:#7fd3f0;font-weight:600}
.g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px}
.g div,.ap div{border:1px solid #38d6ff33;border-radius:10px;padding:6px 4px;text-align:center;background:#38d6ff08}
.g b,.ap b{display:block;font-size:17px;font-weight:500}.g small,.ap small{color:#7d9ab8;font-size:10.5px;line-height:1.25;display:block}
.al b{color:#ff6b6b}.jl b{color:#38d6ff}.td b{color:#f5c451}
.ap{display:grid;grid-template-columns:repeat(auto-fit,minmax(80px,1fr));gap:6px}.ap b{color:#f5c451}
ul{list-style:none;margin:0;padding:0;border:1px solid #38d6ff40;border-radius:10px;overflow:hidden}
li{padding:6px 9px;border-top:1px solid #38d6ff1f;display:flex;flex-direction:column;gap:1px}li:first-child{border-top:0}
li .tt{font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}li .mt{font-size:10.5px;color:#7d9ab8}
li.late{box-shadow:inset 2px 0 0 #ff6b6b}li.late .mt{color:#ff9b9b}
.none{color:#7d9ab8;font-size:11.5px;padding:6px 2px}
.pr{display:grid;grid-template-columns:62px 1fr 44px;align-items:center;gap:7px;margin:3px 0;font-size:11.5px}
.pr i{height:6px;border-radius:4px;background:#38d6ff14;overflow:hidden;border:1px solid #38d6ff26}.pr i b{display:block;height:100%;background:linear-gradient(90deg,#1b8fd8,#38d6ff);box-shadow:0 0 6px #38d6ff99}
.pr em{font-style:normal;text-align:right;color:#bfefff;font-variant-numeric:tabular-nums}
a.o{display:block;margin-top:10px;text-align:center;color:#38d6ff;font-size:11.5px;text-decoration:none;border:1px solid #38d6ff44;border-radius:9px;padding:5px}
</style></head><body><div class="w">
<div class="h"><b>J.A.R.V.I.S</b><span>Tugas Terminal${upd ? ' · ' + esc(upd) : ''}</span></div>
<div class="g"><div class="al"><b>${f(tk.alert)}</b><small>Deadline<br>alert</small></div><div class="td"><b>${f(tk.todo)}</b><small>To do</small></div><div class="jl"><b>${f(tk.jalan)}</b><small>Berjalan</small></div><div><b>${f(tk.review)}</b><small>Review</small></div></div>
<h3>Belum selesai</h3>
${open ? `<ul>${open}</ul>` : '<div class="none">Belum ada data daftar tugas, menunggu update laptop berikutnya.</div>'}
${ap ? `<h3>Menunggu approval</h3><div class="ap">${ap}</div>` : ''}
${timH ? `<h3>Poin tim bulan ini</h3>${timH}` : ''}
<a class="o" href="https://godaworkdesk.com/tasks" target="_blank" rel="noopener">Buka GOKS ↗</a>
</div></body></html>`;
}

const go = (res, to) => { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); };

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return go(res, '/login');
  if (user.mustSet) return go(res, '/password?baru=1');

  if (/[?&]u=bugle\b/.test(req.url || '')) {  // DAILY-BUGLE: berita kompetitor (semua yang login)
    return send(res, await require('../lib/bugle').halaman());
  }
  if (/[?&]u=widget\b/.test(req.url || '')) {  // jendela melayang Mac: ringkasan kecil (admin)
    if (!isAdmin(user)) return go(res, '/');
    return send(res, widget(await getBlocks()));
  }
  if (/[?&]u=828\b/.test(req.url || '')) {  // EARTH-828: Project Budget hingga Profit (admin)
    if (!isAdmin(user)) return go(res, '/');
    return send(res, read('earth828.html'));
  }

  const B = await getBlocks();
  const dash = inject(read('dashboard.html'), B);
  const greet = esc(user.greet || user.name);
  const agent = agentFor(user);

  if (isAdmin(user)) {
    let html = dash.replace('<!--AGENT-->', agentBlock(agent, ['agents', 'rm', 'sidak-side', 'report', 'saran']))
      .replace('<!--AGENTNET-->', agent.id === 'jarvis' ? agentNet() : '');
    if (user.role !== 'superadmin') html = html.split('Capt.').join(greet).split('>C<').join('>' + esc((user.name || 'A')[0]) + '<');
    html = html.replace('<!--USERBAR-->', (canView(user) ? '<a class="chip" href="/deck" target="_blank" rel="noopener" title="Deck Bersama Summary 2026">Deck</a>' : '') + `<a class="chip" href="/akun" title="Akun tim dan reset password">Akun Tim</a><a class="chip" href="/password">Password</a><a class="chip out" href="/api/logout" title="Keluar dari ${esc(user.name)}">Keluar</a>`);
    html = html.replace('<!--DECKLINK-->', canView(user) ? '<li><a href="/deck" target="_blank" rel="noopener"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><rect x="3" y="4" width="18" height="12" rx="2"/><path d="M12 16v4M8 20h8"/></svg>Deck Bersama</a></li>' : '');
    return send(res, theme(brand(html, agent), agent));
  }

  // team view
  const allow = new Set((user.ams || []).map(norm));
  const AM = (B.AM || []).filter(a => allow.has(norm(a[0])));
  const SIDAK = (B.SIDAK_AM || []).filter(a => allow.has(norm(a[0])));
  const d = dash.match(/const DATA_DAY=(\d+),DATA_MON=(\d+),DATA_YEAR=(\d+)/);
  const style = dash.slice(dash.indexOf('<style>') + 7, dash.indexOf('</style>'));
  const D = {
    user: { name: user.name, greet: user.greet || user.name, role: user.role, roleLabel: user.roleLabel || '' },
    sections: (user.sections || ['rm', 'sidak', 'report']).map(x => x === 'lightbox' ? 'rm' : x),  // lightbox sudah berakhir
    AM, SIDAK, date: d ? [+d[1], +d[2], +d[3]] : null,
    RMP: B.RMP && B.RMP.stores ? { from: B.RMP.from, to: B.RMP.to, date: B.RMP.date, gagal: B.RMP.gagal || 0,
      stores: B.RMP.stores.filter(r => allow.has(norm(r[3]))) } : null
  };
  const html = read('team.html')
    .replace('/*__STYLE__*/', style)
    .replace('<!--AGENT-->', agentBlock(agent, D.sections))
    .replace('<!--DECKCHIP-->', canView(user) ? '<a class="chip" href="/deck" target="_blank" rel="noopener">Deck</a>' : '')
    .replace('<!--AGENTFOOT-->', esc(agent.name) + ' · sub-agen J.A.R.V.I.S')
    .replace('/*__LIVEV__*/', 'window.LIVE_V=' + JSON.stringify(B.v || '') + ';')
    .replace('/*__DATA__*/', 'const D=' + JSON.stringify(D).replace(/</g, '\\u003c') + ';');
  send(res, theme(brand(html, agent), agent));
};
