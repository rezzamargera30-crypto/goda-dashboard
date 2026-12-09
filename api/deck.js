// Deck Bersama pages.
//   /deck         workspace: one folder per division, AI request box, history
//   /deck/tampil  full deck in the Summary 2026 theme, with every division's slides
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { ROOT, currentUser } = require('../lib/auth');
const store = require('../lib/store');
const { DIVS, canView } = require('../lib/deck');

const read = f => fs.readFileSync(path.join(ROOT, f), 'utf8');
let render;
function renderer() {
  if (!render) { const ctx = { window: {} }; vm.runInNewContext(read('public/deck-assets/render.js'), ctx); render = ctx.window.DeckRender; }
  return render;
}
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function send(res, html) {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-Frame-Options', 'DENY');
  res.end(html);
}

module.exports = async (req, res) => {
  const user = await currentUser(req);
  const go = to => { res.statusCode = 302; res.setHeader('Location', to); res.setHeader('Cache-Control', 'no-store'); res.end(); };
  if (!user) return go('/login');
  if (user.mustSet) return go('/password?baru=1');
  if (!canView(user)) return go('/');
  const view = req.query && req.query.v;
  if (view !== 'tampil') return send(res, read('app/deck-ws.html'));

  let html = read('app/deck.html');
  let sections = [];
  try { if (store.sb && store.enabled()) sections = await store.sb('deck_section?select=div,slides'); } catch (e) { console.error('deck tampil', e); }
  const R = renderer();
  for (const div of Object.keys(DIVS)) {
    const d = DIVS[div], slides = ((sections.find(s => s.div === div) || {}).slides) || [];
    const out = slides.map((s, i) => `  <section class="slide" data-ac="#4a8cff" data-core="1740,160,.34" data-bot="1790,250,.55,-30,ready" data-lock="${esc(d.agent)}">` +
      R(s, { rv: true, kick: `${d.name} · ${d.agent}`, by: `${d.agent} · ${i + 1}/${slides.length}` }) + '</section>').join('\n');
    html = html.replace(`<!--DS:${div}-->`, out);
  }
  send(res, html);
};
