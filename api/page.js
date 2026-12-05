// Serves the dashboard only to a logged-in user.
// Admins (superadmin, admin) get the full dashboard; everyone else gets the team view
// built from the same data, filtered to the AMs listed on their account.
const fs = require('fs');
const path = require('path');
const { ROOT, currentUser, isAdmin } = require('../lib/auth');

const read = f => fs.readFileSync(path.join(ROOT, 'app', f), 'utf8');
const lit = (src, name) => {
  const m = src.match(new RegExp('const ' + name + '=(\\[.*?\\]);\\n'));
  if (!m) throw new Error('data block not found: ' + name);
  return Function('"use strict";return ' + m[1])();
};
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const norm = s => String(s).toUpperCase().replace(/\s+/g, ' ').trim();

function send(res, html) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  res.end(html);
}

const go = (res, to) => { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); };

module.exports = async (req, res) => {
  const user = await currentUser(req);
  if (!user) return go(res, '/login');
  if (user.mustSet) return go(res, '/password?baru=1');

  const dash = read('dashboard.html');
  const greet = esc(user.greet || user.name);

  if (isAdmin(user)) {
    let html = dash;
    if (user.role !== 'superadmin') html = html.split('Capt.').join(greet).split('>C<').join('>' + esc((user.name || 'A')[0]) + '<');
    html = html.replace('<!--USERBAR-->', `<a class="chip" href="/akun" title="Akun tim dan reset password">Akun Tim</a><a class="chip" href="/password">Password</a><a class="chip out" href="/api/logout" title="Keluar dari ${esc(user.name)}">Keluar</a>`);
    return send(res, html);
  }

  // team view
  const allow = new Set((user.ams || []).map(norm));
  const AM = lit(dash, 'AM').filter(a => allow.has(norm(a[0])));
  const SIDAK = lit(dash, 'SIDAK_AM').filter(a => allow.has(norm(a[0])));
  const d = dash.match(/const DATA_DAY=(\d+),DATA_MON=(\d+),DATA_YEAR=(\d+)/);
  const style = dash.slice(dash.indexOf('<style>') + 7, dash.indexOf('</style>'));
  const D = {
    user: { name: user.name, greet: user.greet || user.name, role: user.role, roleLabel: user.roleLabel || '' },
    sections: user.sections || ['lightbox', 'sidak', 'report'],
    AM, SIDAK, date: d ? [+d[1], +d[2], +d[3]] : null
  };
  const html = read('team.html')
    .replace('/*__STYLE__*/', style)
    .replace('/*__DATA__*/', 'const D=' + JSON.stringify(D).replace(/</g, '\\u003c') + ';');
  send(res, html);
};
