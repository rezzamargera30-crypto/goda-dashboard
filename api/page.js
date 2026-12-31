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

const go = (res, to) => { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); };

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return go(res, '/login');
  if (user.mustSet) return go(res, '/password?baru=1');

  if (/[?&]u=bugle\b/.test(req.url || '')) {  // DAILY-BUGLE: berita kompetitor (semua yang login)
    return send(res, await require('../lib/bugle').halaman());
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
