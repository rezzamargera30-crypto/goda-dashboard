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

// ---------- /widget: ringkasan kecil untuk jendela melayang di Mac ----------
function widget(B) {
  const f = n => Number(n || 0).toLocaleString('id-ID'), d1 = v => v.toFixed(1).replace('.', ',');
  const tc = n => /^[A-Z .']+$/.test(n) ? n.toLowerCase().replace(/(^|[\s.'])\S/g, m => m.toUpperCase()) : n;
  const L = B.LIVE || {}, sd = L.sidak || {}, tk = L.task || {};
  const S = (B.RMP && B.RMP.stores) || [];
  const st = r => !r[9] ? 't' : r[6] > 0 ? 'a' : r[7] > 0 ? 's' : 'p';
  const c = { a: 0, s: 0, p: 0, t: 0 }; let si = 0, so = 0;
  const rm = {};
  for (const r of S) {
    const k = st(r); c[k]++; si += +r[5] || 0; so += +r[6] || 0;
    const n = r[2] && r[2] !== '-' ? r[2] : null;
    if (n) { const x = rm[n] = rm[n] || { n, so: 0, s: 0, buka: 0 }; x.so += +r[6] || 0; if (k === 's') x.s++; if (k !== 't') x.buka++; }
  }
  const buka = S.length - c.t;
  const rows = Object.values(rm).sort((a, b) => b.so - a.so).map(x =>
    `<tr><td>${esc(tc(x.n))}</td><td>${f(x.so)}</td><td>${x.buka ? d1(x.so / x.buka) : '-'}</td><td class="s">${x.s}</td></tr>`).join('');
  const per = B.RMP ? (() => { const [y, m, d] = (B.RMP.to || B.RMP.date).split('-'); return `1–${+d}/${+m}`; })() : '';
  const upd = B.v && !String(B.v).startsWith('f:') ? new Date(B.v).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' }) : '';
  const sp = sd.tot ? Math.round(sd.done / sd.tot * 100) : 0;
  return `<!DOCTYPE html><html lang="id"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>J.A.R.V.I.S widget</title><meta http-equiv="refresh" content="300">
<style>
:root{color-scheme:dark}*{box-sizing:border-box}html,body{margin:0;background:transparent}
body{font:12.5px/1.4 -apple-system,"SF Pro Text",Manrope,sans-serif;color:#e8f6ff;-webkit-user-select:none;user-select:none}
.w{margin:0;padding:12px 14px 12px;border-radius:16px;background:linear-gradient(180deg,#0a1a31ee,#040b16f2);border:1px solid #38d6ff55;box-shadow:0 0 22px #38d6ff22 inset}
.h{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;-webkit-app-region:drag}
.h b{font-family:Orbitron,"SF Pro Display",sans-serif;letter-spacing:.18em;font-size:12px;color:#38d6ff;text-shadow:0 0 8px #38d6ff88}
.h span{color:#7d9ab8;font-size:11px}
.g{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin-bottom:8px}
.g div{border:1px solid #38d6ff33;border-radius:10px;padding:6px 4px;text-align:center;background:#38d6ff08}
.g b{display:block;font-size:17px;font-weight:500}.g small{color:#7d9ab8;font-size:10.5px}
.a b{color:#3df07a}.s b{color:#f5c451}.p b{color:#9aa4b2}.t b{color:#ff6b6b}
.k{display:flex;justify-content:space-between;gap:6px;margin:8px 0;padding:7px 9px;border:1px solid #38d6ff26;border-radius:10px;font-size:11.5px;color:#bfefff}
.k b{color:#fff;font-weight:600}
table{width:100%;border-collapse:separate;border-spacing:0;border:1px solid #38d6ff40;border-radius:10px;overflow:hidden;font-size:11.5px}
th{background:#38d6ff14;color:#9fdcf5;font-weight:500;font-size:10.5px;letter-spacing:.05em;text-transform:uppercase;padding:5px 7px;text-align:right;border-bottom:1px solid #38d6ff55}
td{padding:5px 7px;text-align:right;border-top:1px solid #38d6ff1a;font-variant-numeric:tabular-nums}
th:first-child,td:first-child{text-align:left}td.s{color:#f5c451}
th+th,td+td{border-left:1px solid #38d6ff1f}
a.o{display:block;margin-top:9px;text-align:center;color:#38d6ff;font-size:11.5px;text-decoration:none;border:1px solid #38d6ff44;border-radius:9px;padding:5px}
</style></head><body><div class="w">
<div class="h"><b>J.A.R.V.I.S</b><span>${esc(per)}${upd ? ' · ' + esc(upd) : ''}</span></div>
<div class="g"><div class="a"><b>${c.a}</b><small>Aktif</small></div><div class="s"><b>${c.s}</b><small>Stuck</small></div><div class="p"><b>${c.p}</b><small>Pasif</small></div><div class="t"><b>${c.t}</b><small>Tutup</small></div></div>
<div class="k"><span>Sell in <b>${f(si)}</b></span><span>Sell out <b>${f(so)}</b></span><span><b>${buka ? d1(so / buka) : '-'}</b>/toko</span></div>
<div class="k"><span>Sidak <b>${f(sd.done)}/${f(sd.tot)}</b> (${sp}%)</span><span>Task alert <b>${f(tk.alert)}</b></span></div>
${rows ? `<table><thead><tr><th>RM</th><th>SO</th><th>SO/toko</th><th>Stuck</th></tr></thead><tbody>${rows}</tbody></table>` : ''}
<a class="o" href="/" target="_blank" rel="noopener">Buka dashboard ↗</a>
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
